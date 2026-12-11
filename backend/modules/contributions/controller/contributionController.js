const service = require('../service/contributionService');
const { isObject, isObjectId, isPositiveAmount, isValidDate } = require('../../../utils/validation');

async function create(req, res) {
  const { amount, date, description, cooperativeId } = req.body || {};
  if (!isObject(req.body) || !isPositiveAmount(amount) || !isValidDate(date) || !isObjectId(cooperativeId) || (description !== undefined && typeof description !== 'string')) {
    return res.status(400).json({ message: 'Enter a valid society, positive amount, date, and optional description' });
  }
  try {
    const result = await service.create(req.user.userId, { amount, date, description, cooperativeId });
    if (result.forbidden) return res.status(403).json({ message: 'You must belong to this society to add a contribution' });
    if (result.pending) return res.status(409).json({ message: 'This group is pending activation and cannot accept contributions yet' });
    res.json(result.contribution);
  }
  catch (err) { console.error(err); res.status(500).send('Server Error'); }
}

async function listForCooperative(req, res) {
  if (!isObjectId(req.params.cooperativeId)) return res.status(400).json({ message: 'Invalid society ID' });
  try { res.json(await service.listForCooperative(req.params.cooperativeId, req.user.userId)); }
  catch (err) { res.status(500).send('Server Error'); }
}

async function listForUser(req, res) {
  try { res.json(await service.listForUser(req.user.userId)); }
  catch (err) { console.log(err); res.status(500).send('Server Error'); }
}

async function update(req, res) {
  const { amount, description, date } = req.body || {};
  if (!isObjectId(req.params.id) || !isObject(req.body) || Object.keys(req.body).length === 0 ||
    (amount !== undefined && !isPositiveAmount(amount)) ||
    (description !== undefined && typeof description !== 'string') ||
    (date !== undefined && !isValidDate(date)) ||
    Object.keys(req.body).some((key) => !['amount', 'description', 'date'].includes(key))) {
    return res.status(400).json({ message: 'Enter a valid payment ID and at least one valid payment field' });
  }
  try {
    const result = await service.update(req.params.id, req.user.userId, req.body);
    if (result.missing) return res.status(404).json({ message: 'Payment not found' });
    if (result.unauthorized) return res.status(401).json({ message: 'Unauthorized' });
    if (result.locked) return res.status(423).json({ message: 'Payments can only be edited within 12 hours of creation', lockExpiresAt: result.lockExpiresAt });
    res.json(result.contribution);
  } catch (err) { console.error(err); res.status(500).send('Server Error'); }
}

module.exports = { create, listForCooperative, listForUser, update };
