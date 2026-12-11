const Contribution = require('../model/Contribution');
const Cooperative = require('../../cooperatives/model/Cooperative');

async function create(userId, { amount, date, description, cooperativeId }) {
  const cooperative = await Cooperative.findOne({ _id: cooperativeId, members: userId }).select('_id');
  if (!cooperative) return { forbidden: true };
  const contribution = new Contribution({
    user: userId,
    cooperative: cooperativeId,
    amount: Number(amount),
    date,
    description,
    monthKey: new Date(date).toLocaleString('default', { month: 'long', year: 'numeric' })
  });
  return { contribution: await contribution.save() };
}

async function listForCooperative(cooperativeId, userId) {
  return Contribution.find({ cooperative: cooperativeId, user: userId }).sort({ date: -1 });
}

async function listForUser(userId) {
  return Contribution.find({ user: userId }).populate('cooperative', 'name').sort({ date: -1 });
}

async function update(id, userId, { amount, description, date }) {
  const contribution = await Contribution.findById(id);
  if (!contribution) return { missing: true };
  if (contribution.user.toString() !== userId) return { unauthorized: true };
  if (amount !== undefined) contribution.amount = Number(amount);
  if (description !== undefined) contribution.description = description.trim();
  if (date !== undefined) contribution.date = date;
  await contribution.save();
  return { contribution };
}

module.exports = { create, listForCooperative, listForUser, update };
