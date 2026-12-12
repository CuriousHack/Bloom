const Cooperative = require('../model/Cooperative');
const JoinRequest = require('../model/JoinRequest');
const User = require('../../auth/model/User');

function isAtCapacity(group) {
  const capacity = group.ajo?.participantCount;
  return Number.isInteger(capacity) && participantCount(group) >= capacity;
}

function participantCount(group) {
  const members = group.members || [];
  const adminIsMember = group.creator && members.some((member) =>
    (member._id || member).toString() === group.creator.toString()
  );
  const adminExcluded = group.mode === 'managed' && group.planType === 'ajo' &&
    group.ajo?.adminParticipates === false && adminIsMember;
  return members.length - (adminExcluded ? 1 : 0);
}

function syncAjoRotationOrder(group) {
  if (group.mode !== 'managed' || group.planType !== 'ajo' || !group.ajo) return;
  const eligible = (group.members || []).filter((member) =>
    group.ajo.adminParticipates !== false || member.toString() !== group.creator.toString()
  );
  const current = group.ajo.rotationOrder || [];
  if (!current.length) {
    group.ajo.rotationOrder = eligible;
    return;
  }
  const existingIds = new Set(current.map((member) => member.toString()));
  for (const member of eligible) {
    if (!existingIds.has(member.toString())) current.push(member);
  }
  group.ajo.rotationOrder = current;
}

async function getJoinPreview(code) {
  const group = await Cooperative.findOne({ joinCode: code.trim().toUpperCase(), mode: 'managed' })
    .select('name mode planType status startDate members ajo creator')
    .populate('creator', 'fullName email');
  if (!group) return { missing: true };
  return {
    group: {
      _id: group._id,
      name: group.name,
      planType: group.planType,
      status: group.status,
      startDate: group.startDate,
      admin: group.creator ? { fullName: group.creator.fullName, email: group.creator.email } : null,
      memberCount: participantCount(group),
      participantCount: group.ajo?.participantCount,
      adminParticipates: group.ajo?.adminParticipates !== false
    }
  };
}

async function requestToJoin(userId, code) {
  const group = await Cooperative.findOne({ joinCode: code.trim().toUpperCase(), mode: 'managed' });
  if (!group) return { missing: true };
  if (group.members.some((member) => member.toString() === userId)) return { alreadyMember: true };
  if (isAtCapacity(group)) return { full: true };

  const existing = await JoinRequest.findOne({ cooperative: group._id, user: userId, status: 'pending' });
  if (existing) return { request: existing, alreadyRequested: true };

  const request = await new JoinRequest({ cooperative: group._id, user: userId }).save();
  return { request };
}

async function addMemberByEmail(groupId, adminId, email) {
  const group = await Cooperative.findById(groupId);
  if (!group) return { missing: true };
  if (group.creator.toString() !== adminId) return { forbidden: true };
  if (group.mode !== 'managed') return { notManaged: true };
  if (isAtCapacity(group)) return { full: true };

  const user = await User.findOne({ email: email.trim().toLowerCase() }).select('_id fullName');
  if (!user) return { userMissing: true };
  if (group.members.some((member) => member.toString() === user._id.toString())) return { alreadyMember: true };

  group.members.push(user._id);
  syncAjoRotationOrder(group);
  await group.save();
  return { group, member: { _id: user._id, fullName: user.fullName } };
}

async function listJoinRequests(groupId, adminId) {
  const group = await Cooperative.findById(groupId).select('creator mode');
  if (!group) return { missing: true };
  if (group.creator.toString() !== adminId) return { forbidden: true };
  if (group.mode !== 'managed') return { notManaged: true };
  const requests = await JoinRequest.find({ cooperative: groupId, status: 'pending' })
    .populate('user', 'fullName')
    .sort({ createdAt: 1 });
  return { requests };
}

async function reviewJoinRequest(groupId, requestId, adminId, decision) {
  const group = await Cooperative.findById(groupId);
  if (!group) return { missing: true };
  if (group.creator.toString() !== adminId) return { forbidden: true };
  if (group.mode !== 'managed') return { notManaged: true };

  const request = await JoinRequest.findOne({ _id: requestId, cooperative: groupId });
  if (!request) return { requestMissing: true };
  if (request.status !== 'pending') return { resolved: true };
  if (decision === 'approve') {
    if (isAtCapacity(group)) return { full: true };
    if (!group.members.some((member) => member.toString() === request.user.toString())) group.members.push(request.user);
    syncAjoRotationOrder(group);
    await group.save();
    request.status = 'approved';
  } else {
    request.status = 'rejected';
  }
  request.reviewedAt = new Date();
  request.reviewedBy = adminId;
  await request.save();
  return { request, group };
}

module.exports = { getJoinPreview, requestToJoin, addMemberByEmail, listJoinRequests, reviewJoinRequest, isAtCapacity };
