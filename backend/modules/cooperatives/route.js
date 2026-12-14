const express = require('express');
const auth = require('../../middleware/auth');
const controller = require('./controller/cooperativeController');
const membershipController = require('./controller/membershipController');
const router = express.Router();

router.post('/', auth, controller.create);
router.get('/', auth, controller.list);
router.get('/:id/ajo/rounds', auth, controller.getAjoRounds);
router.put('/:id/ajo/rotation', auth, controller.updateRotationOrder);
router.put('/:id/ajo/personal-round', auth, controller.updatePersonalRound);
router.put('/:id/type', auth, controller.updateType);
router.post('/:id/ajo/payouts', auth, controller.recordAjoPayout);
router.put('/:id/activate', auth, controller.activate);
router.delete('/:id', auth, controller.deleteGroup);
router.get('/join/:code', auth, membershipController.preview);
router.post('/join/:code', auth, membershipController.requestJoin);
router.post('/:id/members', auth, membershipController.addMember);
router.get('/:id/join-requests', auth, membershipController.listRequests);
router.put('/:id/join-requests/:requestId', auth, membershipController.reviewRequest);

module.exports = router;
