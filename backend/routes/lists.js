const express = require('express');
const router  = express.Router();
const ctrl    = require('../controllers/listController');
const { protect } = require('../middleware/auth');

router.use(protect);

// Contact lists
router.get('/',                           ctrl.getLists);
router.post('/',                          ctrl.createList);
router.put('/:id',                        ctrl.updateList);
router.delete('/:id',                     ctrl.deleteList);
router.post('/:id/members',               ctrl.addMember);
router.delete('/:id/members/:refId',      ctrl.removeMember);

// DND
router.get('/dnd/rules',                  ctrl.getDNDRules);
router.post('/dnd/rules',                 ctrl.createDNDRule);
router.delete('/dnd/rules/:id',           ctrl.deleteDNDRule);
router.get('/dnd/hidden',                 ctrl.getHiddenIds);

// PIN
router.post('/dnd/pin',                   ctrl.setDNDPin);
router.post('/dnd/pin/verify',            ctrl.verifyDNDPin);
router.get('/dnd/pin/status',             ctrl.hasDNDPin);

// Stats
router.get('/stats',                      ctrl.getStats);

module.exports = router;
