const jwt = require('jsonwebtoken');
const User = require('../model/User');

async function register({ fullName, email, password }) {
  let user = await User.findOne({ email });
  if (user) return { existing: true };
  user = new User({ fullName, email, password });
  try {
    await user.save();
  } catch (err) {
    // A unique index can reject concurrent registrations after the lookup above.
    if (err.code === 11000) return { existing: true };
    throw err;
  }
  const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
  return { token, user };
}

async function login({ email, password }) {
  const user = await User.findOne({ email });
  if (!user || !(await user.comparePassword(password))) return null;
  const token = jwt.sign({ userId: user._id }, process.env.JWT_SECRET, { expiresIn: '7d' });
  return { token, user };
}

async function updateProfile(userId, fullName) {
  const user = await User.findById(userId);
  if (!user) return null;
  if (fullName) user.fullName = fullName;
  await user.save();
  return user;
}

module.exports = { register, login, updateProfile };
