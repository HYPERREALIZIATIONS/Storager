import jwt from 'jsonwebtoken';
import bcrypt from 'bcrypt';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

export function generateAccessToken(userId: string): string {
  const secret = process.env.JWT_ACCESS_SECRET;
  if (!secret) throw new Error('JWT_ACCESS_SECRET not configured');
  return jwt.sign({ userId }, secret, { expiresIn: '15m' });
}

export function generateRefreshToken(): string {
  return jwt.sign({}, process.env.JWT_ACCESS_SECRET!, { expiresIn: '30d' });
}

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 10);
}

export async function comparePassword(password: string, hash: string): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function createUserSession(userId: string) {
  const refreshToken = generateRefreshToken();
  const refreshTokenHash = require('crypto').createHash('sha256').update(refreshToken).digest('hex');
  const ttlDays = parseInt(process.env.REFRESH_TOKEN_TTL_DAYS || '30');
  const expiresAt = new Date(Date.now() + ttlDays * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: { userId, refreshTokenHash, expiresAt }
  });

  return { accessToken: generateAccessToken(userId), refreshToken };
}

export async function validateRefreshToken(userId: string, refreshTokenHash: string) {
  const session = await prisma.session.findFirst({
    where: { userId, refreshTokenHash, revoked: false, expiresAt: { gt: new Date() } }
  });
  return !!session;
}

export async function revokeSession(refreshTokenHash: string) {
  await prisma.session.updateMany({
    where: { refreshTokenHash },
    data: { revoked: true }
  });
}
