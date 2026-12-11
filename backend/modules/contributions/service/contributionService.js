const Contribution = require('../model/Contribution');
const Cooperative = require('../../cooperatives/model/Cooperative');
const EDIT_WINDOW_MS = 12 * 60 * 60 * 1000;

function getCreationTime(contribution) {
  return contribution.createdAt || contribution._id.getTimestamp();
}

async function create(userId, { amount, date, description, cooperativeId }) {
  const cooperative = await Cooperative.findOne({ _id: cooperativeId, members: userId }).select('_id status');
  if (!cooperative) return { forbidden: true };
  if (cooperative.status === 'pending') return { pending: true };
  const contribution = new Contribution({
    user: userId,
    cooperative: cooperativeId,
    amount: Number(amount),
    date,
    description,
    monthKey: new Date(date).toLocaleString('default', { month: 'long', year: 'numeric' }),
    createdAt: new Date()
  });
  return { contribution: await contribution.save() };
}

async function listForCooperative(cooperativeId, userId) {
  return Contribution.find({ cooperative: cooperativeId, user: userId })
    .populate('cooperative', 'name')
    .sort({ date: -1 });
}

async function listForUser(userId) {
  return Contribution.find({ user: userId }).populate('cooperative', 'name').sort({ date: -1 });
}

async function update(id, userId, { amount, description, date }) {
  const contribution = await Contribution.findById(id);
  if (!contribution) return { missing: true };
  if (contribution.user.toString() !== userId) return { unauthorized: true };
  const createdAt = getCreationTime(contribution);
  const lockExpiresAt = new Date(createdAt.getTime() + EDIT_WINDOW_MS);
  if (Date.now() >= lockExpiresAt.getTime()) return { locked: true, lockExpiresAt };

  const changes = {};
  if (amount !== undefined && Number(amount) !== contribution.amount) {
    changes.amount = { from: contribution.amount, to: Number(amount) };
    contribution.amount = Number(amount);
  }
  if (description !== undefined && description.trim() !== (contribution.description || '')) {
    changes.description = { from: contribution.description || '', to: description.trim() };
    contribution.description = description.trim();
  }
  if (date !== undefined && new Date(date).getTime() !== new Date(contribution.date).getTime()) {
    changes.date = { from: contribution.date, to: new Date(date) };
    contribution.date = date;
  }
  if (Object.keys(changes).length === 0) {
    await contribution.populate('cooperative', 'name');
    return { contribution, unchanged: true };
  }

  const changedAt = new Date();
  contribution.lastUpdatedAt = changedAt;
  contribution.changeHistory.push({ changedAt, changes });
  await contribution.save();
  await contribution.populate('cooperative', 'name');
  return { contribution };
}

module.exports = { create, listForCooperative, listForUser, update };
