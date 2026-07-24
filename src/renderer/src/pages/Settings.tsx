import { useState } from 'react';
import {
  Box, Typography, Paper, ToggleButton, ToggleButtonGroup, TextField, Button, Divider
} from '@mui/material';
import { DarkMode, LightMode, Logout } from '@mui/icons-material';

interface SettingsProps {
  setThemeMode: (mode: 'light' | 'dark') => void;
  currentMode: 'light' | 'dark';
}

export default function Settings({ setThemeMode, currentMode }: SettingsProps) {
  const [syncInterval, setSyncInterval] = useState(30);
  const [saved, setSaved] = useState(false);

  const handleModeChange = (_: any, newMode: 'light' | 'dark') => {
    if (newMode !== null) setThemeMode(newMode);
  };

  const handleSave = () => {
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const handleLogout = () => {
    localStorage.removeItem('storager_token');
    window.location.href = '/login';
  };

  return (
    <Box sx={{ p: 4, maxWidth: 600 }}>
      <Typography variant="h4" sx={{ mb: 3, fontWeight: 700 }}>Settings</Typography>

      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>Appearance</Typography>
        <ToggleButtonGroup value={currentMode} exclusive onChange={handleModeChange} aria-label="theme mode">
          <ToggleButton value="light" aria-label="light mode">
            <LightMode sx={{ mr: 1 }} /> Light
          </ToggleButton>
          <ToggleButton value="dark" aria-label="dark mode">
            <DarkMode sx={{ mr: 1 }} /> Dark
          </ToggleButton>
        </ToggleButtonGroup>
      </Paper>

      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>Auto-Sync</Typography>
        <TextField
          label="Sync interval (minutes)"
          type="number"
          value={syncInterval}
          onChange={(e) => setSyncInterval(Number(e.target.value))}
          fullWidth
          inputProps={{ min: 1, max: 1440 }}
        />
      </Paper>

      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" sx={{ mb: 2 }}>Account</Typography>
        <Divider sx={{ mb: 2 }} />
        <Button variant="outlined" color="error" startIcon={<Logout />} onClick={handleLogout} fullWidth>
          Sign Out
        </Button>
      </Paper>

      <Box sx={{ mt: 3 }}>
        <Button variant="contained" onClick={handleSave} fullWidth>
          {saved ? 'Saved!' : 'Save Settings'}
        </Button>
      </Box>
    </Box>
  );
}
