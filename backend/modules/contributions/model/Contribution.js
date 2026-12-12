const mongoose = require('mongoose');

const ContributionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  cooperative: { type: mongoose.Schema.Types.ObjectId, ref: 'Cooperative', required: true },
  roundNumber: { type: Number, min: 1 },
  amount: { type: Number, required: true },
  date: { type: Date, required: true },
  description: String,
  monthKey: { type: String },
  // No default: legacy documents use their ObjectId timestamp as their creation time.
  createdAt: { type: Date },
  lastUpdatedAt: { type: Date, default: null },
  approvalStatus: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'approved' },
  submittedAt: { type: Date },
  reviewedAt: { type: Date },
  reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  pendingUpdate: {
    requestedAt: Date,
    changes: mongoose.Schema.Types.Mixed
  },
  changeHistory: [{
    _id: false,
    changedAt: { type: Date, required: true },
    changes: { type: mongoose.Schema.Types.Mixed, required: true },
    status: { type: String, enum: ['pending', 'approved', 'rejected'] },
    reviewedAt: Date,
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' }
  }]
});

ContributionSchema.index(
  { cooperative: 1, user: 1, roundNumber: 1 },
  { unique: true, partialFilterExpression: { roundNumber: { $exists: true } } }
);

module.exports = mongoose.model('Contribution', ContributionSchema);
