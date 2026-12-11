const Contribution = require('../model/Contribution');

async function create(userId, { amount, date, description, cooperativeId }) {
  const contribution = new Contribution({
    user: userId,
    cooperative: cooperativeId,
    amount: Number(amount),
    date,
    description,
    monthKey: new Date(date).toLocaleString('default', { month: 'long', year: 'numeric' })
  });
  return contribution.save();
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
  if (amount) contribution.amount = amount;
  if (description) contribution.description = description;
  if (date) contribution.date = date;
  await contribution.save();
  return { contribution };
}

module.exports = { create, listForCooperative, listForUser, update };
