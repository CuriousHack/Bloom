const service = require('../service/cooperativeService');
const { isObject, isNonEmptyString, isPositiveAmount, isValidDate, isObjectId } = require('../../../utils/validation');

const validInteger = (value, min, max = Infinity) => Number.isInteger(Number(value)) && Number(value) >= min && Number(value) <= max;

function validateGroup(body) {
  if (!isObject(body) || !isNonEmptyString(body.name)) return 'Society name is required';
  const mode = body.mode || 'personal';
  const planType = body.planType || 'flexible';
  if (!['personal', 'managed'].includes(mode)) return 'Choose personal or managed mode';
  if (!['flexible', 'ajo'].includes(planType)) return 'Choose a flexible or Ajo plan';
  if (body.startDate !== undefined && !isValidDate(body.startDate)) return 'Enter a valid start date';
  if (planType === 'flexible') return null;

  const ajo = body.ajo;
  if (!isObject(ajo) || !isPositiveAmount(ajo.contributionAmount) || !validInteger(ajo.participantCount, 2)) {
    return 'Ajo plans need a positive contribution amount and at least two participants';
  }
  if (ajo.adminParticipates !== undefined && typeof ajo.adminParticipates !== 'boolean') {
    return 'Choose whether the admin participates in the Ajo rotation';
  }
  if (mode === 'personal' && ajo.personalRound !== undefined && !validInteger(ajo.personalRound, 1, Number(ajo.participantCount))) {
    return 'Your collection round must be within the participant count';
  }

  const schedule = ajo.schedule;
  if (!isObject(schedule) || !['daily', 'weekly', 'twiceMonthly', 'monthly'].includes(schedule.frequency)) {
    return 'Choose a valid Ajo contribution schedule';
  }
  if (schedule.frequency === 'weekly' && (!validInteger(schedule.every || 1, 1, 4) || !validInteger(schedule.weekday, 0, 6))) {
    return 'Choose the weekly interval and contribution weekday';
  }
  if (schedule.frequency === 'twiceMonthly' && (!Array.isArray(schedule.daysOfMonth) || schedule.daysOfMonth.length !== 2 ||
    !schedule.daysOfMonth.every((day) => validInteger(day, 1, 31)) || Number(schedule.daysOfMonth[0]) === Number(schedule.daysOfMonth[1]))) {
    return 'Choose two different contribution dates each month';
  }
  if (schedule.frequency === 'monthly' && !validInteger(schedule.dayOfMonth, 1, 31)) {
    return 'Choose a monthly contribution date';
  }
  return null;
}

function validateGroupType(body) {
  if (!isObject(body)) return 'Choose a group mode and savings plan';
  if (!['personal', 'managed'].includes(body.mode)) return 'Choose personal or managed mode';
  if (!['flexible', 'ajo'].includes(body.planType)) return 'Choose a flexible or Ajo plan';
  if (body.planType === 'flexible') return null;
  return validateGroup({ name: 'Group', mode: body.mode, planType: body.planType, ajo: body.ajo });
}

async function create(req, res) {
  const validationError = validateGroup(req.body);
  if (validationError) return res.status(400).json({ message: validationError });

  const { name, mode = 'personal', planType = 'flexible', startDate, ajo } = req.body;
  const groupData = {
    name: name.trim(),
    mode,
    planType,
    startDate: startDate ? new Date(startDate) : new Date()
  };
  if (planType === 'ajo') {
    groupData.ajo = { ...ajo };
    if (mode === 'managed') groupData.ajo.adminParticipates = ajo.adminParticipates === true;
    else delete groupData.ajo.adminParticipates;
  }

  try { res.json(await service.create(req.user.userId, groupData)); }
  catch (err) { res.status(500).send('Server Error'); }
}

async function list(req, res) {
  try { res.json(await service.listForUser(req.user.userId)); }
  catch (err) { console.error(err); res.status(500).send('Server Error'); }
}

async function updateType(req, res) {
  if (!isObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid group ID' });
  const validationError = validateGroupType(req.body);
  if (validationError) return res.status(400).json({ message: validationError });
  try {
    const result = await service.updateType(req.params.id, req.user.userId, req.body);
    if (result.missing) return res.status(404).json({ message: 'Group not found' });
    if (result.forbidden) return res.status(403).json({ message: 'Only the group owner can change its type' });
    if (result.hasOtherMembers) return res.status(409).json({ message: 'Remove other members before changing this group to personal' });
    if (result.pendingRequests) return res.status(409).json({ message: 'Resolve pending join requests before changing this group to personal' });
    if (result.pendingContributions) return res.status(409).json({ message: 'Resolve pending contribution approvals before changing the group mode' });
    if (result.hasRoundHistory) return res.status(409).json({ message: 'Group mode cannot change after Ajo round contributions have been recorded' });
    if (result.hasPayouts) return res.status(409).json({ message: 'Group type cannot change after an Ajo payout has been recorded' });
    if (result.ajoAmountLocked) return res.status(409).json({ message: 'Ajo contribution amount cannot change after round contributions are recorded' });
    if (result.invalidParticipantCount) return res.status(409).json({ message: 'Participant count cannot be lower than an existing contribution round' });
    if (result.participantCountTooSmall) return res.status(409).json({ message: 'Participant count cannot be lower than the current number of Ajo contributors' });
    return res.json(result.group);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
}

async function activate(req, res) {
  if (!isObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid group ID' });
  try {
    const result = await service.activate(req.params.id, req.user.userId);
    if (result.missing) return res.status(404).json({ message: 'Group not found' });
    if (result.forbidden) return res.status(403).json({ message: 'Only the group admin can activate it' });
    if (result.notManaged) return res.status(409).json({ message: 'Only managed groups require activation' });
    return res.json(result.group);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
}

async function deleteGroup(req, res) {
  if (!isObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid group ID' });
  try {
    const result = await service.deleteGroup(req.params.id, req.user.userId);
    if (result.missing) return res.status(404).json({ message: 'Group not found' });
    if (result.forbidden) return res.status(403).json({ message: 'Only the group admin can delete this group' });
    if (result.hasContributions) return res.status(409).json({ message: 'Groups with contribution records cannot be deleted' });
    if (result.deleting) return res.status(409).json({ message: 'This group is already being deleted' });
    return res.json({ message: 'Group deleted for all members' });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
}

async function getAjoRounds(req, res) {
  if (!isObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid group ID' });
  try {
    const result = await service.getAjoRounds(req.params.id, req.user.userId);
    if (result.missing) return res.status(404).json({ message: 'Group not found' });
    if (result.forbidden) return res.status(403).json({ message: 'You must belong to this group to view its rounds' });
    if (result.notAjo) return res.status(409).json({ message: 'This group does not use an Ajo rotation' });
    return res.json(result);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
}

async function updateRotationOrder(req, res) {
  const { memberIds } = req.body || {};
  if (!isObjectId(req.params.id) || !isObject(req.body) || !Array.isArray(memberIds) || !memberIds.every(isObjectId)) {
    return res.status(400).json({ message: 'Provide a valid ordered list of group member IDs' });
  }
  try {
    const result = await service.updateRotationOrder(req.params.id, req.user.userId, memberIds);
    if (result.missing) return res.status(404).json({ message: 'Group not found' });
    if (result.forbidden) return res.status(403).json({ message: 'Only the group admin can arrange the rotation' });
    if (result.notAjo) return res.status(409).json({ message: 'Only managed Ajo groups have an editable rotation' });
    if (result.invalidOrder) return res.status(400).json({ message: 'The rotation must include each current contributor exactly once' });
    return res.json(result);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
}

async function recordAjoPayout(req, res) {
  const { roundNumber, amount, paidAt } = req.body || {};
  if (!isObjectId(req.params.id) || !isObject(req.body) || !validInteger(roundNumber, 1) ||
      !isPositiveAmount(amount) || !isValidDate(paidAt)) {
    return res.status(400).json({ message: 'Enter a valid round, payout amount, and payout date' });
  }
  try {
    const result = await service.recordAjoPayout(req.params.id, req.user.userId, {
      roundNumber: Number(roundNumber), amount: Number(amount), paidAt
    });
    if (result.missing) return res.status(404).json({ message: 'Group not found' });
    if (result.forbidden) return res.status(403).json({ message: 'Only a group member can record their payout, and only the admin can record a managed-group payout' });
    if (result.notAjo) return res.status(409).json({ message: 'Payouts can only be recorded for Ajo groups' });
    if (result.inactive) return res.status(409).json({ message: 'Activate the managed group before recording payouts' });
    if (result.invalidRound) return res.status(400).json({ message: 'Choose a valid collection round' });
    if (result.beforeMaturity) return res.status(409).json({ message: 'A payout cannot be recorded before the pot date', potDate: result.potDate });
    if (result.futureDate) return res.status(400).json({ message: 'Payout date cannot be in the future' });
    if (result.wrongPersonalRound) return res.status(409).json({ message: 'This personal group has a different collection round saved' });
    if (result.orderMissing) return res.status(409).json({ message: 'Assign a collection order before recording this payout' });
    if (result.alreadyPaid) return res.status(409).json({ message: 'A payout has already been recorded for this round' });
    return res.status(201).json(result.payout);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
}

async function updatePersonalRound(req, res) {
  const personalRound = req.body?.personalRound;
  if (!isObjectId(req.params.id) || !isObject(req.body) || !validInteger(personalRound, 1)) {
    return res.status(400).json({ message: 'Choose a valid personal collection round' });
  }
  try {
    const result = await service.updatePersonalRound(req.params.id, req.user.userId, Number(personalRound));
    if (result.missing) return res.status(404).json({ message: 'Group not found' });
    if (result.forbidden) return res.status(403).json({ message: 'Only the personal group owner can update the collection round' });
    if (result.notPersonalAjo) return res.status(409).json({ message: 'This setting is only available for personal Ajo groups' });
    if (result.invalidRound) return res.status(400).json({ message: 'Collection round must be within the participant count' });
    if (result.locked) return res.status(409).json({ message: 'The collection round cannot be changed after a payout has been recorded' });
    return res.json({ personalRound: result.personalRound });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
}

module.exports = { create, list, updateType, activate, deleteGroup, getAjoRounds, updateRotationOrder, updatePersonalRound, recordAjoPayout, validateGroup, validateGroupType };
