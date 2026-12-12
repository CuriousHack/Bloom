const service = require('../service/contributionService');
const { isObject, isObjectId, isPositiveAmount, isValidDate } = require('../../../utils/validation');

async function create(req, res) {
  const { amount, date, description, cooperativeId, roundNumber } = req.body || {};
  if (!isObject(req.body) || !isPositiveAmount(amount) || !isValidDate(date) || !isObjectId(cooperativeId) ||
      (roundNumber !== undefined && (!Number.isInteger(Number(roundNumber)) || Number(roundNumber) < 1)) ||
      (description !== undefined && typeof description !== 'string')) {
    return res.status(400).json({ message: 'Enter a valid society, positive amount, date, and optional description' });
  }
  try {
    const result = await service.create(req.user.userId, { amount, date, description, cooperativeId, roundNumber: roundNumber === undefined ? undefined : Number(roundNumber) });
    if (result.forbidden) return res.status(403).json({ message: 'You must belong to this society to add a contribution' });
    if (result.deleting) return res.status(409).json({ message: 'This group is being deleted and cannot accept contributions' });
    if (result.notParticipant) return res.status(403).json({ message: 'The admin is not participating in this Ajo rotation' });
    if (result.pending) return res.status(409).json({ message: 'This group is pending activation and cannot accept contributions yet' });
    if (result.invalidRound) return res.status(400).json({ message: 'Choose a valid Ajo round' });
    if (result.amountMismatch) return res.status(400).json({ message: 'Ajo contributions must match the fixed amount for each round' });
    if (result.roundAlreadyRecorded) return res.status(409).json({ message: 'You already have a contribution recorded for this round' });
    if (result.notAjo) return res.status(400).json({ message: 'Round numbers can only be used for Ajo contributions' });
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
    if (result.fixedAmount) return res.status(400).json({ message: 'Ajo contributions must match the fixed amount for each round' });
    if (result.locked) return res.status(423).json({ message: `Payments can only be edited within ${result.editWindowHours} hour${result.editWindowHours === 1 ? '' : 's'} of ${result.editWindowAnchor || 'creation'}`, lockExpiresAt: result.lockExpiresAt });
    if (result.updatePending) return res.status(409).json({ message: 'An update is already waiting for admin approval' });
    res.json(result.contribution);
  } catch (err) { console.error(err); res.status(500).send('Server Error'); }
}

async function listPending(req, res) {
  try { res.json(await service.listPendingForAdmin(req.user.userId)); }
  catch (err) { console.error(err); res.status(500).json({ message: 'Server error' }); }
}

async function review(req, res) {
  if (!isObjectId(req.params.id) || !isObject(req.body) || !['approve', 'reject'].includes(req.body.decision)) {
    return res.status(400).json({ message: 'Choose approve or reject for a valid payment' });
  }
  try {
    const result = await service.review(req.params.id, req.user.userId, req.body.decision);
    if (result.missing) return res.status(404).json({ message: 'Payment not found' });
    if (result.groupMissing) return res.status(404).json({ message: 'Group not found' });
    if (result.forbidden) return res.status(403).json({ message: 'Only the group admin can review this payment' });
    if (result.notManaged) return res.status(409).json({ message: 'Only managed-group payments require approval' });
    if (result.resolved) return res.status(409).json({ message: 'This item has already been reviewed' });
    return res.json(result.contribution);
  } catch (err) { console.error(err); res.status(500).json({ message: 'Server error' }); }
}

module.exports = { create, listForCooperative, listForUser, update, listPending, review };
