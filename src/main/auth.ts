import jwt from 'jsonwebtoken';
import { google } from 'googleapis';
import { OAuth2Client } from 'googleapis-common';
import { encrypt, decrypt } from './encryption';
import { db } from './server';

const JWT_SECRET = process.env.JWT_SECRET || 'change-me-in-production';
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || '';
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || '';

export interface TokenPayload {
  userId: number;
  email: string;
}

export interface GoogleTokens {
  access_token: string;
  refresh_token: string;
  expiry_date: number;
  scope: string;
  token_type: string;
}

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: '7d' });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, JWT_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

export function createGoogleOAuthClient(redirectUri: string): OAuth2Client {
  return new google.auth.OAuth2(GOOGLE_CLIENT_ID, GOOGLE_CLIENT_SECRET, redirectUri);
}

export async function exchangeCodeForTokens(code: string, redirectUri: string): Promise<GoogleTokens> {
  const client = createGoogleOAuthClient(redirectUri);
  const { tokens } = await client.getToken(code);
  return tokens as GoogleTokens;
}

export async function saveRefreshToken(userId: number, refreshToken: string): Promise<void> {
  const encrypted = encrypt(refreshToken);
  await db('drive_accounts').where({ user_id: userId }).update({
    refresh_token_encrypted: encrypted,
    updated_at: new Date().toISOString()
  });
}

export async function getRefreshToken(userId: number): Promise<string | null> {
  const account = await db('drive_accounts').where({ user_id: userId }).first();
  if (!account || !account.refresh_token_encrypted) {
    return null;
  }
  try {
    return decrypt(account.refresh_token_encrypted);
  } catch {
    return null;
  }
}

export async function getValidAccessToken(userId: number): Promise<string | null> {
  const account = await db('drive_accounts').where({ user_id: userId }).first();
  if (!account) return null;

  if (account.access_token && account.token_expires_at && new Date(account.token_expires_at) > new Date()) {
    return account.access_token;
  }

  const refreshToken = await getRefreshToken(userId);
  if (!refreshToken) return null;

  const client = createGoogleOAuthClient(account.redirect_uri || '');
  client.setCredentials({ refresh_token: refreshToken });

  try {
    const { credentials } = await client.refreshAccessToken();
    const accessToken = credentials.access_token || null;
    const expiresAt = credentials.expiry_date
      ? new Date(credentials.expiry_date).toISOString()
      : new Date(Date.now() + 3600000).toISOString();

    if (accessToken) {
      await db('drive_accounts').where({ user_id: userId }).update({
        access_token: accessToken,
        token_expires_at: expiresAt
      });
      return accessToken;
    }
  } catch (err) {
    console.error('Failed to refresh access token:', err);
  }

  return null;
}
