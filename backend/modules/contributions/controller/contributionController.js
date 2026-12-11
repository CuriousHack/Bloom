const service = require('../service/contributionService');

async function create(req, res) {
  try { res.json(await service.create(req.user.userId, req.body)); }
  catch (err) { console.error(err); res.status(500).send('Server Error'); }
}

async function listForCooperative(req, res) {
  try { res.json(await service.listForCooperative(req.params.cooperativeId, req.user.userId)); }
  catch (err) { res.status(500).send('Server Error'); }
}

async function listForUser(req, res) {
  try { res.json(await service.listForUser(req.user.userId)); }
  catch (err) { console.log(err); res.status(500).send('Server Error'); }
}

async function update(req, res) {
  try {
    const result = await service.update(req.params.id, req.user.userId, req.body);
    if (result.missing) return res.status(404).json({ message: 'Payment not found' });
    if (result.unauthorized) return res.status(401).json({ message: 'Unauthorized' });
    res.json(result.contribution);
  } catch (err) { res.status(500).send('Server Error'); }
}

module.exports = { create, listForCooperative, listForUser, update };
