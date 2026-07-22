import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import authRoutes from './routes/auth';
import filesRoutes from './routes/files';
import foldersRoutes from './routes/folders';
import accountsRoutes from './routes/accounts';
import uploadRoutes from './routes/upload';
import storageRoutes from './routes/storage';

dotenv.config();

const app = express();
const PORT = parseInt(process.env.APP_PORT || '4000');

app.use(cors({ origin: process.env.FRONTEND_URL || '*' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/auth', authRoutes);
app.use('/files', filesRoutes);
app.use('/folders', foldersRoutes);
app.use('/connected-accounts', accountsRoutes);
app.use('/uploads', uploadRoutes);
app.use('/storage', storageRoutes);

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err);
  res.status(500).json({ error: err.message || 'Internal server error' });
});

const server = app.listen(PORT, () => {
  console.log(`Grid backend running on http://localhost:${PORT}`);
});

export { server };
