const mongoose = require('mongoose');

const JoinRequestSchema = new mongoose.Schema({
  cooperative: { type: mongoose.Schema.Types.ObjectId, ref: 'Cooperative', required: true, index: true },
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
  createdAt: { type: Date, default: Date.now },
  reviewedAt: Date,
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
});

JoinRequestSchema.index({ cooperative: 1, user: 1, status: 1 });

module.exports = mongoose.model('JoinRequest', JoinRequestSchema);
