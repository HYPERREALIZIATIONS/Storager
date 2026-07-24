import { Router, Request, Response } from 'express';
import { uploadStream } from '../background';
import { getAccount, logSync } from '../migrations/runner';
import { db } from '../server';

const router = Router();

function getUserId(req: Request): number {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) throw new Error('Unauthorized');
  const token = authHeader.split(' ')[1];
  const jwt = require('jsonwebtoken');
  const decoded = jwt.verify(token, process.env.JWT_SECRET || 'change-me');
  return decoded.userId;
}

router.post('/', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { accountId, parentFolderId, filename, mimeType, data } = req.body;

    if (!data || !Buffer.isBuffer(data) && !Array.isArray(data)) {
      return res.status(400).json({ error: 'Invalid file data' });
    }

    const account = await getAccount(accountId);
    if (!account) {
      return res.status(404).json({ error: 'Account not found' });
    }

    const buffer = Buffer.isBuffer(data) ? data : Buffer.from(data);
    const stream = new (require('stream').Readable)();
    stream.push(buffer);
    stream.push(null);

    const file = await uploadStream(account, stream, filename, mimeType || 'application/octet-stream', parentFolderId || null);

    await db('files').insert({
      user_id: userId,
      account_id: accountId,
      drive_file_id: file.id,
      name: file.name,
      mime_type: file.mimeType,
      size: file.size,
      parent_drive_id: file.parents[0] || null,
      modified_time: file.modifiedTime,
      trashed: false
    });

    await logSync(userId, accountId, 'completed', 'upload', filename);
    res.json({ file });
  } catch (err) {
    console.error('Upload error:', err);
    res.status(500).json({ error: 'Upload failed' });
  }
});

export default router;
