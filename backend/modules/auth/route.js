const express = require('express');
const auth = require('../../middleware/auth');
const controller = require('./controller/authController');
const router = express.Router();

router.post('/register', controller.register);
router.post('/login', controller.login);
router.put('/profile', auth, controller.updateProfile);

module.exports = router;
