import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware } from '../middleware/auth';

const router = express.Router();
const prisma = new PrismaClient();

router.get('/', authMiddleware, async (req, res) => {
  try {
    const userId = req.userId!;
    const folders = await prisma.folder.findMany({
      where: { userId },
      include: { childFolders: true, files: { where: { trashed: false } } }
    });
    res.json({ folders });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to list folders' });
  }
});

router.post('/', authMiddleware, async (req, res) => {
  try {
    const userId = req.userId!;
    const { name, parentFolderId } = req.body;
    if (!name) return res.status(400).json({ error: 'Name required' });

    const folder = await prisma.folder.create({
      data: { userId, name, parentFolderId: parentFolderId || null }
    });
    res.status(201).json(folder);
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to create folder' });
  }
});

router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const userId = req.userId!;
    const folder = await prisma.folder.findFirst({
      where: { id: req.params.id, userId }
    });
    if (!folder) return res.status(404).json({ error: 'Folder not found' });

    await prisma.folder.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to delete folder' });
  }
});

export default router;
