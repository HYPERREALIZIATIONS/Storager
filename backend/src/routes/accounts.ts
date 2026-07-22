import express from 'express';
import { PrismaClient } from '@prisma/client';
import { authMiddleware } from '../middleware/auth';
import { getOAuthClientSync, getDriveClient, getOrCreateRoot9driveFolder, getQuotaForAccount, syncDriveToDb } from '../services/googleDrive';
import { encrypt } from '../utils/encryption';
import crypto from 'crypto';

const router = express.Router();
const prisma = new PrismaClient();

router.get('/', authMiddleware, async (req, res) => {
  try {
    const accounts = await prisma.connectedAccount.findMany({
      where: { userId: (req as any).userId },
      select: { id: true, email: true, displayName: true, provider: true }
    });
    res.json({ accounts, defaultAccountId: accounts[0]?.id || null });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to list accounts' });
  }
});

router.get('/connect-url', authMiddleware, async (req, res) => {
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
      scope: [
        'https://www.googleapis.com/auth/drive',
        'https://www.googleapis.com/auth/userinfo.email',
        'https://www.googleapis.com/auth/userinfo.profile'
      ],
      state
    });

    res.json({ authUrl, state });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to generate auth URL' });
  }
});

router.post('/google/exchange', authMiddleware, async (req, res) => {
  try {
    const { code } = req.body;
    if (!code) return res.status(400).json({ error: 'Authorization code required' });

    const cid = process.env.GOOGLE_CLIENT_ID;
    const csec = process.env.GOOGLE_CLIENT_SECRET;
    const ruri = process.env.GOOGLE_REDIRECT_URI || 'http://localhost:4000/auth/google/callback';
    const { google } = require('googleapis');
    const oauth2Client = new google.auth.OAuth2(cid, csec, ruri);
    const { tokens } = await oauth2Client.getToken(code);
    const accessToken = tokens.access_token!;
    const refreshToken = tokens.refresh_token;
    const tokenExpiryDate = tokens.expiry_date;

    oauth2Client.setCredentials(tokens);
    const people = new google.people.PeopleService({ auth: oauth2Client });
    const profile = await people.people.get({
      resourceName: 'people/me',
      personFields: 'names,emailAddresses,photos'
    });

    const name = profile.data.names?.[0]?.displayName || 'Google User';
    const email = profile.data.emailAddresses?.[0]?.value || 'unknown@gmail.com';
    const picture = profile.data.photos?.[0]?.url;

    const userId = (req as any).userId;
    const userIdEnc = process.env.TOKEN_ENCRYPTION_KEY!;

    const account = await prisma.connectedAccount.create({
      data: {
        userId,
        provider: 'google',
        providerAccountId: email,
        email,
        displayName: name,
        encAccessToken: encrypt(accessToken, userIdEnc),
        encRefreshToken: refreshToken ? encrypt(refreshToken, userIdEnc) : null,
        tokenExpiresAt: tokenExpiryDate ? new Date(tokenExpiryDate) : null
      }
    });

    await prisma.user.update({
      where: { id: userId },
      data: { name, avatar: picture || undefined, googleId: email }
    });

    res.status(201).json({ account: { ...account, encAccessToken: undefined, encRefreshToken: undefined } });
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to exchange token' });
  }
});

router.delete('/:id', authMiddleware, async (req, res) => {
  try {
    const account = await prisma.connectedAccount.findFirst({ where: { id: req.params.id, userId: (req as any).userId } });
    if (!account) return res.status(404).json({ error: 'Account not found' });
    await prisma.connectedAccount.delete({ where: { id: req.params.id } });
    res.status(204).send();
  } catch (e: any) {
    res.status(500).json({ error: e.message || 'Failed to delete account' });
  }
});

export default router;
