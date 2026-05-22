/**
 * routes/kyc.js — upload de docs KYC (multer)
 */

const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const db = require('../db/database');
const { auth } = require('../middleware/auth');
const log = require('../utils/logger');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads', 'kyc');
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `user${req.user.id}_${file.fieldname}_${Date.now()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.mimetype);
    if (!ok) return cb(new Error('Tipo de arquivo não permitido (jpg, png, webp ou pdf)'));
    cb(null, true);
  },
});

router.post('/kyc', auth,
  upload.fields([{ name: 'doc', maxCount: 1 }, { name: 'selfie', maxCount: 1 }]),
  (req, res) => {
    try {
      const docFile = req.files?.doc?.[0];
      const selfieFile = req.files?.selfie?.[0];
      if (!docFile || !selfieFile) {
        return res.status(400).json({ error: 'Envie documento e selfie' });
      }
      db.prepare(`
        UPDATE users SET kyc_doc_path = ?, kyc_selfie_path = ?, kyc_status = 'pending' WHERE id = ?
      `).run(docFile.filename, selfieFile.filename, req.user.id);
      log.info('kyc submitted', { user: req.user.id });
      res.json({ success: true, status: 'pending' });
    } catch (err) {
      log.error('kyc error', err.message);
      res.status(500).json({ error: 'Erro ao enviar documentos' });
    }
  }
);

module.exports = router;
