const Cooperative = require('../model/Cooperative');
const Contribution = require('../../contributions/model/Contribution');
const JoinRequest = require('../model/JoinRequest');
const crypto = require('crypto');

async function create(userId, groupData) {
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

module.exports = { create, listForUser, activate, deleteGroup };
