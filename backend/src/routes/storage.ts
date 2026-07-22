import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware } from '../middleware/auth';
import { getQuotaForAccount, getOrCreateRoot9driveFolder, listDriveFiles } from '../services/googleDrive';

const router = express.Router();
const prisma = new PrismaClient();

router.get('/summary', authMiddleware, async (req, res) => {
  try {
    const userId = req.userId!;
    const accounts = await prisma.connectedAccount.findMany({ where: { userId } });

    let totalQuota = 0;
    let totalUsed = 0;
    const accountSummaries = [];

    for (const acc of accounts) {
      const quota = await getQuotaForAccount(acc.id);
      totalQuota += quota.total;
      totalUsed += quota.used;
      accountSummaries.push({
        id: acc.id,
        email: acc.email,
        displayName: acc.displayName,
        ...quota
      });
    }

    res.json({
      totalAccounts: accounts.length,
      totalQuota,
      totalUsed,
      totalFree: totalQuota - totalUsed,
      accounts: accountSummaries
    });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to get storage summary' });
  }
});

export default router;
