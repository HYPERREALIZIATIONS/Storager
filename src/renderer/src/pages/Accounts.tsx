import { useEffect, useState } from 'react';
import {
  Box, List, ListItem, ListItemText, IconButton, Typography, Paper, CircularProgress, Button, ListItemIcon
} from '@mui/material';
import { Cloud, Delete, Link as LinkIcon } from '@mui/icons-material';
import { api } from '../api';

interface Account {
  id: number;
  email: string;
}

export default function Accounts() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [loading, setLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);

  useEffect(() => {
    loadAccounts();
  }, []);

  const loadAccounts = async () => {
    try {
      const result = await api.accounts.list();
      setAccounts((result as any).accounts || []);
    } catch (err) {
      console.error('Failed to load accounts:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleConnect = async () => {
    setConnecting(true);
    try {
      const token = localStorage.getItem('storager_token');
      const payload = JSON.parse(atob(token!.split('.')[1] || ''));
      const redirectUri = `http://localhost:${Math.floor(Math.random() * 10000) + 10000}`;
      const result = await api.auth.googleConnect(payload.userId, redirectUri);
      const authUrl = (result as any).authUrl;
      window.open(authUrl, '_blank', 'width=600,height=700');
    } catch (err) {
      console.error('Failed to connect Google account:', err);
    } finally {
      setConnecting(false);
    }
  };

  const handleRemove = async (id: number) => {
    try {
      await api.accounts.remove(id);
      setAccounts(accounts.filter((a) => a.id !== id));
    } catch (err) {
      console.error('Failed to remove account:', err);
    }
  };

  if (loading) {
    return (
      <Box sx={{ display: 'flex', justifyContent: 'center', p: 4 }}>
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box sx={{ p: 4 }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 3 }}>
        <Typography variant="h4" sx={{ fontWeight: 700 }}>Connected Accounts</Typography>
        <Button variant="contained" startIcon={<LinkIcon />} onClick={handleConnect} disabled={connecting}>
          {connecting ? 'Connecting...' : 'Connect Google Drive'}
        </Button>
      </Box>

      <Paper>
        <List>
          {accounts.map((account) => (
            <ListItem
              key={account.id}
              secondaryAction={
                <IconButton edge="end" onClick={() => handleRemove(account.id)}>
                  <Delete />
                </IconButton>
              }
            >
              <ListItemIcon>
                <Cloud />
              </ListItemIcon>
              <ListItemText primary={account.email} secondary="Google Drive account" />
            </ListItem>
          ))}
          {accounts.length === 0 && (
            <Box sx={{ p: 4, textAlign: 'center', color: 'text.secondary' }}>
              No accounts connected. Click "Connect Google Drive" to get started.
            </Box>
          )}
        </List>
      </Paper>
    </Box>
  );
}
