const Cooperative = require('../model/Cooperative');
const Contribution = require('../../contributions/model/Contribution');

async function create(userId, groupData) {
  const cooperative = new Cooperative({
    ...groupData,
    creator: userId,
    members: [userId],
    status: groupData.mode === 'managed' ? 'pending' : 'active'
  });
  return cooperative.save();
}

async function listForUser(userId) {
  const groups = await Cooperative.find({ members: userId }).lean();
  return Promise.all(groups.map(async (group) => {
    const contributions = await Contribution.find({ cooperative: group._id, user: userId });
    const balance = contributions.reduce((acc, curr) => acc + curr.amount, 0);
    return { ...group, balance };
  }));
}

module.exports = { create, listForUser };
