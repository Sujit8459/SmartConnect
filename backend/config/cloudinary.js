const cloudinary = require('cloudinary').v2;
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const multer = require('multer');

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
});

/* ── Profile pictures ─────────────────────────────── */
const profileStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'smartconnect/profiles',
    resource_type: 'image',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp', 'gif'],
    transformation: [{ width: 400, height: 400, crop: 'fill', quality: 'auto' }],
  },
});

/* ── Chat / community media ───────────────────────── */
const mediaStorage = new CloudinaryStorage({
  cloudinary,
  params: async (req, file) => {
    const mime = file.mimetype || '';

    let resourceType = 'image';
    let formats = ['jpg', 'jpeg', 'png', 'gif', 'webp'];

    if (mime.startsWith('video/')) {
      resourceType = 'video';
      formats = ['mp4', 'webm', 'mov', 'avi', 'mkv', 'ogv'];
    } else if (mime.startsWith('audio/')) {
      // Cloudinary stores ALL audio under the "video" resource type
      resourceType = 'video';
      formats = ['mp3', 'wav', 'ogg', 'webm', 'm4a', 'aac', 'flac', 'opus'];
    }

    return {
      folder: 'smartconnect/media',
      resource_type: resourceType,
      // Don't restrict formats server-side — let Cloudinary accept anything
      // and do a secondary MIME check in middleware instead
    };
  },
});

/* ── Community icons ──────────────────────────────── */
const communityIconStorage = new CloudinaryStorage({
  cloudinary,
  params: {
    folder: 'smartconnect/community-icons',
    resource_type: 'image',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
    transformation: [{ width: 200, height: 200, crop: 'fill', quality: 'auto' }],
  },
});

/* ── Multer instances ─────────────────────────────── */
// Validate MIME before handing to Cloudinary
const mediaMimeFilter = (req, file, cb) => {
  const allowed = [
    'image/jpeg', 'image/png', 'image/gif', 'image/webp',
    'video/mp4', 'video/webm', 'video/quicktime', 'video/x-msvideo', 'video/ogg',
    'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/webm',
    'audio/mp4', 'audio/aac', 'audio/flac', 'audio/opus',
    'audio/x-m4a', 'application/octet-stream', // voice notes from some browsers
  ];
  if (allowed.includes(file.mimetype) || file.mimetype.startsWith('audio/') || file.mimetype.startsWith('video/') || file.mimetype.startsWith('image/')) {
    cb(null, true);
  } else {
    cb(new Error(`Unsupported file type: ${file.mimetype}`));
  }
};

const uploadProfile   = multer({ storage: profileStorage, limits: { fileSize: 5  * 1024 * 1024 } });
const uploadMedia     = multer({ storage: mediaStorage,   limits: { fileSize: 100 * 1024 * 1024 }, fileFilter: mediaMimeFilter });
const uploadCommunityIcon = multer({ storage: communityIconStorage, limits: { fileSize: 2 * 1024 * 1024 } });

module.exports = { cloudinary, uploadProfile, uploadMedia, uploadCommunityIcon };
