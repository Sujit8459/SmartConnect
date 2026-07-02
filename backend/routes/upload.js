const express = require('express');
const router = express.Router();
const { protect } = require('../middleware/auth');
const { uploadMedia } = require('../config/cloudinary');
const { uploadLimiter } = require('../middleware/rateLimiter');

// POST /api/upload/media  (used by community chat & other direct uploads)
// Field name: 'file'
router.post(
  '/media',
  protect,
  uploadLimiter,
  uploadMedia.single('file'),
  (req, res) => {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }
    res.json({
      success: true,
      url:          req.file.path,       // Cloudinary secure URL
      publicId:     req.file.filename,   // Cloudinary public_id
      resourceType: req.file.mimetype,
      originalName: req.file.originalname,
    });
  }
);

module.exports = router;
