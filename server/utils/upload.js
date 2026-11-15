const multer = require('multer');
const path = require('path');
const fs = require('fs');

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const MAX_SIZE = 5 * 1024 * 1024; // 5 MB per photo (FR-012)
const MAX_FILES = 10; // photos per upload (FR-012)

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = file.mimetype === 'image/png' ? '.png' : '.jpg';
    cb(null, Date.now() + '-' + Math.round(Math.random() * 1e9) + ext);
  },
});

// only JPEG and PNG are allowed
function fileFilter(req, file, cb) {
  if (file.mimetype === 'image/jpeg' || file.mimetype === 'image/png') {
    cb(null, true);
  } else {
    // skip this file but remember its name so we can tell the owner
    req.rejectedFiles = req.rejectedFiles || [];
    req.rejectedFiles.push(file.originalname);
    cb(null, false);
  }
}

const upload = multer({
  storage,
  fileFilter,
  limits: { fileSize: MAX_SIZE, files: MAX_FILES },
});

// the address that gets saved in the database
function photoUrl(file) {
  return '/uploads/' + file.filename;
}

// delete uploaded files again, e.g. when saving to the database fails
function removeFiles(files) {
  (files || []).forEach((f) => fs.unlink(f.path, () => {}));
}

module.exports = { upload, photoUrl, removeFiles, MAX_FILES, MAX_SIZE };