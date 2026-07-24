import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import knex from 'knex';
import { initKnex } from './migrations/runner';
import authRoutes from './routes/auth';
import accountsRoutes from './routes/accounts';
import filesRoutes from './routes/files';
import uploadRoutes from './routes/upload';
import dashboardRoutes from './routes/dashboard';
import path from 'path';
import fs from 'fs';

dotenv.config();

const getDbPath = (): string => {
  const appData = process.env.APPDATA || process.env.HOME || process.env.USERPROFILE || '';
  const dbDir = path.join(appData, 'Storager');
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  return process.env.DB_PATH || path.join(dbDir, 'storager.db');
};

const PORT_FILE = path.join(
  process.env.APPDATA || process.env.HOME || process.env.USERPROFILE || '',
  'Storager',
  '.port'
);

export const getDb = () => {
  return knex({
    client: 'better-sqlite3',
    connection: { filename: getDbPath() },
    useNullAsDefault: true
  });
};

let db: ReturnType<typeof getDb>;

export { db };

export function createApp(): Express {
  const app = express();

  app.use(cors({ origin: true, credentials: true }));
  app.use(express.json({ limit: '10mb' }));

  app.use('/api/auth', authRoutes);
  app.use('/api/accounts', accountsRoutes);
  app.use('/api/files', filesRoutes);
  app.use('/api/upload', uploadRoutes);
  app.use('/api/dashboard', dashboardRoutes);

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Server error:', err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}

async function startServer(): Promise<number> {
  const portFileExists = fs.existsSync(PORT_FILE);
  let port: number;

  if (portFileExists) {
    const savedPort = parseInt(fs.readFileSync(PORT_FILE, 'utf-8').trim(), 10);
    if (!isNaN(savedPort)) {
      port = savedPort;
    } else {
      port = 0;
    }
  } else {
    port = 0;
  }

  const app = createApp();
  db = getDb();
  initKnex(db);

  return new Promise((resolve, reject) => {
    const server = app.listen(port, () => {
      const actualPort = (server.address() as { port: number }).port;
      fs.writeFileSync(PORT_FILE, actualPort.toString());
      console.log(`Server running on port ${actualPort}`);
      resolve(actualPort);
    });

    server.on('error', (err: NodeJS.ErrnoException) => {
      if (err.code === 'EADDRINUSE' && port !== 0) {
        fs.unlinkSync(PORT_FILE);
        server.close();
        const newServer = app.listen(0, () => {
          const actualPort = (newServer.address() as { port: number }).port;
          fs.writeFileSync(PORT_FILE, actualPort.toString());
          console.log(`Server running on port ${actualPort}`);
          resolve(actualPort);
        });
      } else {
        reject(err);
      }
    });
  });
}

export default startServer;
