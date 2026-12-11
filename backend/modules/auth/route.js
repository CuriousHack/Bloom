const express = require('express');
const auth = require('../../middleware/auth');
const createRateLimit = require('../../middleware/rateLimit');
const controller = require('./controller/authController');
const router = express.Router();

router.post('/register', createRateLimit({ windowMs: 15 * 60 * 1000, max: 5, message: 'Too many registration attempts. Try again later.' }), controller.register);
router.post('/login', createRateLimit({ windowMs: 15 * 60 * 1000, max: 10, message: 'Too many sign-in attempts. Try again later.' }), controller.login);
router.put('/profile', auth, controller.updateProfile);
router.put('/password', auth, controller.changePassword);

module.exports = router;
