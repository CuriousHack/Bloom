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

async function assignGroup(req, res) {
  const { cooperativeId, roundNumber } = req.body || {};
  if (!isObjectId(req.params.id) || !isObject(req.body) || !isObjectId(cooperativeId) ||
    (roundNumber !== undefined && (!Number.isInteger(Number(roundNumber)) || Number(roundNumber) < 1)) ||
    Object.keys(req.body).some((key) => !['cooperativeId', 'roundNumber'].includes(key))) {
    return res.status(400).json({ message: 'Choose a valid personal group and, when needed, an Ajo round' });
  }
  try {
    const result = await service.assignToPersonalGroup(req.params.id, req.user.userId, cooperativeId, roundNumber === undefined ? undefined : Number(roundNumber));
    if (result.missing) return res.status(404).json({ message: 'Contribution not found' });
    if (result.unauthorized) return res.status(403).json({ message: 'You can only assign your own contributions' });
    if (result.alreadyAssigned) return res.status(409).json({ message: 'This contribution already belongs to a group' });
    if (result.groupUnavailable) return res.status(404).json({ message: 'Personal group not found' });
    if (result.forbiddenGroup) return res.status(403).json({ message: 'You must own the personal group to assign a contribution to it' });
    if (result.managedGroup) return res.status(409).json({ message: 'Unassigned contributions can only be added to personal groups' });
    if (result.inactive) return res.status(409).json({ message: 'This personal group is not active' });
    if (result.deleting) return res.status(409).json({ message: 'This group is being deleted and cannot accept contributions' });
    if (result.roundRequired) return res.status(400).json({ message: 'Choose the Ajo round for this contribution' });
    if (result.invalidRound) return res.status(400).json({ message: 'Choose a valid Ajo round' });
    if (result.amountMismatch) return res.status(400).json({ message: 'Contribution amount must match the fixed Ajo amount' });
    if (result.notAjo) return res.status(400).json({ message: 'A contribution round can only be assigned to an Ajo group' });
    if (result.roundAlreadyRecorded) return res.status(409).json({ message: 'This Ajo round already has a contribution' });
    return res.json(result.contribution);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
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

module.exports = { create, listForCooperative, listForUser, assignGroup, update, listPending, review };
