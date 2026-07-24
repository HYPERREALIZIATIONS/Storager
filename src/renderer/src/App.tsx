import React, { useState, useEffect } from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import { Box } from '@mui/material';
import { ThemeProvider, CssBaseline } from '@mui/material';
import Sidebar from './components/Sidebar';
import Login from './pages/Login';
import Signup from './pages/Signup';
import Dashboard from './pages/Dashboard';
import Files from './pages/Files';
import Accounts from './pages/Accounts';
import Settings from './pages/Settings';
import UploadPanel from './components/UploadPanel';
import { lightTheme, darkTheme } from './theme';

function isAuthenticated(): boolean {
  return !!localStorage.getItem('storager_token');
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  if (!isAuthenticated()) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}

export default function App() {
  const authenticated = isAuthenticated();
  const [mode, setMode] = useState<'light' | 'dark'>('light');
  const theme = mode === 'dark' ? darkTheme : lightTheme;

  const setThemeMode = (newMode: 'light' | 'dark') => {
    setMode(newMode);
    localStorage.setItem('storager_theme', newMode);
  };

  useEffect(() => {
    const saved = localStorage.getItem('storager_theme') as 'light' | 'dark' | null;
    if (saved) setMode(saved);
  }, []);

  if (!authenticated) {
    return (
      <ThemeProvider theme={theme}>
        <CssBaseline />
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/signup" element={<Signup />} />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </ThemeProvider>
    );
  }

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <Box sx={{ display: 'flex', height: '100vh' }}>
        <Sidebar setThemeMode={setThemeMode} currentMode={mode} />
        <Box component="main" sx={{ flexGrow: 1, overflow: 'auto', bgcolor: 'background.default' }}>
          <Routes>
            <Route path="/" element={<Navigate to="/dashboard" replace />} />
            <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
            <Route path="/files" element={<ProtectedRoute><Files /></ProtectedRoute>} />
            <Route path="/accounts" element={<ProtectedRoute><Accounts /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute><Settings setThemeMode={setThemeMode} currentMode={mode} /></ProtectedRoute>} />
          </Routes>
          <UploadPanel />
        </Box>
      </Box>
    </ThemeProvider>
  );
}
