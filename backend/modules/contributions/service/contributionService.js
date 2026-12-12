const Contribution = require('../model/Contribution');
const Cooperative = require('../../cooperatives/model/Cooperative');
const PERSONAL_EDIT_WINDOW_MS = 12 * 60 * 60 * 1000;
const MANAGED_EDIT_WINDOW_MS = 60 * 60 * 1000;

function getCreationTime(contribution) {
  return contribution.createdAt || contribution._id.getTimestamp();
}

async function create(userId, { amount, date, description, cooperativeId, roundNumber }) {
  const cooperative = await Cooperative.findOne({ _id: cooperativeId, members: userId }).select('_id status mode creator planType ajo +deletionPending');
  if (!cooperative) return { forbidden: true };
  if (cooperative.deletionPending) return { deleting: true };
  if (cooperative.status === 'pending') return { pending: true };
  if (cooperative.mode === 'managed' && cooperative.planType === 'ajo' &&
    cooperative.creator?.toString() === userId && cooperative.ajo?.adminParticipates === false) {
    return { notParticipant: true };
  }
  if (cooperative.planType === 'ajo') {
    if (!Number.isInteger(Number(roundNumber)) || Number(roundNumber) < 1 || Number(roundNumber) > cooperative.ajo.participantCount) return { invalidRound: true };
    if (Math.round(Number(amount) * 100) !== Math.round(Number(cooperative.ajo.contributionAmount) * 100)) return { amountMismatch: true };
    if (await Contribution.exists({ cooperative: cooperativeId, user: userId, roundNumber: Number(roundNumber) })) return { roundAlreadyRecorded: true };
  } else if (roundNumber !== undefined) {
    return { notAjo: true };
  }
  const contribution = new Contribution({
    user: userId,
    cooperative: cooperativeId,
    ...(cooperative.planType === 'ajo' ? { roundNumber: Number(roundNumber) } : {}),
    amount: Number(amount),
    date,
    description,
    monthKey: new Date(date).toLocaleString('default', { month: 'long', year: 'numeric' }),
    createdAt: new Date(),
    approvalStatus: cooperative.mode === 'managed' ? 'pending' : 'approved',
    ...(cooperative.mode === 'managed' ? { submittedAt: new Date() } : {})
  });
  let savedContribution;
  try {
    savedContribution = await contribution.save();
  } catch (error) {
    if (error.code === 11000 && cooperative.planType === 'ajo') return { roundAlreadyRecorded: true };
    throw error;
  }
  const writableGroup = await Cooperative.exists({ _id: cooperativeId, deletionPending: { $ne: true } });
  if (!writableGroup) {
    await Contribution.deleteOne({ _id: savedContribution._id });
    return { deleting: true };
  }
  return { contribution: savedContribution };
}

async function listForCooperative(cooperativeId, userId) {
  return Contribution.find({ cooperative: cooperativeId, user: userId })
    .populate('cooperative', 'name mode planType ajo')
    .sort({ date: -1 });
}

async function listForUser(userId) {
  return Contribution.find({ user: userId }).populate('cooperative', 'name mode planType ajo').sort({ date: -1 });
}

async function update(id, userId, { amount, description, date }) {
  const contribution = await Contribution.findById(id);
  if (!contribution) return { missing: true };
  if (contribution.user.toString() !== userId) return { unauthorized: true };
  const cooperative = await Cooperative.findById(contribution.cooperative).select('mode planType ajo');
  const editWindow = cooperative?.mode === 'managed' ? MANAGED_EDIT_WINDOW_MS : PERSONAL_EDIT_WINDOW_MS;
  const createdAt = getCreationTime(contribution);
  const editWindowStart = cooperative?.mode === 'managed'
    ? (contribution.approvalStatus === 'rejected' ? contribution.reviewedAt || contribution.submittedAt || createdAt : contribution.submittedAt || createdAt)
    : createdAt;
  const lockExpiresAt = new Date(editWindowStart.getTime() + editWindow);
  if (Date.now() >= lockExpiresAt.getTime()) return {
    locked: true,
    lockExpiresAt,
    editWindowHours: editWindow / (60 * 60 * 1000),
    editWindowAnchor: cooperative?.mode === 'managed'
      ? contribution.approvalStatus === 'rejected' ? 'latest admin decision' : 'latest submission'
      : 'creation'
  };

  const changes = {};
  if (amount !== undefined && Number(amount) !== contribution.amount) {
    changes.amount = { from: contribution.amount, to: Number(amount) };
  }
  if (description !== undefined && description.trim() !== (contribution.description || '')) {
    changes.description = { from: contribution.description || '', to: description.trim() };
  }
  if (date !== undefined && new Date(date).getTime() !== new Date(contribution.date).getTime()) {
    changes.date = { from: contribution.date, to: new Date(date) };
  }
  if (cooperative?.planType === 'ajo' && amount !== undefined &&
    Math.round(Number(amount) * 100) !== Math.round(Number(contribution.amount) * 100) &&
    Math.round(Number(amount) * 100) !== Math.round(Number(cooperative.ajo?.contributionAmount) * 100)) {
    return { fixedAmount: true };
  }
  const changedAt = new Date();
  if (cooperative?.mode === 'managed' && contribution.approvalStatus === 'rejected') {
    for (const [field, values] of Object.entries(changes)) contribution[field] = values.to;
    contribution.approvalStatus = 'pending';
    contribution.submittedAt = changedAt;
    contribution.reviewedAt = undefined;
    contribution.reviewedBy = undefined;
    contribution.pendingUpdate = undefined;
    contribution.changeHistory.push({ changedAt, changes, status: 'pending' });
    await contribution.save();
    await contribution.populate('cooperative', 'name mode planType ajo');
    return { contribution, resubmitted: true };
  }
  if (Object.keys(changes).length === 0) {
    await contribution.populate('cooperative', 'name mode planType ajo');
    return { contribution, unchanged: true };
  }

  if (cooperative?.mode === 'managed') {
    if (contribution.approvalStatus === 'pending') {
      for (const [field, values] of Object.entries(changes)) contribution[field] = values.to;
      contribution.changeHistory.push({ changedAt, changes, status: 'pending' });
      await contribution.save();
      await contribution.populate('cooperative', 'name mode planType ajo');
      return { contribution, draftUpdated: true };
    }
    if (contribution.pendingUpdate?.changes) return { updatePending: true, contribution };
    contribution.pendingUpdate = { requestedAt: changedAt, changes };
    await contribution.save();
      await contribution.populate('cooperative', 'name mode planType ajo');
    return { contribution, updatePending: true };
  }

  contribution.lastUpdatedAt = changedAt;
  for (const [field, values] of Object.entries(changes)) contribution[field] = values.to;
  contribution.changeHistory.push({ changedAt, changes, status: 'approved', reviewedAt: changedAt, reviewedBy: userId });
  await contribution.save();
    await contribution.populate('cooperative', 'name mode planType ajo');
  return { contribution };
}

async function listPendingForAdmin(adminId) {
  const groups = await Cooperative.find({ creator: adminId, mode: 'managed' }).select('_id');
  const groupIds = groups.map((group) => group._id);
  return Contribution.find({
    cooperative: { $in: groupIds },
    $or: [
      { approvalStatus: 'pending' },
      { 'pendingUpdate.changes': { $exists: true } }
    ]
  }).populate('cooperative', 'name mode').populate('user', 'fullName').sort({ submittedAt: 1, 'pendingUpdate.requestedAt': 1 });
}

async function review(id, adminId, decision) {
  const contribution = await Contribution.findById(id);
  if (!contribution) return { missing: true };
  const group = await Cooperative.findById(contribution.cooperative);
  if (!group) return { groupMissing: true };
  if (group.creator.toString() !== adminId) return { forbidden: true };
  if (group.mode !== 'managed') return { notManaged: true };

  const reviewedAt = new Date();
  if (contribution.approvalStatus === 'pending') {
    contribution.approvalStatus = decision === 'approve' ? 'approved' : 'rejected';
    contribution.reviewedAt = reviewedAt;
    contribution.reviewedBy = adminId;
    const pendingHistoryEntries = (contribution.changeHistory || []).filter((entry) => entry.status === 'pending');
    if (pendingHistoryEntries.length) {
      for (const entry of pendingHistoryEntries) {
        entry.status = decision === 'approve' ? 'approved' : 'rejected';
        entry.reviewedAt = reviewedAt;
        entry.reviewedBy = adminId;
      }
    } else {
      contribution.changeHistory.push({
        changedAt: contribution.submittedAt || reviewedAt,
        changes: {},
        status: decision === 'approve' ? 'approved' : 'rejected',
        reviewedAt,
        reviewedBy: adminId
      });
    }
    await contribution.save();
  } else if (contribution.pendingUpdate?.changes) {
    const pendingUpdate = contribution.pendingUpdate;
    if (decision === 'approve') {
      for (const [field, values] of Object.entries(pendingUpdate.changes)) {
        contribution[field] = values.to;
      }
      contribution.lastUpdatedAt = reviewedAt;
      if (contribution.approvalStatus === 'rejected') {
        contribution.approvalStatus = 'approved';
        contribution.reviewedAt = reviewedAt;
        contribution.reviewedBy = adminId;
      }
    }
    contribution.changeHistory.push({
      changedAt: pendingUpdate.requestedAt,
      changes: pendingUpdate.changes,
      status: decision === 'approve' ? 'approved' : 'rejected',
      reviewedAt,
      reviewedBy: adminId
    });
    contribution.pendingUpdate = undefined;
    await contribution.save();
  } else {
    return { resolved: true };
  }

  await contribution.populate('cooperative', 'name mode');
  await contribution.populate('user', 'fullName');
  return { contribution };
}

module.exports = { create, listForCooperative, listForUser, update, listPendingForAdmin, review };
