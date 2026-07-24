import { Router, Request, Response } from 'express';
import { getStats, findDuplicates, getOptimizerSuggestions, getSyncStatus, createVirtualFolder, deleteVirtualFolder, getDriveAccounts, logSync } from '../migrations/runner';

const router = Router();

function getUserId(req: Request): number {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) throw new Error('Unauthorized');
  const token = authHeader.split(' ')[1];
  const jwt = require('jsonwebtoken');
  const decoded = jwt.verify(token, process.env.JWT_SECRET || 'change-me');
  return decoded.userId;
}

router.get('/stats', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const stats = await getStats(userId);
    res.json(stats);
  } catch (err) {
    res.status(401).json({ error: 'Unauthorized' });
  }
});

router.get('/charts', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const accounts = await getDriveAccounts(userId);

    const chartData = await Promise.all(
      accounts.map(async (acc) => {
        const files = await require('../migrations/runner').listFiles(acc.id);
        const totalSize = files.files.reduce((sum: number, f: { size: string }) => sum + parseInt(f.size || '0'), 0);
        return {
          name: acc.email,
          value: totalSize,
          files: files.files.length
        };
      })
    );

    res.json({ chartData });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get charts data' });
  }
});

router.post('/sync', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { accountId } = req.body;
    const accounts = await getDriveAccounts(userId);
    const targetAccountIds = accountId ? [accountId] : accounts.map((a) => a.id);

    for (const acc of targetAccountIds) {
      await logSync(userId, acc, 'running', 'sync');
    }

    res.json({ success: true, message: 'Sync started' });
  } catch (err) {
    res.status(500).json({ error: 'Sync failed' });
  }
});

router.get('/sync/status', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const status = await getSyncStatus(userId);
    res.json(status);
  } catch (err) {
    res.status(401).json({ error: 'Unauthorized' });
  }
});

router.get('/duplicates', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const duplicates = await findDuplicates(userId);
    res.json({ duplicates });
  } catch (err) {
    res.status(401).json({ error: 'Unauthorized' });
  }
});

router.get('/optimizer/best-accounts', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const suggestions = await getOptimizerSuggestions(userId);
    res.json({ suggestions });
  } catch (err) {
    res.status(401).json({ error: 'Unauthorized' });
  }
});

router.post('/folders', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { name, color } = req.body;
    const folderId = await createVirtualFolder(userId, name, color);
    res.status(201).json({ id: folderId, name, color });
  } catch (err) {
    res.status(401).json({ error: 'Unauthorized' });
  }
});

router.delete('/folders/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    await deleteVirtualFolder(parseInt(id), userId);
    res.json({ success: true });
  } catch (err) {
    res.status(401).json({ error: 'Unauthorized' });
  }
});

export default router;
