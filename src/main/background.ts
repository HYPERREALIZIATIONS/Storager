import { google } from 'googleapis';
import { getValidAccessToken } from './auth';
import { getDb } from './server';

export interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size: string;
  parents: string[];
  modifiedTime: string;
  trashed: boolean;
  accountId: number;
}

export interface DriveAccount {
  id: number;
  userId: number;
  email: string;
}

const PREFIX = 'Storager/';

function getDriveClient(accessToken: string) {
  return google.drive({ version: 'v3', auth: accessToken });
}

export async function listFiles(
  account: DriveAccount,
  folderId: string | null = null,
  pageToken?: string
): Promise<{ files: DriveFile[]; nextPageToken?: string }> {
  const accessToken = await getValidAccessToken(account.userId);
  if (!accessToken) throw new Error('No valid access token');

  const drive = getDriveClient(accessToken);
  const query: string[] = [`trashed = false`];

  if (folderId) {
    query.push(`'${folderId}' in parents`);
  } else {
    query.push(`'root' in parents`);
  }

  const response = await drive.files.list({
    q: query.join(' and '),
    fields: 'nextPageToken, files(id, name, mimeType, size, parents, modifiedTime, trashed)',
    pageSize: 100,
    pageToken
  });

  const files: DriveFile[] = (response.data.files || []).map((f) => ({
    id: f.id!,
    name: f.name!,
    mimeType: f.mimeType!,
    size: f.size || '0',
    parents: f.parents || [],
    modifiedTime: f.modifiedTime || '',
    trashed: f.trashed || false,
    accountId: account.id
  }));

  return { files, nextPageToken: response.data.nextPageToken || undefined };
}

export async function createFolder(
  account: DriveAccount,
  name: string,
  parentId: string | null = null
): Promise<DriveFile> {
  const accessToken = await getValidAccessToken(account.userId);
  if (!accessToken) throw new Error('No valid access token');

  const drive = getDriveClient(accessToken);
  const fileMetadata: any = {
    name: `${PREFIX}${name}`,
    mimeType: 'application/vnd.google-apps.folder',
    parents: parentId ? [parentId] : ['root']
  };

  const response = await drive.files.create({
    requestBody: fileMetadata,
    fields: 'id, name, mimeType, size, parents, modifiedTime, trashed'
  });

  return {
    id: response.data.id!,
    name: response.data.name!,
    mimeType: response.data.mimeType!,
    size: response.data.size || '0',
    parents: response.data.parents || [],
    modifiedTime: response.data.modifiedTime || '',
    trashed: response.data.trashed || false,
    accountId: account.id
  };
}

export async function uploadStream(
  account: DriveAccount,
  stream: NodeJS.ReadableStream,
  filename: string,
  mimeType: string,
  parentId: string | null = null
): Promise<DriveFile> {
  const accessToken = await getValidAccessToken(account.userId);
  if (!accessToken) throw new Error('No valid access token');

  const drive = getDriveClient(accessToken);

  const fileMetadata: any = {
    name: filename,
    mimeType,
    parents: parentId ? [parentId] : ['root']
  };

  const response = await drive.files.create({
    requestBody: fileMetadata,
    media: {
      body: stream as any,
      mimeType
    },
    fields: 'id, name, mimeType, size, parents, modifiedTime, trashed'
  });

  return {
    id: response.data.id!,
    name: response.data.name!,
    mimeType: response.data.mimeType!,
    size: response.data.size || '0',
    parents: response.data.parents || [],
    modifiedTime: response.data.modifiedTime || '',
    trashed: response.data.trashed || false,
    accountId: account.id
  };
}

export async function downloadStream(
  account: DriveAccount,
  fileId: string
): Promise<NodeJS.ReadableStream> {
  const accessToken = await getValidAccessToken(account.userId);
  if (!accessToken) throw new Error('No valid access token');

  const drive = getDriveClient(accessToken);
  const response = await drive.files.get(
    { fileId, alt: 'media' },
    { responseType: 'stream' }
  );

  return response.data as unknown as NodeJS.ReadableStream;
}

export async function getFileMetadata(account: DriveAccount, fileId: string): Promise<DriveFile> {
  const accessToken = await getValidAccessToken(account.userId);
  if (!accessToken) throw new Error('No valid access token');

  const drive = getDriveClient(accessToken);
  const response = await drive.files.get({
    fileId,
    fields: 'id, name, mimeType, size, parents, modifiedTime, trashed'
  });

  return {
    id: response.data.id!,
    name: response.data.name!,
    mimeType: response.data.mimeType!,
    size: response.data.size || '0',
    parents: response.data.parents || [],
    modifiedTime: response.data.modifiedTime || '',
    trashed: response.data.trashed || false,
    accountId: account.id
  };
}

export async function trashFile(account: DriveAccount, fileId: string): Promise<void> {
  const accessToken = await getValidAccessToken(account.userId);
  if (!accessToken) throw new Error('No valid access token');

  const drive = getDriveClient(accessToken);
  await drive.files.update({
    fileId,
    requestBody: { trashed: true },
    fields: 'id'
  });
}

export async function listRecursiveWithPrefix(
  account: DriveAccount
): Promise<DriveFile[]> {
  const allFiles: DriveFile[] = [];
  let pageToken: string | undefined;

  do {
    const result = await listFiles(account, null, pageToken);
    const storagerFiles = result.files.filter((f) => f.name.startsWith(PREFIX));
    allFiles.push(...storagerFiles);
    pageToken = result.nextPageToken;
  } while (pageToken);

  return allFiles;
}

export async function getDriveAccounts(userId: number): Promise<DriveAccount[]> {
  const accounts = await getDb()('drive_accounts').where({ user_id: userId, active: true });
  return accounts.map((a: any) => ({
    id: a.id,
    userId: a.user_id,
    email: a.email
  }));
}
