const authService = require('../service/authService');
const { isObject, isNonEmptyString, isEmail } = require('../../../utils/validation');

async function register(req, res) {
  if (!isObject(req.body) || !isNonEmptyString(req.body.fullName) || !isEmail(req.body.email) || !isNonEmptyString(req.body.password)) {
    return res.status(400).json({ message: 'Enter a valid full name, email, and password' });
  }
  try {
    const result = await authService.register({ ...req.body, fullName: req.body.fullName.trim(), email: req.body.email.trim().toLowerCase() });
    if (result.existing) return res.status(400).json({ message: 'User already exists' });
    res.json({ token: result.token, user: { id: result.user._id, fullName: result.user.fullName, email: result.user.email } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
}

async function login(req, res) {
  if (!isObject(req.body) || !isEmail(req.body.email) || !isNonEmptyString(req.body.password)) {
    return res.status(400).json({ message: 'Enter a valid email and password' });
  }
  try {
    const result = await authService.login({ ...req.body, email: req.body.email.trim().toLowerCase() });
    if (!result) return res.status(400).json({ message: 'Invalid credentials' });
    res.json({ token: result.token, user: { id: result.user._id, fullName: result.user.fullName } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
}

async function updateProfile(req, res) {
  if (!isObject(req.body) || !isNonEmptyString(req.body.fullName)) {
    return res.status(400).json({ message: 'Full name is required' });
  }
  try {
    const user = await authService.updateProfile(req.user.userId, req.body.fullName.trim());
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ _id: user._id, fullName: user.fullName, email: user.email });
  } catch (err) {
    res.status(500).send('Server Error');
  }
}

module.exports = { register, login, updateProfile };
