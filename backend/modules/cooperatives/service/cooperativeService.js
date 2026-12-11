const Cooperative = require('../model/Cooperative');
const Contribution = require('../../contributions/model/Contribution');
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
    const contributions = await Contribution.find({
      cooperative: group._id,
      user: userId,
      $or: [{ approvalStatus: 'approved' }, { approvalStatus: { $exists: false } }]
    });
    const balance = contributions.reduce((acc, curr) => acc + curr.amount, 0);
    return { ...group, balance };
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

module.exports = { create, listForUser, activate };
