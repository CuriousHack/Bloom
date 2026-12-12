const mongoose = require('mongoose');

const AjoScheduleSchema = new mongoose.Schema({
  frequency: { type: String, enum: ['daily', 'weekly', 'twiceMonthly', 'monthly'] },
  every: { type: Number, min: 1, default: 1 },
  weekday: { type: Number, min: 0, max: 6 },
  daysOfMonth: [{ type: Number, min: 1, max: 31 }],
  dayOfMonth: { type: Number, min: 1, max: 31 }
}, { _id: false });

const AjoPlanSchema = new mongoose.Schema({
  contributionAmount: { type: Number, min: 0 },
  participantCount: { type: Number, min: 2 },
  // Managed-group admins may administer without joining the contribution rotation.
  // Default true preserves the existing interpretation for Ajo groups created before this option existed.
  adminParticipates: { type: Boolean, default: true },
  rotationOrder: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  // Personal Ajo plans track the user's own place in the rotation.
  personalRound: { type: Number, min: 1 },
  schedule: { type: AjoScheduleSchema }
}, { _id: false });

const CooperativeSchema = new mongoose.Schema({
  name: { type: String, required: true },
  description: String,
  creator: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  members: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
  createdAt: { type: Date, default: Date.now },
  mode: { type: String, enum: ['personal', 'managed'], default: 'personal' },
  planType: { type: String, enum: ['flexible', 'ajo'], default: 'flexible' },
  status: { type: String, enum: ['pending', 'active'], default: 'active' },
  deletionPending: { type: Boolean, default: false, select: false },
  startDate: { type: Date, default: Date.now },
  joinCode: { type: String, unique: true, sparse: true, uppercase: true, trim: true },
  ajo: { type: AjoPlanSchema, default: undefined }
});

module.exports = mongoose.model('Cooperative', CooperativeSchema);
