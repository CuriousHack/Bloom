const service = require('../service/cooperativeService');
const { isObject, isNonEmptyString } = require('../../../utils/validation');

async function create(req, res) {
  if (!isObject(req.body) || !isNonEmptyString(req.body.name)) {
    return res.status(400).json({ message: 'Society name is required' });
  }
  try { res.json(await service.create(req.user.userId, req.body.name.trim())); }
  catch (err) { res.status(500).send('Server Error'); }
}

async function list(req, res) {
  try { res.json(await service.listForUser(req.user.userId)); }
  catch (err) { console.error(err); res.status(500).send('Server Error'); }
}

module.exports = { create, list };
