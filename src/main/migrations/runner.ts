import { Knex } from 'knex';
import { listFiles as runListFiles, type DriveFile, type DriveAccount } from '../background';
import { db } from '../server';
import fs from 'fs';
import path from 'path';

const MIGRATIONS_DIR = path.join(__dirname, 'migrations');

export async function initKnex(database: Knex): Promise<void> {
  const hasMigrationsTable = await database.schema.hasTable('knex_migrations');
  if (!hasMigrationsTable) {
    await database.schema.createTable('knex_migrations', (table) => {
      table.string('name').primary();
      table.integer('batch').notNullable();
      table.timestamp('migration_time').defaultTo(database.fn.now());
    });
  }

  const files = fs.readdirSync(MIGRATIONS_DIR).sort();
  const existing = await database('knex_migrations').select('name');

  for (const file of files) {
    if (file.endsWith('.ts') && !existing.some((m) => m.name === file)) {
      const migration = await import(`./migrations/${file}`);
      await database.transaction(async (trx) => {
        await trx('knex_migrations').insert({ name: file, batch: 1 });
        if (migration.up) {
          await migration.up(trx);
        }
      });
      console.log(`Migration applied: ${file}`);
    }
  }
}

export async function listFiles(accountId: number, folderId?: string, pageToken?: string): Promise<{ files: (DriveFile & { dbId: number })[]; nextPageToken?: string }> {
  const account = await getAccount(accountId);
  if (!account) throw new Error('Account not found');
  const result = await runListFiles(account, folderId, pageToken);

  const dbIds = await db('files')
    .where({ account_id: accountId })
    .select('drive_file_id', 'id as db_id');
  const idMap = new Map(dbIds.map((r: any) => [r.drive_file_id, r.db_id]));

  const enriched = result.files.map((f) => ({
    ...f,
    dbId: idMap.get(f.id) || 0
  }));

  return { files: enriched, nextPageToken: result.nextPageToken };
}

export async function createVirtualFolder(userId: number, name: string, color?: string): Promise<number> {
  const [id] = await db('virtual_folders').insert({
    user_id: userId,
    name,
    color: color || '#4F46E5'
  });
  return id as number;
}

export async function getVirtualFolders(userId: number) {
  return db('virtual_folders').where({ user_id: userId });
}

export async function deleteVirtualFolder(id: number, userId: number): Promise<void> {
  await db('virtual_folders').where({ id, user_id: userId }).delete();
}

export async function getDriveAccounts(userId: number) {
  return db('drive_accounts').where({ user_id: userId, active: true });
}

export async function getAccount(accountId: number): Promise<DriveAccount | undefined> {
  const account = await db('drive_accounts').where({ id: accountId }).first();
  if (!account) return undefined;
  return {
    id: account.id,
    userId: account.user_id,
    email: account.email
  };
}

export async function connectDriveAccount(userId: number, email: string, tokens: any): Promise<number> {
  const [id] = await db('drive_accounts').insert({
    user_id: userId,
    email,
    drive_user_id: tokens.id_token || '',
    refresh_token_encrypted: tokens.refresh_token || '',
    access_token: tokens.access_token,
    token_expires_at: tokens.expiry_date ? new Date(tokens.expiry_date).toISOString() : null,
    redirect_uri: '',
    active: true
  });
  return id as number;
}

export async function removeDriveAccount(accountId: number, userId: number): Promise<void> {
  await db('drive_accounts').where({ id: accountId, user_id: userId }).update({ active: false });
}

export async function logSync(userId: number, accountId: number, status: string, operation: string, fileName?: string, errorMessage?: string) {
  await db('sync_logs').insert({
    user_id: userId,
    account_id: accountId,
    status,
    operation,
    file_name: fileName,
    error_message: errorMessage
  });
}

export async function getSyncStatus(userId: number) {
  const logs = await db('sync_logs')
    .where({ user_id: userId })
    .orderBy('created_at', 'desc')
    .limit(50);
  const running = logs.filter((l) => l.status === 'running').length;
  const completed = logs.filter((l) => l.status === 'completed').length;
  const failed = logs.filter((l) => l.status === 'failed').length;
  return { logs, running, completed, failed };
}

export async function getStats(userId: number) {
  const fileCount = await db('files').where({ user_id: userId }).count('id as count').first();
  const folderCount = await db('virtual_folders').where({ user_id: userId }).count('id as count').first();
  const accountCount = await db('drive_accounts').where({ user_id: userId, active: true }).count('id as count').first();
  return {
    fileCount: Number(fileCount?.count || 0),
    folderCount: Number(folderCount?.count || 0),
    accountCount: Number(accountCount?.count || 0)
  };
}

export async function findDuplicates(userId: number) {
  const files = await db('files')
    .where({ user_id: userId, trashed: false })
    .select('id', 'name', 'size', 'account_id', 'drive_file_id');

  const grouped = new Map<string, typeof files>();
  for (const file of files) {
    const key = `${file.name}-${file.size}`;
    if (!grouped.has(key)) grouped.set(key, []);
    grouped.get(key)!.push(file);
  }

  return Array.from(grouped.entries())
    .filter(([_key, group]) => group.length > 1)
    .map(([_key, group]) => group);
}

export async function getOptimizerSuggestions(userId: number) {
  const accounts = await db('drive_accounts').where({ user_id: userId, active: true });
  const files = await db('files').where({ user_id: userId, trashed: false });

  const suggestions = accounts.map((acc: any) => ({
    accountId: acc.id,
    email: acc.email,
    fileCount: files.filter((f: any) => f.account_id === acc.id).length,
    suggestion: 'Consider moving older files to this account'
  }));

  return suggestions;
}
