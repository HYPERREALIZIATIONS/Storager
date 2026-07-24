import { useEffect, useState } from 'react';
import { Box, Typography, Paper, List, ListItem, ListItemText, Chip } from '@mui/material';
import { api } from '../api';

interface Suggestion {
  accountId: number;
  email: string;
  fileCount: number;
  suggestion: string;
}

export default function StorageOptimizer() {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([]);

  useEffect(() => {
    api.dashboard.getOptimizerSuggestions().then((result: any) => {
      setSuggestions(result.suggestions || []);
    });
  }, []);

  return (
    <Box sx={{ p: 4 }}>
      <Typography variant="h4" sx={{ mb: 3, fontWeight: 700 }}>Storage Optimizer</Typography>
      <Paper sx={{ p: 3 }}>
        <List>
          {suggestions.map((s) => (
            <ListItem key={s.accountId} secondaryAction={
              <Chip label={`${s.fileCount} files`} color="primary" variant="outlined" />
            }>
              <ListItemText
                primary={s.email}
                secondary={s.suggestion}
              />
            </ListItem>
          ))}
          {suggestions.length === 0 && (
            <ListItem>
              <ListItemText primary="No suggestions available. Connect an account to get started." />
            </ListItem>
          )}
        </List>
      </Paper>
    </Box>
  );
}
