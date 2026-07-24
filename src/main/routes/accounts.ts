import { Router, Request, Response } from 'express';
import { getDriveAccounts, removeDriveAccount, connectDriveAccount } from '../migrations/runner';
import { exchangeCodeForTokens, createGoogleOAuthClient } from '../auth';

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
    const accounts = await getDriveAccounts(userId);
    res.json({ accounts });
  } catch (err) {
    res.status(401).json({ error: 'Unauthorized' });
  }
});

router.post('/connect', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { code, redirectUri } = req.body;

    if (!code) {
      return res.status(400).json({ error: 'Authorization code required' });
    }

    const tokens = await exchangeCodeForTokens(code, redirectUri);

    const google = require('googleapis');
    const client = createGoogleOAuthClient(redirectUri);
    client.setCredentials({ access_token: tokens.access_token, refresh_token: tokens.refresh_token });
    const oauth2 = new google.google.oauth2({ version: 'v2', auth: client });
    const userInfo = await oauth2.userinfo.get();
    const email = userInfo.data.email || 'unknown';

    const accountId = await connectDriveAccount(userId, email, tokens);
    res.status(201).json({ id: accountId, email });
  } catch (err) {
    console.error('Connect account error:', err);
    res.status(500).json({ error: 'Failed to connect account' });
  }
});

router.delete('/:id', async (req: Request, res: Response) => {
  try {
    const userId = getUserId(req);
    const { id } = req.params;
    await removeDriveAccount(parseInt(id), userId);
    res.json({ success: true });
  } catch (err) {
    res.status(401).json({ error: 'Unauthorized' });
  }
});

export default router;
