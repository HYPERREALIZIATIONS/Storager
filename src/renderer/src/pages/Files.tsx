import { useEffect, useState } from 'react';
import {
  Box, List, ListItem, ListItemText, ListItemIcon, IconButton,
  Typography, Paper, CircularProgress, Chip, Select, MenuItem, FormControl, InputLabel
} from '@mui/material';
import { Folder, InsertDriveFile, Delete } from '@mui/icons-material';
import SearchBar from '../components/SearchBar';
import { api } from '../api';

interface DriveFile {
  id: number | string;
  name: string;
  mimeType: string;
  size: string;
  modifiedTime: string;
}

export default function Files() {
  const [files, setFiles] = useState<DriveFile[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [accountId, setAccountId] = useState<number | ''>('');
  const [accounts, setAccounts] = useState<any[]>([]);

  useEffect(() => {
    loadAccounts();
  }, []);

  useEffect(() => {
    if (accountId !== '') loadFiles();
  }, [accountId]);

  const loadAccounts = async () => {
    try {
      const result = await api.accounts.list();
      setAccounts((result as any).accounts || []);
      if ((result as any).accounts?.length > 0) {
        setAccountId((result as any).accounts[0].id);
      }
    } catch (err) {
      console.error('Failed to load accounts:', err);
    }
  };

  const loadFiles = async () => {
    if (accountId === '') return;
    setLoading(true);
    try {
      const result = await api.files.list(accountId);
      setFiles((result as any).files || []);
    } catch (err) {
      console.error('Failed to load files:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleDelete = async (dbId: number) => {
    try {
      await api.files.remove(dbId);
      setFiles(files.filter((f) => (f as any).dbId !== dbId));
    } catch (err) {
      console.error('Failed to delete file:', err);
    }
  };

  const filteredFiles = files.filter((f) =>
    f.name.toLowerCase().includes(search.toLowerCase())
  );

  const formatSize = (size: string) => {
    const bytes = parseInt(size || '0', 10);
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  };

  return (
    <Box sx={{ p: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700 }}>Files</Typography>
        <Box sx={{ display: 'flex', gap: 2, alignItems: 'center' }}>
          <FormControl size="small" sx={{ minWidth: 200 }}>
            <InputLabel>Account</InputLabel>
            <Select value={accountId} label="Account" onChange={(e) => setAccountId(e.target.value as number)}>
              {accounts.map((acc) => (
                <MenuItem key={acc.id} value={acc.id}>{acc.email}</MenuItem>
              ))}
            </Select>
          </FormControl>
          <SearchBar value={search} onChange={setSearch} />
        </Box>
      </Box>

      <Paper>
        {loading ? (
          <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
            <CircularProgress />
          </Box>
        ) : (
          <List>
            {filteredFiles.map((file) => (
              <ListItem
                key={file.id}
                secondaryAction={
                  <IconButton edge="end" onClick={() => handleDelete((file as any).dbId || 0)}>
                    <Delete />
                  </IconButton>
                }
              >
                <ListItemIcon>
                  {file.mimeType.includes('folder') ? <Folder /> : <InsertDriveFile />}
                </ListItemIcon>
                <ListItemText
                  primary={file.name}
                  secondary={`${formatSize(file.size)} • ${new Date(file.modifiedTime).toLocaleDateString()}`}
                />
                <Chip label={file.mimeType.split('/').pop()} size="small" variant="outlined" />
              </ListItem>
            ))}
            {filteredFiles.length === 0 && (
              <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
                No files found
              </Box>
            )}
          </List>
        )}
      </Paper>
    </Box>
  );
}
