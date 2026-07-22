import express from 'express';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { hashPassword, comparePassword, createUserSession, generateAccessToken } from '../services/auth';
import { encrypt } from '../utils/encryption';
import crypto from 'crypto';

const router = express.Router();
const prisma = new PrismaClient();
const googleStates = new Map<string, { resolve: (value: any) => void; reject: (reason?: any) => void }>();

router.post('/register', async (req, res) => {
  try {
    const { email, password, name } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });
    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const passwordHash = await hashPassword(password);
    const user = await prisma.user.create({ data: { email, passwordHash, name: name || email.split('@')[0] } });
    const tokens = await createUserSession(user.id);
    res.status(201).json({ user: { id: user.id, email: user.email, name: user.name }, ...tokens });
  } catch (e) {
    res.status(500).json({ error: 'Registration failed' });
  }
});

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await prisma.user.findUnique({ where: { email } });
    if (!user?.passwordHash) return res.status(401).json({ error: 'Invalid credentials' });
    const valid = await comparePassword(password, user.passwordHash);
    if (!valid) return res.status(401).json({ error: 'Invalid credentials' });
    const tokens = await createUserSession(user.id);
    res.json({ user: { id: user.id, email: user.email, name: user.name }, ...tokens });
  } catch (e) {
    res.status(500).json({ error: 'Login failed' });
  }
});

router.post('/refresh', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    const decoded = jwt.verify(refreshToken, process.env.JWT_ACCESS_SECRET!) as any;
    const refreshTokenHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
    const session = await prisma.session.findFirst({ where: { userId: decoded.userId, refreshTokenHash, revoked: false, expiresAt: { gt: new Date() } } });
    if (!session) return res.status(401).json({ error: 'Invalid refresh token' });
    res.json({ accessToken: generateAccessToken(decoded.userId) });
  } catch {
    res.status(401).json({ error: 'Invalid refresh token' });
  }
});

router.post('/logout', async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (refreshToken) {
      const hash = crypto.createHash('sha256').update(refreshToken).digest('hex');
      await prisma.session.updateMany({ where: { refreshTokenHash }, data: { revoked: true } });
    }
    res.status(204).send();
  } catch {
    res.status(500).json({ error: 'Logout failed' });
  }
});

router.get('/me', async (req, res) => {
  try {
    const authHeader = (req.headers.authorization || '').split(' ')[1];
    if (!authHeader) return res.status(401).json({ error: 'Missing token' });
    const decoded = jwt.verify(authHeader, process.env.JWT_ACCESS_SECRET!) as { userId: string };
    const user = await prisma.user.findUnique({ where: { id: decoded.userId }, select: { id: true, email: true, name: true, avatar: true } });
    if (!user) return res.status(404).json({ error: 'User not found' });
    res.json({ user });
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
});

router.get('/google/connect-url', async (req, res) => {
  try {
    const state = crypto.randomBytes(16).toString('hex');
    const cid = process.env.GOOGLE_CLIENT_ID;
    const csec = process.env.GOOGLE_CLIENT_SECRET;
    const ruri = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:4000/auth/google/callback';
    if (!cid || !csec) return res.status(500).json({ error: 'Google OAuth not configured' });

    const { google } = require('googleapis');
    const oauth2Client = new google.auth.OAuth2(cid, csec, ruri);
    const authUrl = oauth2Client.generateAuthUrl({
      access_type: 'offline',
      prompt: 'consent',
      scope: ['https://www.googleapis.com/auth/drive', 'https://www.googleapis.com/auth/userinfo.email', 'https://www.googleapis.com/auth/userinfo.profile'],
      state
    });
    res.json({ authUrl, state });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to generate auth URL' });
  }
});

router.get('/google/callback', async (req, res) => {
  try {
    const { code, state } = req.query;
    if (!code || typeof code !== 'string') return res.status(400).send('Missing code');

    const cid = process.env.GOOGLE_CLIENT_ID;
    const csec = process.env.GOOGLE_CLIENT_SECRET;
    const ruri = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:4000/auth/google/callback';
    const { google } = require('googleapis');
    const oauth2Client = new google.auth.OAuth2(cid, csec, ruri);
    const { tokens } = await oauth2Client.getToken(code);

    oauth2Client.setCredentials(tokens);
    const people = new (require('googleapis').people.PeopleService)({ auth: oauth2Client });
    const profile = await people.people.get({ resourceName: 'people/me', personFields: 'names,emailAddresses,photos' });
    const email = profile.data.emailAddresses?.[0]?.value || 'unknown@gmail.com';

    const existing = await prisma.user.findFirst({ where: { OR: [{ googleId: email }, { email }] } });
    let user = existing;
    if (!user) {
      const name = profile.data.names?.[0]?.displayName || 'Google User';
      const avatar = profile.data.photos?.[0]?.url;
      user = await prisma.user.create({ data: { email, name, googleId: email, avatar } });
    }

    const tokens2 = await createUserSession(user.id);

    const html = `
      <html><body>
        <h2>Authentication Successful</h2>
        <p>You can close this window and return to Grid.</p>
        <script>
          window.opener && window.opener.postMessage({ type: 'grid-auth-success', user: ${JSON.stringify({ id: user.id, email: user.email, name: user.name })}, token: '${tokens2.accessToken}', refreshToken: '${tokens2.refreshToken}' }, '*');
          setTimeout(() => window.close(), 1000);
        </script>
      </body></html>
    `;
    res.send(html);
  } catch (e: any) {
    res.status(500).send('Authentication failed: ' + e.message);
  }
});

export default router;
