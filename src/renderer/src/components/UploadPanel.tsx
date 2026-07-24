import { useState, useRef, useEffect } from 'react';
import { Box, Fab, Dialog, DialogTitle, DialogContent, DialogActions, Button, LinearProgress, List, ListItem, ListItemText, IconButton } from '@mui/material';
import { CloudUpload, Close } from '@mui/icons-material';
import { api } from '../api';

interface UploadItem {
  id: string;
  file: File;
  progress: number;
  status: 'uploading' | 'completed' | 'error';
  error?: string;
}

export default function UploadPanel() {
  const [open, setOpen] = useState(false);
  const [accountId, setAccountId] = useState<number | ''>('');
  const [uploads, setUploads] = useState<UploadItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    api.accounts.list().then((result: any) => {
      if (result.accounts?.length > 0) setAccountId(result.accounts[0].id);
    });
  }, []);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;

    const newUploads: UploadItem[] = Array.from(files).map((file) => ({
      id: `${Date.now()}-${file.name}`,
      file,
      progress: 0,
      status: 'uploading' as const
    }));

    setUploads((prev) => [...prev, ...newUploads]);
    setOpen(true);

    newUploads.forEach((upload) => processUpload(upload));
  };

  const processUpload = async (upload: UploadItem) => {
    try {
      await api.upload.upload(accountId as number, upload.file);
      setUploads((prev) =>
        prev.map((u) => u.id === upload.id ? { ...u, progress: 100, status: 'completed' } : u)
      );
    } catch (err: any) {
      setUploads((prev) =>
        prev.map((u) => u.id === upload.id ? { ...u, status: 'error', error: err.message } : u)
      );
    }
  };

  const handleCancel = (id: string) => {
    setUploads((prev) => prev.filter((u) => u.id !== id));
  };

  return (
    <>
      <Fab
        color="primary"
        aria-label="upload"
        sx={{ position: 'fixed', bottom: 24, right: 24 }}
        onClick={() => setOpen(true)}
      >
        <CloudUpload />
      </Fab>

      <Dialog open={open} onClose={() => setOpen(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Upload Files</DialogTitle>
        <DialogContent>
          <input
            ref={fileInputRef}
            type="file"
            multiple
            style={{ display: 'none' }}
            onChange={handleFileSelect}
          />
          <Button variant="outlined" onClick={() => fileInputRef.current?.click()} sx={{ mb: 2 }}>
            Select Files
          </Button>

          <List>
            {uploads.map((upload) => (
              <ListItem key={upload.id} secondaryAction={
                <IconButton edge="end" onClick={() => handleCancel(upload.id)}>
                  <Close />
                </IconButton>
              }>
                <ListItemText
                  primary={upload.file.name}
                  secondary={
                    upload.status === 'uploading' ? (
                      <Box sx={{ width: '100%' }}>
                        <LinearProgress variant="determinate" value={upload.progress} />
                      </Box>
                    ) : upload.status === 'completed' ? 'Completed' : `Error: ${upload.error}`
                  }
                />
              </ListItem>
            ))}
          </List>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpen(false)}>Close</Button>
        </DialogActions>
      </Dialog>
    </>
  );
}
