import { useEffect, useState } from 'react';
import { Box, Typography, Paper, List, ListItem, ListItemText, Chip } from '@mui/material';
import { api } from '../api';

interface DuplicateGroup {
  id: number;
  name: string;
  size: string;
  account_id: number;
  drive_file_id: string;
}

export default function DuplicateFinder() {
  const [duplicates, setDuplicates] = useState<DuplicateGroup[][]>([]);

  useEffect(() => {
    api.dashboard.getDuplicates().then((result: any) => {
      setDuplicates(result.duplicates || []);
    });
  }, []);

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
      <Typography variant="h4" sx={{ mb: 3, fontWeight: 700 }}>Duplicate Finder</Typography>
      {duplicates.length === 0 ? (
        <Paper sx={{ p: 4, textAlign: 'center' }}>
          <Typography color="text.secondary">No duplicates found.</Typography>
        </Paper>
      ) : (
        duplicates.map((group, idx) => (
          <Paper key={idx} sx={{ p: 2, mb: 2 }}>
            <Typography variant="h6" sx={{ mb: 1 }}>
              {group[0]?.name} ({group.length} copies)
            </Typography>
            <List>
              {group.map((file) => (
                <ListItem key={file.id} secondaryAction={
                  <Chip label={`Account ${file.account_id}`} size="small" variant="outlined" />
                }>
                  <ListItemText
                    primary={file.drive_file_id}
                    secondary={formatSize(file.size)}
                  />
                </ListItem>
              ))}
            </List>
          </Paper>
        ))
      )}
    </Box>
  );
}
