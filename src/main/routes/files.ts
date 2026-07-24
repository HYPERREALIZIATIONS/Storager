import { Router, Request, Response } from 'express';
import { listFiles, getDriveAccounts, getAccount } from '../migrations/runner';
import { db } from '../server';
import { downloadStream, trashFile } from '../background';

const router = Router();

function getUserId(req: Request): number {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) throw new Error('Unauthorized');
  const token = authHeader.split(' ')[1];
  const jwt = require('jsonwebtoken');
  const decoded = jwt.verify(token, process.env.JWT_SECRET || 'change-me');
  return decoded.userId;
}

router.get('/', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { accountId, folderId, pageToken } = req.query;
    const accounts = await getDriveAccounts(userId);
    const targetAccountId = accountId ? parseInt(accountId as string) : accounts[0]?.id;

    if (!targetAccountId) {
      return res.json({ files: [], nextPageToken: undefined });
    }

    const result = await listFiles(targetAccountId, folderId as string | undefined, pageToken as string | undefined);
    res.json(result);
  } catch (err) {
    console.error('List files error:', err);
    res.status(500).json({ error: 'Failed to list files' });
  }
});

router.patch('/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    const { virtualFolderId } = req.body;

    const knex = require('knex').default({
      client: 'better-sqlite3',
      connection: { filename: req.app.get('dbPath') },
      useNullAsDefault: true
    });

    await knex('files')
      .where({ id: parseInt(id), user_id: userId })
      .update({ virtual_folder_id: virtualFolderId, updated_at: new Date().toISOString() });

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update file' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;

    const file = await db('files').where({ id: parseInt(id), user_id: userId }).first();
    if (!file) {
      return res.status(404).json({ error: 'File not found' });
    }

    const account = await getAccount(file.account_id);
    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }

    await trashFile(account, file.drive_file_id);
    await db('files').where({ id: parseInt(id), user_id: userId }).update({ trashed: true });

    res.json({ success: true });
  } catch (err) {
    console.error('Delete file error:', err);
    res.status(500).json({ error: 'Failed to delete file' });
  }
});

router.get('/:id/content', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;

    const file = await db('files').where({ id: parseInt(id), user_id: userId }).first();
    if (!file) {
      return res.status(404).json({ error: 'File not found' });
    }

    const account = await getAccount(file.account_id);
    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }

    const stream = await downloadStream(account, file.drive_file_id);
    res.setHeader('Content-Type', file.mime_type || 'application/octet-stream');
    stream.pipe(res);
  } catch (err) {
    console.error('Download file error:', err);
    res.status(500).json({ error: 'Failed to download file' });
  }
});

export default router;
