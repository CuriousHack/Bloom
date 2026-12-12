const mongoose = require('mongoose');

const AjoPayoutSchema = new mongoose.Schema({
  cooperative: { type: mongoose.Schema.Types.ObjectId, ref: 'Cooperative', required: true, index: true },
  roundNumber: { type: Number, required: true, min: 1 },
  recipient: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  amount: { type: Number, required: true, min: 0.01 },
  paidAt: { type: Date, required: true },
  recordedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  createdAt: { type: Date, default: Date.now }
});

AjoPayoutSchema.index({ cooperative: 1, roundNumber: 1 }, { unique: true });

module.exports = mongoose.model('AjoPayout', AjoPayoutSchema);
