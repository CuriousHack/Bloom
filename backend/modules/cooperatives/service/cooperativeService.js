const Cooperative = require('../model/Cooperative');
const Contribution = require('../../contributions/model/Contribution');
const JoinRequest = require('../model/JoinRequest');
const AjoPayout = require('../model/AjoPayout');
const crypto = require('crypto');

async function create(userId, groupData) {
  if (groupData.mode === 'managed' && groupData.planType === 'ajo') {
    groupData.ajo.rotationOrder = groupData.ajo.adminParticipates ? [userId] : [];
  }
  const cooperative = new Cooperative({
    ...groupData,
    creator: userId,
    members: [userId],
    status: groupData.mode === 'managed' ? 'pending' : 'active',
    ...(groupData.mode === 'managed' ? { joinCode: crypto.randomBytes(16).toString('hex').toUpperCase() } : {})
  });
  return cooperative.save();
}

async function listForUser(userId) {
  const groups = await Cooperative.find({ members: userId })
    .populate('members', 'fullName')
    .populate('creator', 'fullName email')
    .lean();
  return Promise.all(groups.map(async (group) => {
    const [contributions, hasContributions] = await Promise.all([
      Contribution.find({
        cooperative: group._id,
        user: userId,
        $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }]
      }),
      Contribution.exists({ cooperative: group._id })
    ]);
    const balance = contributions.reduce((acc, curr) => acc + curr.amount, 0);
    return { ...group, balance, hasContributions: Boolean(hasContributions) };
  }));
}

function sameSchedule(current = {}, next = {}) {
  const frequency = next.frequency;
  if (current.frequency !== frequency) return false;
  if (frequency === 'weekly') return Number(current.every || 1) === Number(next.every || 1) && Number(current.weekday) === Number(next.weekday);
  if (frequency === 'twiceMonthly') return (current.daysOfMonth || []).map(Number).join(',') === (next.daysOfMonth || []).map(Number).join(',');
  if (frequency === 'monthly') return Number(current.dayOfMonth) === Number(next.dayOfMonth);
  return frequency === 'daily';
}

async function updateType(groupId, userId, { mode, planType, ajo }) {
  const group = await Cooperative.findById(groupId);
  if (!group) return { missing: true };
  if (group.creator.toString() !== userId) return { forbidden: true };

  const modeChanged = group.mode !== mode;
  const planChanged = group.planType !== planType;
  const modeDefaulted = typeof group.$isDefault === 'function' && group.$isDefault('mode');
  const planDefaulted = typeof group.$isDefault === 'function' && group.$isDefault('planType');
  const ajoChanged = planType === 'ajo' && (
    planChanged || Number(group.ajo?.contributionAmount) !== Number(ajo.contributionAmount) ||
    Number(group.ajo?.participantCount) !== Number(ajo.participantCount) ||
    !sameSchedule(group.ajo?.schedule, ajo.schedule) ||
    (mode === 'managed' && (group.ajo?.adminParticipates !== (ajo.adminParticipates === true))) ||
    (mode === 'personal' && Number(group.ajo?.personalRound || 0) !== Number(ajo.personalRound || 0))
  );
  const typeChanged = modeChanged || planChanged || modeDefaulted || planDefaulted || ajoChanged;
  if (!typeChanged) return { group, unchanged: true };

  const payoutsExist = Boolean(await AjoPayout.exists({ cooperative: groupId }));
  if (payoutsExist && (modeChanged || planChanged || ajoChanged)) return { hasPayouts: true };

  const roundContributions = await Contribution.find({ cooperative: groupId, roundNumber: { $exists: true } }).select('roundNumber amount');
  if (modeChanged && roundContributions.length) return { hasRoundHistory: true };
  if (group.planType === 'ajo' && planType === 'ajo' && roundContributions.length &&
      Number(group.ajo.contributionAmount) !== Number(ajo.contributionAmount)) return { ajoAmountLocked: true };
  if (planType === 'ajo' && roundContributions.some((item) => Number(item.roundNumber) > Number(ajo.participantCount))) {
    return { invalidParticipantCount: true };
  }

  if (planType === 'ajo') {
    const memberIds = (group.members || []).map((member) => member._id || member);
    const contributorCount = mode === 'managed' && ajo.adminParticipates !== true
      ? memberIds.filter((memberId) => memberId.toString() !== group.creator.toString()).length
      : memberIds.length;
    if (Number(ajo.participantCount) < contributorCount) return { participantCountTooSmall: true };
  }

  if (modeChanged) {
    const pendingContributions = await Contribution.exists({
      cooperative: groupId,
      $or: [{ approvalStatus: 'pending' }, { 'pendingUpdate.changes': { $exists: true } }]
    });
    if (pendingContributions) return { pendingContributions: true };
  }

  const creatorId = group.creator.toString();
  if (group.mode === 'managed' && mode === 'personal') {
    if ((group.members || []).some((member) => (member._id || member).toString() !== creatorId)) return { hasOtherMembers: true };
    if (await JoinRequest.exists({ cooperative: groupId, status: 'pending' })) return { pendingRequests: true };
  }

  const previousMode = group.mode;
  group.mode = mode;
  group.planType = planType;
  if (modeDefaulted) group.markModified('mode');
  if (planDefaulted) group.markModified('planType');
  if (previousMode !== mode) {
    if (mode === 'managed') {
      group.status = 'pending';
      group.joinCode = crypto.randomBytes(16).toString('hex').toUpperCase();
    } else {
      group.status = 'active';
      group.joinCode = undefined;
      await JoinRequest.deleteMany({ cooperative: groupId });
    }
  }

  if (planType === 'flexible') {
    group.ajo = undefined;
  } else {
    const memberIds = (group.members || []).map((member) => member._id || member);
    const eligibleIds = mode === 'managed' && ajo.adminParticipates !== true
      ? memberIds.filter((memberId) => memberId.toString() !== creatorId)
      : memberIds;
    const currentOrder = (group.ajo?.rotationOrder || []).map((member) => member._id || member);
    const orderedIds = currentOrder.filter((memberId) => eligibleIds.some((eligible) => eligible.toString() === memberId.toString()));
    eligibleIds.forEach((memberId) => {
      if (!orderedIds.some((ordered) => ordered.toString() === memberId.toString())) orderedIds.push(memberId);
    });
    group.ajo = {
      contributionAmount: Number(ajo.contributionAmount),
      participantCount: Number(ajo.participantCount),
      schedule: ajo.schedule,
      ...(mode === 'managed' ? { adminParticipates: ajo.adminParticipates === true, rotationOrder: orderedIds } : {}),
      ...(mode === 'personal' && ajo.personalRound ? { personalRound: Number(ajo.personalRound) } : {})
    };
  }

  await group.save();
  return { group };
}

async function activate(groupId, userId) {
  const group = await Cooperative.findById(groupId);
  if (!group) return { missing: true };
  if (group.creator.toString() !== userId) return { forbidden: true };
  if (group.mode !== 'managed') return { notManaged: true };
  if (group.status === 'active') return { group, unchanged: true };
  group.status = 'active';
  await group.save();
  return { group };
}

async function deleteGroup(groupId, userId) {
  const group = await Cooperative.findById(groupId).select('+deletionPending');
  if (!group) return { missing: true };
  if (group.creator.toString() !== userId) return { forbidden: true };
  if (group.deletionPending) return { deleting: true };

  const locked = await Cooperative.findOneAndUpdate(
    { _id: groupId, creator: userId, deletionPending: { $ne: true } },
    { $set: { deletionPending: true } },
    { new: true }
  );
  if (!locked) return { deleting: true };

  try {
    if (await Contribution.exists({ cooperative: groupId })) {
      await Cooperative.updateOne({ _id: groupId, creator: userId }, { $set: { deletionPending: false } });
      return { hasContributions: true };
    }

    await JoinRequest.deleteMany({ cooperative: groupId });
    const deletion = await Cooperative.deleteOne({ _id: groupId, creator: userId, deletionPending: true });
    if (!deletion.deletedCount) return { deleting: true };
    return { deleted: true };
  } catch (error) {
    await Cooperative.updateOne({ _id: groupId, creator: userId }, { $set: { deletionPending: false } });
    throw error;
  }
}

function dateAtUtcDay(year, monthIndex, day) {
  const lastDay = new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, monthIndex, Math.min(day, lastDay)));
}

function generateDueDates(startDate, ajo) {
  const start = new Date(startDate);
  const count = ajo.participantCount;
  const schedule = ajo.schedule;
  const dates = [];
  if (!start || Number.isNaN(start.getTime()) || !Number.isInteger(count) || !schedule) return dates;
  const startDay = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const appendIfUpcoming = (candidate) => {
    if (candidate.getTime() >= startDay && dates.length < count && !dates.some((date) => date.getTime() === candidate.getTime())) dates.push(candidate);
  };

  if (schedule.frequency === 'daily') {
    for (let i = 0; i < count; i += 1) dates.push(new Date(startDay + i * 24 * 60 * 60 * 1000));
  } else if (schedule.frequency === 'weekly') {
    const first = new Date(startDay);
    const weekday = Number(schedule.weekday ?? first.getUTCDay());
    const daysUntil = (weekday - first.getUTCDay() + 7) % 7;
    first.setUTCDate(first.getUTCDate() + daysUntil);
    const weekInterval = Math.max(1, Number(schedule.every) || 1) * 7;
    for (let i = 0; i < count; i += 1) {
      const due = new Date(first);
      due.setUTCDate(due.getUTCDate() + i * weekInterval);
      dates.push(due);
    }
  } else if (schedule.frequency === 'twiceMonthly') {
    const days = [...new Set((schedule.daysOfMonth || []).map(Number))].sort((a, b) => a - b);
    for (let offset = 0; dates.length < count && offset < 1200; offset += 1) {
      const month = start.getUTCMonth() + offset;
      const year = start.getUTCFullYear() + Math.floor(month / 12);
      const monthIndex = month % 12;
      for (const day of days) appendIfUpcoming(dateAtUtcDay(year, monthIndex, day));
    }
  } else if (schedule.frequency === 'monthly') {
    for (let offset = 0; dates.length < count && offset < 1200; offset += 1) {
      const month = start.getUTCMonth() + offset;
      const year = start.getUTCFullYear() + Math.floor(month / 12);
      const monthIndex = month % 12;
      appendIfUpcoming(dateAtUtcDay(year, monthIndex, Number(schedule.dayOfMonth) || start.getUTCDate()));
    }
  }
  return dates.sort((a, b) => a - b);
}

function contributorIds(group) {
  const ids = (group.members || []).map((member) => member._id || member);
  return group.mode === 'managed' && group.ajo?.adminParticipates === false
    ? ids.filter((id) => id.toString() !== group.creator.toString())
    : ids;
}

async function getAjoRounds(groupId, userId) {
  const group = await Cooperative.findById(groupId)
    .populate('members', 'fullName')
    .populate('ajo.rotationOrder', 'fullName');
  if (!group) return { missing: true };
  if (!group.members.some((member) => (member._id || member).toString() === userId)) return { forbidden: true };
  if (group.planType !== 'ajo' || !group.ajo) return { notAjo: true };

  const eligibleIds = contributorIds(group);
  let rotationOrder = (group.ajo.rotationOrder || []).map((member) => member._id || member);
  if (!rotationOrder.length && group.mode === 'managed') rotationOrder = eligibleIds;
  const roundContributions = await Contribution.find({ cooperative: groupId, roundNumber: { $exists: true } })
    .select('user roundNumber amount approvalStatus date')
    .populate('user', 'fullName')
    .sort({ roundNumber: 1, date: 1 });
  const rounds = generateDueDates(group.startDate, group.ajo).map((dueDate, index) => ({
    roundNumber: index + 1,
    dueDate,
    potDate: new Date(dueDate.getTime() + 24 * 60 * 60 * 1000),
    recipient: group.mode === 'managed' ? rotationOrder[index] || null : null,
    isPersonalCollectionRound: group.mode === 'personal' && group.ajo.personalRound === index + 1,
    contributions: roundContributions.filter((contribution) => contribution.roundNumber === index + 1)
  }));
  const payouts = await AjoPayout.find({ cooperative: groupId })
    .populate('recipient', 'fullName')
    .populate('recordedBy', 'fullName')
    .sort({ roundNumber: 1 });
  return {
    rounds,
    rotationOrder,
    payouts,
    personalRound: group.mode === 'personal' ? group.ajo.personalRound || null : undefined,
    participantCount: group.ajo.participantCount,
    currentParticipantCount: eligibleIds.length,
    adminParticipates: group.mode === 'managed' ? group.ajo.adminParticipates !== false : undefined
  };
}

async function updatePersonalRound(groupId, userId, personalRound) {
  const group = await Cooperative.findById(groupId);
  if (!group) return { missing: true };
  if (group.mode !== 'personal' || group.planType !== 'ajo' || !group.ajo) return { notPersonalAjo: true };
  if (group.creator.toString() !== userId) return { forbidden: true };
  if (personalRound < 1 || personalRound > group.ajo.participantCount) return { invalidRound: true };
  if (group.ajo.personalRound === personalRound) return { personalRound, unchanged: true };
  if (await AjoPayout.exists({ cooperative: groupId })) return { locked: true };

  group.ajo.personalRound = personalRound;
  await group.save();
  return { personalRound };
}

async function recordAjoPayout(groupId, userId, { roundNumber, amount, paidAt }) {
  const group = await Cooperative.findById(groupId).populate('members', 'fullName').populate('ajo.rotationOrder', 'fullName');
  if (!group) return { missing: true };
  if (!group.members.some((member) => (member._id || member).toString() === userId)) return { forbidden: true };
  if (!group.ajo || group.planType !== 'ajo') return { notAjo: true };
  if (group.mode === 'managed' && group.creator.toString() !== userId) return { forbidden: true };
  if (group.mode === 'personal' && group.creator.toString() !== userId) return { forbidden: true };
  if (group.mode === 'managed' && group.status !== 'active') return { inactive: true };
  if (roundNumber < 1 || roundNumber > group.ajo.participantCount) return { invalidRound: true };

  const dueDate = generateDueDates(group.startDate, group.ajo)[roundNumber - 1];
  if (!dueDate) return { invalidRound: true };
  const potDate = new Date(dueDate.getTime() + 24 * 60 * 60 * 1000);
  const paidDate = new Date(paidAt);
  const dayOnly = (date) => Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
  if (dayOnly(paidDate) < dayOnly(potDate)) return { beforeMaturity: true, potDate };
  if (dayOnly(paidDate) > dayOnly(new Date())) return { futureDate: true };

  let recipientId = userId;
  if (group.mode === 'managed') {
    let rotation = (group.ajo.rotationOrder || []).map((member) => member._id || member);
    if (!rotation.length) rotation = contributorIds(group);
    recipientId = rotation[roundNumber - 1];
    if (!recipientId) return { orderMissing: true };
  } else {
    if (group.ajo.personalRound && group.ajo.personalRound !== roundNumber) return { wrongPersonalRound: true };
  }

  if (await AjoPayout.exists({ cooperative: groupId, roundNumber })) return { alreadyPaid: true };
  try {
    const payout = await new AjoPayout({
      cooperative: groupId,
      roundNumber,
      recipient: recipientId,
      amount: Number(amount),
      paidAt: paidDate,
      recordedBy: userId
    }).save();
    if (group.mode === 'personal' && !group.ajo.personalRound) {
      group.ajo.personalRound = roundNumber;
      await group.save();
    }
    await payout.populate('recipient', 'fullName');
    await payout.populate('recordedBy', 'fullName');
    return { payout };
  } catch (error) {
    if (error.code === 11000) return { alreadyPaid: true };
    throw error;
  }
}

async function updateRotationOrder(groupId, adminId, memberIds) {
  const group = await Cooperative.findById(groupId);
  if (!group) return { missing: true };
  if (group.creator.toString() !== adminId) return { forbidden: true };
  if (group.mode !== 'managed' || group.planType !== 'ajo' || !group.ajo) return { notAjo: true };
  const eligible = contributorIds(group).map(String);
  const requested = memberIds.map(String);
  if (new Set(requested).size !== requested.length || eligible.length !== requested.length || eligible.some((id) => !requested.includes(id))) {
    return { invalidOrder: true };
  }
  group.ajo.rotationOrder = memberIds;
  await group.save();
  return getAjoRounds(groupId, adminId);
}

module.exports = { create, listForUser, updateType, activate, deleteGroup, getAjoRounds, updateRotationOrder, updatePersonalRound, recordAjoPayout, generateDueDates };
