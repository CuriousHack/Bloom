const express = require('express');
const auth = require('../../middleware/auth');
const controller = require('./controller/cooperativeController');
const router = express.Router();

router.post('/', auth, controller.create);
router.get('/', auth, controller.list);

module.exports = router;
