import { google, drive_v3 } from 'googleapis';
import { OAuth2Client } from 'google-auth-library';
import { PrismaClient } from '@prisma/client';
import { encrypt, decrypt } from '../utils/encryption';

const prisma = new PrismaClient();

let cachedOAuthConfig: { clientId: string; clientSecret: string; redirectUri: string } | null = null;

export async function getOAuthConfig() {
  if (cachedOAuthConfig) return cachedOAuthConfig;

  const cid = await prisma.providerConfig.findUnique({ where: { key: 'GOOGLE_CLIENT_ID' } });
  const csec = await prisma.providerConfig.findUnique({ where: { key: 'GOOGLE_CLIENT_SECRET' } });
  const ruri = await prisma.providerConfig.findUnique({ where: { key: 'GOOGLE_REDIRECT_URI' } });

  if (!cid || !csec) {
    throw new Error('Google OAuth not configured');
  }

  cachedOAuthConfig = {
    clientId: decrypt(cid.encValue, process.env.TOKEN_ENCRYPTION_KEY!),
    clientSecret: decrypt(csec.encValue, process.env.TOKEN_ENCRYPTION_KEY!),
    redirectUri: ruri ? decrypt(ruri.encValue, process.env.TOKEN_ENCRYPTION_KEY!) : 'http://localhost:4000/connected-accounts/google/callback'
  };

  return cachedOAuthConfig;
}

export function createOAuthClient() {
  const cfg = getOAuthConfigSync();
  return new google.auth.OAuth2(cfg.clientId, cfg.clientSecret, cfg.redirectUri);
}

let cachedCfg: any;
function getOAuthConfigSync() {
  if (!cachedCfg) {
    const cid = process.env.GOOGLE_CLIENT_ID;
    const csec = process.env.GOOGLE_CLIENT_SECRET;
    const ruri = process.env.GOOGLE_REDIRECT_URI;
    if (!cid || !csec) throw new Error('Google OAuth not configured');
    cachedCfg = { clientId: cid, clientSecret: csec, redirectUri: ruri };
  }
  return cachedCfg;
}

export function getOAuthClientSync() {
  const cfg = getOAuthConfigSync();
  return new google.auth.OAuth2(cfg.clientId, cfg.clientSecret, cfg.redirectUri);
}

export async function getDriveClient(account: { encAccessToken: string; encRefreshToken?: string; tokenExpiresAt?: Date }) {
  const oauth2Client = createOAuthClient();

  let accessToken = decrypt(account.encAccessToken, process.env.TOKEN_ENCRYPTION_KEY!);

  if (account.tokenExpiresAt && new Date(account.tokenExpiresAt) <= new Date() && account.encRefreshToken) {
    const refreshToken = decrypt(account.encRefreshToken, process.env.TOKEN_ENCRYPTION_KEY!);
    const { credentials } = await oauth2Client.refreshAccessToken({ refresh_token: refreshToken });
    accessToken = credentials.access_token!;
    if (credentials.refresh_token) {
      await prisma.connectedAccount.update({
        where: { id: account.encAccessToken },
        data: {
          encAccessToken: encrypt(accessToken, process.env.TOKEN_ENCRYPTION_KEY!),
          encRefreshToken: credentials.refresh_token ? encrypt(credentials.refresh_token, process.env.TOKEN_ENCRYPTION_KEY!) : account.encRefreshToken,
          tokenExpiresAt: credentials.expiry_date ? new Date(credentials.expiry_date) : account.tokenExpiresAt
        }
      });
    }
  }

  oauth2Client.setCredentials({ access_token: accessToken });
  return google.drive({ version: 'v3', auth: oauth2Client });
}

export async function ensure9driveFolder(drive: drive_v3.Drive, accountId: string): Promise<string> {
  const res = await drive.files.list({
    q: "name='9drive' and mimeType='application/vnd.google-apps.folder' and trashed=false",
    fields: 'files(id, name)'
  });
  const files = res.data.files || [];
  if (files.length > 0) return files[0].id!;

  const folder = await drive.files.create({
    requestBody: { name: '9drive', mimeType: 'application/vnd.google-apps.folder' },
    fields: 'id'
  });
  return folder.data.id!;
}

export async function getOrCreateRoot9driveFolder(userId: string, accountId: string) {
  const account = await prisma.connectedAccount.findUnique({ where: { id: accountId } });
  if (!account) throw new Error('Account not found');
  const drive = await getDriveClient(account);
  return ensure9driveFolder(drive, accountId);
}

export async function uploadFileToDrive({
  userId,
  accountId,
  folderId,
  fileBuffer,
  fileName,
  mimeType,
  sizeBytes
}: {
  userId: string;
  accountId: string;
  folderId: string;
  fileBuffer: Buffer;
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}) {
  const account = await prisma.connectedAccount.findUnique({ where: { id: accountId } });
  if (!account) throw new Error('Account not found');
  const drive = await getDriveClient(account);

  const driveFile = await drive.files.create({
    requestBody: {
      name: fileName,
      parents: [folderId]
    },
    media: {
      mimeType,
      body: Buffer.from(fileBuffer)
    },
    fields: 'id, name, mimeType, size, webViewLink, webContentLink'
  });

  const driveFileData = driveFile.data;
  
  await prisma.file.create({
    data: {
      userId,
      connectedAccountId: accountId,
      driveFileId: driveFileData.id!,
      name: fileName,
      mimeType: mimeType!,
      sizeBytes,
      parentFolderId: folderId,
      trashed: false,
      shared: false
    }
  });

  return driveFileData;
}

export async function listDriveFiles({ userId, accountId, folderId, q }: { userId: string; accountId: string; folderId?: string; q?: string }) {
  const account = await prisma.connectedAccount.findUnique({ where: { id: accountId } });
  if (!account) throw new Error('Account not found');
  const drive = await getDriveClient(account);

  let driveQuery = `'${folderId || await ensure9driveFolder(drive, accountId)}' in parents and trashed=false`;
  if (q) driveQuery += ` and name contains '${q.replace(/'/g, "\\'")}'`;

  const res = await drive.files.list({
    q: driveQuery,
    fields: 'nextPageToken, files(id, name, mimeType, size, webViewLink, webContentLink, createdTime, modifiedTime)',
    pageSize: 1000
  });

  const dbFiles = await prisma.file.findMany({
    where: { userId, connectedAccountId: accountId, trashed: false, ...(folderId ? { parentFolderId: folderId } : {}) }
  });

  const dbMap = new Map(dbFiles.map(f => [f.driveFileId, f]));

  return res.data.files?.map(f => ({
    driveFileId: f.id!,
    name: f.name!,
    mimeType: f.mimeType!,
    sizeBytes: f.size ? parseInt(f.size) : 0,
    webViewLink: f.webViewLink,
    webContentLink: f.webContentLink,
    createdAt: f.createdTime,
    updatedAt: f.modifiedTime,
    synced: !!dbMap.get(f.id!)
  })) || [];
}

export async function syncDriveToDb(userId: string, accountId: string) {
  const account = await prisma.connectedAccount.findUnique({ where: { id: accountId } });
  if (!account) throw new Error('Account not found');
  const drive = await getDriveClient(account);
  const folderId = await ensure9driveFolder(drive, accountId);

  let pageToken: string | undefined;
  let synced = 0;

  do {
    const res = await drive.files.list({
      q: `'${folderId}' in parents and trashed=false`,
      fields: 'nextPageToken, files(id, name, mimeType, size, webViewLink, webContentLink, createdTime, modifiedTime)',
      pageSize: 1000,
      pageToken
    });

    const files = res.data.files || [];

    for (const f of files) {
      await prisma.file.upsert({
        where: { driveFileId_connectedAccountId: { driveFileId: f.id!, connectedAccountId: accountId } },
        update: {
          name: f.name!,
          mimeType: f.mimeType!,
          sizeBytes: f.size ? parseInt(f.size) : 0,
          updatedAt: new Date(f.modifiedTime || Date.now())
        },
        create: {
          userId,
          connectedAccountId: accountId,
          driveFileId: f.id!,
          name: f.name!,
          mimeType: f.mimeType!,
          sizeBytes: f.size ? parseInt(f.size) : 0,
          parentFolderId: folderId,
          trashed: false,
          shared: false
        }
      });
      synced++;
    }

    pageToken = res.data.nextPageToken || undefined;
  } while (pageToken);

  return { synced };
}

export async function getQuotaForAccount(accountId: string) {
  const account = await prisma.connectedAccount.findUnique({ where: { id: accountId } });
  if (!account) throw new Error('Account not found');
  const drive = await getDriveClient(account);

  const res = await drive.about.get({ fields: 'storageQuota' });
  const quota = res.data.storageQuota;

  await prisma.connectedAccount.update({
    where: { id: accountId },
    data: {
      quotaBytes: parseInt(quota?.limit || '0'),
      quotaUsedBytes: parseInt(quota?.usage || '0')
    }
  });

  return {
    total: parseInt(quota?.limit || '0'),
    used: parseInt(quota?.usage || '0'),
    free: parseInt(quota?.limit || '0') - parseInt(quota?.usage || '0')
  };
}
