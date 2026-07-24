import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import { db } from '../server';
import { signToken, verifyToken, exchangeCodeForTokens, createGoogleOAuthClient } from '../auth';
import { connectDriveAccount } from '../migrations/runner';

const router = Router();

router.post('/register', async (req: Request, res: Response) => {
  try {
    const { email, password, name } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const existing = await db('users').where({ email }).first();
    if (existing) {
      return res.status(409).json({ error: 'User already exists' });
    }

    const passwordHash = await bcrypt.hash(password, 12);

    const [userId] = await db('users').insert({
      email,
      password_hash: passwordHash,
      name: name || email.split('@')[0]
    });

    const token = signToken({ userId: userId as number, email });

    res.status(201).json({ token, email, name: name || email.split('@')[0] });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed' });
  }
});

router.post('/login', async (req: Request, res: Response) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const user = await db('users').where({ email }).first();
    if (!user) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = signToken({ userId: user.id, email: user.email });
    res.json({ token, email: user.email, name: user.name });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

router.post('/google/connect', async (req: Request, res: Response) => {
  try {
    const { redirectUri } = req.body;
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      return res.status(500).json({ error: 'Google OAuth not configured' });
    }

    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${clientId}&` +
      `redirect_uri=${encodeURIComponent(redirectUri)}&` +
      `response_type=code&` +
      `scope=https://www.googleapis.com/auth/drive&` +
      `access_type=offline&` +
      `prompt=consent`;

    res.json({ authUrl });
  } catch (err) {
    console.error('Google connect error:', err);
    res.status(500).json({ error: 'Failed to initiate Google OAuth' });
  }
});

router.post('/google/callback', async (req: Request, res: Response) => {
  try {
    const { code, userId, redirectUri } = req.body;

    if (!code) {
      return res.status(400).json({ error: 'Authorization code is required' });
    }

    const tokens = await exchangeCodeForTokens(code, redirectUri);

    const oAuth2Client = createGoogleOAuthClient(redirectUri);
    oAuth2Client.setCredentials({ access_token: tokens.access_token, refresh_token: tokens.refresh_token });
    const google = (await import('googleapis')).google;
    const oauth2 = google.oauth2({ version: 'v2', auth: oAuth2Client });
    const userInfo = await oauth2.userinfo.get();
    const email = userInfo.data.email || 'unknown';

    await connectDriveAccount(userId, email, tokens);

    res.json({ success: true, email });
  } catch (err) {
    console.error('Google callback error:', err);
    res.status(500).json({ error: 'Failed to complete Google OAuth' });
  }
});

router.get('/verify', async (req: Request, res: Response) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader?.startsWith('Bearer ')) {
      return res.status(401).json({ error: 'No token provided' });
    }

    const token = authHeader.split(' ')[1];
    const payload = verifyToken(token);
    if (!payload) {
      return res.status(401).json({ error: 'Invalid token' });
    }

    const user = await db('users').where({ id: payload.userId }).first();
    if (!user) {
      return res.status(401).json({ error: 'User not found' });
    }

    res.json({ user: { id: user.id, email: user.email, name: user.name } });
  } catch (err) {
    res.status(401).json({ error: 'Token verification failed' });
  }
});

export default router;
