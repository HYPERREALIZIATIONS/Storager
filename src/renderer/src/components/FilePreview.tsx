import { Box, Typography, Paper, IconButton, Link } from '@mui/material';
import { Close, Download } from '@mui/icons-material';

interface FilePreviewProps {
  file: { name: string; mimeType: string; url?: string };
  onClose: () => void;
}

export default function FilePreview({ file, onClose }: FilePreviewProps) {
  const renderPreview = () => {
    if (file.mimeType.startsWith('image/')) {
      return (
        <Box sx={{ textAlign: 'center' }}>
          <img src={file.url} alt={file.name} style={{ maxWidth: '100%', maxHeight: '60vh' }} />
        </Box>
      );
    }

    if (file.mimeType === 'application/pdf') {
      return (
        <Box sx={{ height: '60vh' }}>
          <iframe src={file.url} title={file.name} width="100%" height="100%" />
        </Box>
      );
    }

    if (file.mimeType.startsWith('video/')) {
      return (
        <Box sx={{ textAlign: 'center' }}>
          <video controls src={file.url} style={{ maxWidth: '100%', maxHeight: '60vh' }} />
        </Box>
      );
    }

    return (
      <Box sx={{ textAlign: 'center', py: 8 }}>
        <Typography color="text.secondary">Preview not available for this file type</Typography>
      </Box>
    );
  };

  return (
    <Paper sx={{ p: 2, position: 'relative' }}>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h6" noWrap>{file.name}</Typography>
        <Box>
          <IconButton component={Link} href={file.url} download target="_blank">
            <Download />
          </IconButton>
          <IconButton onClick={onClose}><Close /></IconButton>
        </Box>
      </Box>
      {renderPreview()}
    </Paper>
  );
}
