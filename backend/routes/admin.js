const express = require('express');
const router  = express.Router();
const { protect }    = require('../middleware/auth');
const { adminOnly }  = require('../middleware/adminAuth');
const ctrl           = require('../controllers/adminController');

// All admin routes require JWT auth + global admin flag
router.use(protect, adminOnly);

router.get('/stats',          ctrl.getStats);
router.get('/reports',        ctrl.getReports);
router.patch('/reports/:id',  ctrl.reviewReport);
router.get('/users',          ctrl.getUsers);
router.patch('/users/:id',    ctrl.updateUser);

module.exports = router;
