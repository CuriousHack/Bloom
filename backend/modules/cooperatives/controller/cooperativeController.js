const service = require('../service/cooperativeService');

async function create(req, res) {
  try { res.json(await service.create(req.user.userId, req.body.name)); }
  catch (err) { res.status(500).send('Server Error'); }
}

async function list(req, res) {
  try { res.json(await service.listForUser(req.user.userId)); }
  catch (err) { console.error(err); res.status(500).send('Server Error'); }
}

module.exports = { create, list };
