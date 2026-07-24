import {
  Box, Drawer, List, ListItem, ListItemIcon, ListItemText, Toolbar, Typography, ListItemButton, ToggleButtonGroup, ToggleButton
} from '@mui/material';
import {
  Dashboard as DashboardIcon, FolderOpen as FilesIcon, Cloud as AccountsIcon, Settings as SettingsIcon, LightMode, DarkMode
} from '@mui/icons-material';
import { useNavigate, useLocation } from 'react-router-dom';

const DRAWER_WIDTH = 240;

interface SidebarProps {
  setThemeMode: (mode: 'light' | 'dark') => void;
  currentMode: 'light' | 'dark';
}

export default function Sidebar({ setThemeMode, currentMode }: SidebarProps) {
  const navigate = useNavigate();
  const location = useLocation();

  const menuItems = [
    { text: 'Dashboard', icon: <DashboardIcon />, path: '/dashboard' },
    { text: 'Files', icon: <FilesIcon />, path: '/files' },
    { text: 'Accounts', icon: <AccountsIcon />, path: '/accounts' },
    { text: 'Settings', icon: <SettingsIcon />, path: '/settings' }
  ];

  const handleModeChange = (_: any, newMode: 'light' | 'dark') => {
    if (newMode !== null) setThemeMode(newMode);
  };

  return (
    <Drawer
      variant="permanent"
      sx={{
        width: DRAWER_WIDTH,
        flexShrink: 0,
        '& .MuiDrawer-paper': { width: DRAWER_WIDTH, boxSizing: 'border-box' }
      }}
    >
      <Toolbar sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', py: 2 }}>
        <Typography variant="h6" sx={{ fontWeight: 700, color: 'primary.main' }}>
          Storager
        </Typography>
      </Toolbar>
      <List>
        {menuItems.map((item) => (
          <ListItem key={item.text} disablePadding>
            <ListItemButton
              selected={location.pathname === item.path}
              onClick={() => navigate(item.path)}
            >
              <ListItemIcon sx={{ color: location.pathname === item.path ? 'primary.main' : 'inherit' }}>
                {item.icon}
              </ListItemIcon>
              <ListItemText primary={item.text} />
            </ListItemButton>
          </ListItem>
        ))}
      </List>
      <Box sx={{ mt: 'auto', p: 2 }}>
        <ToggleButtonGroup value={currentMode} exclusive onChange={handleModeChange} size="small" fullWidth>
          <ToggleButton value="light" aria-label="light mode"><LightMode /></ToggleButton>
          <ToggleButton value="dark" aria-label="dark mode"><DarkMode /></ToggleButton>
        </ToggleButtonGroup>
      </Box>
    </Drawer>
  );
}
