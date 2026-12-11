const mongoose = require('mongoose');

const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const isNonEmptyString = (value) => typeof value === 'string' && value.trim().length > 0;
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

module.exports = { isObject, isNonEmptyString, isEmail, isObjectId, isPositiveAmount, isValidDate };
