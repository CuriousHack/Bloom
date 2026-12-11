const express = require('express');
const auth = require('../../middleware/auth');
const controller = require('./controller/contributionController');
const router = express.Router();

router.post('/', auth, controller.create);
router.get('/:cooperativeId', auth, controller.listForCooperative);
router.get('/', auth, controller.listForUser);
router.put('/:id', auth, controller.update);

module.exports = router;
