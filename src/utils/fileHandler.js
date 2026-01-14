const multer = require('multer');
const path = require('path');
const fs = require('fs').promises;
const config = require('../config');

const uploadsDir = path.join(__dirname, '../../', config.UPLOAD_DIR);

// Create uploads directory
async function ensureUploadDir() {
  await fs.mkdir(uploadsDir, { recursive: true });
}

// Multer storage configuration
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadsDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    cb(null, 'field-' + uniqueSuffix + path.extname(file.originalname));
  }
});

// File filter
const fileFilter = (req, file, cb) => {
  const extname = config.ALLOWED_FILE_TYPES.test(path.extname(file.originalname).toLowerCase());
  const mimetype = config.ALLOWED_FILE_TYPES.test(file.mimetype);
  
  if (mimetype && extname) {
    return cb(null, true);
  }
  cb(new Error('Only .png, .jpg and .jpeg format allowed!'));
};

// Upload middleware
const upload = multer({
  storage: storage,
  limits: { fileSize: config.MAX_FILE_SIZE },
  fileFilter: fileFilter
});

module.exports = { upload, ensureUploadDir, uploadsDir };