import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const appData = process.env.APPDATA || process.env.HOME || process.env.USERPROFILE || '';
const dbDir = path.join(appData, 'Storager');

export default {
  client: 'better-sqlite3',
  connection: { filename: process.env.DB_PATH || path.join(dbDir, 'storager.db') },
  useNullAsDefault: true,
  migrations: {
    directory: path.join(__dirname, 'src', 'main', 'migrations')
  }
};
