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

module.exports = { create, list, activate, deleteGroup, getAjoRounds, updateRotationOrder, validateGroup };
