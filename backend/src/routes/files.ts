import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware } from '../middleware/auth';
import { listDriveFiles, syncDriveToDb, getQuotaForAccount } from '../services/googleDrive';

const router = express.Router();
const prisma = new PrismaClient();

router.get('/', authMiddleware, async (req, res) => {
  try {
    const { accountId, folderId, q } = req.query;
    const userId = req.userId!;

    if (!accountId) {
      const accounts = await prisma.connectedAccount.findMany({
        where: { userId },
        select: { id: true, email: true, displayName: true, provider: true }
      });
      return res.json({ accounts, defaultAccountId: accounts[0]?.id || null });
    }

    const files = await listDriveFiles({
      userId,
      accountId: accountId as string,
      folderId: folderId as string | undefined,
      q: q as string | undefined
    });

    res.json({ files, accountId });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to list files' });
  }
});

router.get('/:id', authMiddleware, async (req, res) => {
  try {
    const userId = req.userId!;
    const fileId = req.params.id;

    const file = await prisma.file.findFirst({
      where: { id: fileId, userId }
    });

    if (!file) return res.status(404).json({ error: 'File not found' });

    const account = await prisma.connectedAccount.findUnique({ where: { id: file.connectedAccountId } });
    if (!account) return res.status(404).json({ error: 'Account not found' });

    const drive = await require('../services/googleDrive').getDriveClient(account);
    const driveFile = await drive.files.get({
      fileId: file.driveFileId,
      fields: 'id,name,mimeType,size,webViewLink,webContentLink,createdTime,modifiedTime,parents'
    });

    res.json({ ...file, driveFile: driveFile.data });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to get file' });
  }
});

router.patch('/:id', authMiddleware, async (req, res) => {
  try {
    const userId = req.userId!;
    const fileId = req.params.id;
    const { name, parentFolderId } = req.body;

    const file = await prisma.file.findFirst({ where: { id: fileId, userId } });
    if (!file) return res.status(404).json({ error: 'File not found' });

    const updated = await prisma.file.update({
      where: { id: fileId },
      data: { ...(name && { name }), ...(parentFolderId && { parentFolderId }) }
    });

    res.json(updated);
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to update file' });
  }
});

router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const userId = req.userId!;
    const fileId = req.params.id;

    const file = await prisma.file.findFirst({ where: { id: fileId, userId } });
    if (!file) return res.status(404).json({ error: 'File not found' });

    await prisma.file.update({
      where: { id: fileId },
      data: { trashed: true }
    });

    res.status(204).send();
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to delete file' });
  }
});

router.post('/sync-google', authMiddleware, async (req, res) => {
  try {
    const userId = req.userId!;
    const accounts = await prisma.connectedAccount.findMany({ where: { userId } });
    let total = 0;
    for (const acc of accounts) {
      const result = await syncDriveToDb(userId, acc.id);
      total += result.synced;
    }
    res.json({ synced: total });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Sync failed' });
  }
});

export default router;
