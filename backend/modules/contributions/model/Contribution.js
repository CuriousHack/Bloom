const mongoose = require('mongoose');

const ContributionSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  cooperative: { type: mongoose.Schema.Types.ObjectId, ref: 'Cooperative', required: true },
  amount: { type: Number, required: true },
  date: { type: Date, required: true },
  description: String,
  monthKey: { type: String },
  // No default: legacy documents use their ObjectId timestamp as their creation time.
  createdAt: { type: Date },
  lastUpdatedAt: { type: Date, default: null },
  changeHistory: [{
    _id: false,
    changedAt: { type: Date, required: true },
    changes: { type: mongoose.Schema.Types.Mixed, required: true }
  }]
});

module.exports = mongoose.model('Contribution', ContributionSchema);
