const authService = require('../service/authService');

async function register(req, res) {
  try {
    const result = await authService.register(req.body);
    if (result.existing) return res.status(400).json({ message: 'User already exists' });
    res.json({ token: result.token, user: { id: result.user._id, fullName: result.user.fullName, email: result.user.email } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
}

async function login(req, res) {
  try {
    const result = await authService.login(req.body);
    if (!result) return res.status(400).json({ message: 'Invalid credentials' });
    res.json({ token: result.token, user: { id: result.user._id, fullName: result.user.fullName } });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: 'Server error' });
  }
}

async function updateProfile(req, res) {
  try {
    const user = await authService.updateProfile(req.user.userId, req.body.fullName);
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json({ _id: user._id, fullName: user.fullName, email: user.email });
  } catch (err) {
    res.status(500).send('Server Error');
  }
}

module.exports = { register, login, updateProfile };
