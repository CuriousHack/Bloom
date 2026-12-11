const mongoose = require('mongoose');

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNonEmptyString = (value) => typeof value === 'string' && value.trim().length > 0;
const isStrongPassword = (value) => typeof value === 'string' && value.length >= 8 &&
  /[A-Z]/.test(value) && /\d/.test(value) && /[^A-Za-z0-9\s]/.test(value);
const isEmail = (value) => typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
const isObjectId = (value) => mongoose.isValidObjectId(value);
const isPositiveAmount = (value) => {
  if (value === '' || value === null || value === undefined || typeof value === 'boolean') return false;
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0;
};
const isValidDate = (value) => {
  if (typeof value !== 'string' || value.trim() === '') return false;
  const date = new Date(value);
  return !Number.isNaN(date.getTime());
};

module.exports = { isObject, isNonEmptyString, isStrongPassword, isEmail, isObjectId, isPositiveAmount, isValidDate };
