const service = require('../service/membershipService');
const { isEmail, isObject, isObjectId, isNonEmptyString } = require('../../../utils/validation');

function validJoinCode(code) {
  return typeof code === 'string' && /^[a-f0-9]{32}$/i.test(code.trim());
}

async function preview(req, res) {
  if (!validJoinCode(req.params.code)) return res.status(400).json({ message: 'Invalid group code' });
  try {
    const result = await service.getJoinPreview(req.params.code);
    if (result.missing) return res.status(404).json({ message: 'Managed group not found' });
    return res.json(result.group);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
}

async function requestJoin(req, res) {
  if (!validJoinCode(req.params.code)) return res.status(400).json({ message: 'Invalid group code' });
  try {
    const result = await service.requestToJoin(req.user.userId, req.params.code);
    if (result.missing) return res.status(404).json({ message: 'Managed group not found' });
    if (result.alreadyMember) return res.status(409).json({ message: 'You are already a member of this group' });
    if (result.full) return res.status(409).json({ message: 'This group has reached its planned member count' });
    return res.status(result.alreadyRequested ? 200 : 201).json({
      message: 'Your request to join has been sent to the group admin',
      status: result.request.status
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
}

async function addMember(req, res) {
  if (!isObjectId(req.params.id) || !isObject(req.body) || !isEmail(req.body.email)) {
    return res.status(400).json({ message: 'Enter a valid group ID and member email' });
  }
  try {
    const result = await service.addMemberByEmail(req.params.id, req.user.userId, req.body.email);
    if (result.missing) return res.status(404).json({ message: 'Group not found' });
    if (result.forbidden) return res.status(403).json({ message: 'Only the group admin can add members' });
    if (result.notManaged) return res.status(409).json({ message: 'Only managed groups support member management' });
    if (result.userMissing) return res.status(404).json({ message: 'No Bloom account found for that email' });
    if (result.alreadyMember) return res.status(409).json({ message: 'That user is already a member' });
    if (result.full) return res.status(409).json({ message: 'This group has reached its planned member count' });
    return res.json({ group: result.group, member: result.member });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
}

async function listRequests(req, res) {
  if (!isObjectId(req.params.id)) return res.status(400).json({ message: 'Invalid group ID' });
  try {
    const result = await service.listJoinRequests(req.params.id, req.user.userId);
    if (result.missing) return res.status(404).json({ message: 'Group not found' });
    if (result.forbidden) return res.status(403).json({ message: 'Only the group admin can review join requests' });
    if (result.notManaged) return res.status(409).json({ message: 'Only managed groups have join requests' });
    return res.json(result.requests);
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
}

async function reviewRequest(req, res) {
  if (!isObjectId(req.params.id) || !isObjectId(req.params.requestId) || !isObject(req.body) ||
      !['approve', 'reject'].includes(req.body.decision) || !isNonEmptyString(req.body.decision)) {
    return res.status(400).json({ message: 'Choose approve or reject for a valid join request' });
  }
  try {
    const result = await service.reviewJoinRequest(req.params.id, req.params.requestId, req.user.userId, req.body.decision);
    if (result.missing) return res.status(404).json({ message: 'Group not found' });
    if (result.forbidden) return res.status(403).json({ message: 'Only the group admin can review join requests' });
    if (result.notManaged) return res.status(409).json({ message: 'Only managed groups have join requests' });
    if (result.requestMissing) return res.status(404).json({ message: 'Join request not found' });
    if (result.resolved) return res.status(409).json({ message: 'Join request has already been reviewed' });
    if (result.full) return res.status(409).json({ message: 'This group has reached its planned member count' });
    return res.json({ message: `Join request ${req.body.decision === 'approve' ? 'approved' : 'rejected'}`, request: result.request });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ message: 'Server error' });
  }
}

module.exports = { preview, requestJoin, addMember, listRequests, reviewRequest };
