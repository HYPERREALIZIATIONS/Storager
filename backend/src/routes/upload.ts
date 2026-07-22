import express from 'express';
import multer from 'multer';
import { PrismaClient } from '@prisma/client';
import { authMiddleware } from '../middleware/auth';
import { uploadFileToDrive, getDriveClient } from '../services/googleDrive';

const router = express.Router();
const prisma = new PrismaClient();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: parseInt(process.env.MAX_UPLOAD_BYTES || '5368709120') }
});

router.post('/', authMiddleware, upload.single('file'), async (req, res) => {
  try {
    const userId = req.userId!;
    const body = req.body as any;
    const { accountId, folderId, sizeBytes, fileName, mimeType } = body;
    const file = req.file;

    if (!file) return res.status(400).json({ error: 'File required' });

    const targetAccountId = accountId as string;
    let targetFolderId = folderId as string;
    if (!targetFolderId) {
      const account = await prisma.connectedAccount.findFirst({ where: { id: targetAccountId, userId } });
      if (!account) return res.status(400).json({ error: 'Invalid account' });
      const drive = await getDriveClient(account);
      const driveFolderId = await require('../services/googleDrive').ensure9driveFolder(drive, account.id);
      targetFolderId = driveFolderId;
    }

    const result = await uploadFileToDrive({
      userId,
      accountId: targetAccountId,
      folderId: targetFolderId,
      fileBuffer: file.buffer,
      fileName: fileName || file.originalname,
      mimeType: mimeType || file.mimetype,
      sizeBytes: parseInt(sizeBytes || String(file.size))
    });

    res.status(201).json({ file: result });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Upload failed' });
  }
});

export default router;
