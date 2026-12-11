const service = require('../service/cooperativeService');
const { isObject, isNonEmptyString, isPositiveAmount, isValidDate } = require('../../../utils/validation');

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
  if (planType === 'ajo') groupData.ajo = ajo;

  try { res.json(await service.create(req.user.userId, groupData)); }
  catch (err) { res.status(500).send('Server Error'); }
}

async function list(req, res) {
  try { res.json(await service.listForUser(req.user.userId)); }
  catch (err) { console.error(err); res.status(500).send('Server Error'); }
}

module.exports = { create, list, validateGroup };
