<p align="center">
  <img src="logo/storager-logo.svg" alt="Storager Logo" width="128" height="128">
</p>

<h1 align="center">Storager</h1>

<p align="center">
  A portable Electron desktop app for unified cloud storage management.
  Connect multiple Google Drive accounts, organize files with virtual folders,
  and optimize your cloud storage usage.
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#installation">Installation</a> ·
  <a href="#build">Build</a> ·
  <a href="#google-cloud-setup">Google Cloud Setup</a> ·
  <a href="#development">Development</a>
</p>

---

## Features

- **Multi-Account Management**: Connect and manage multiple Google Drive accounts
- **Virtual Folders**: Organize files across accounts with virtual folders
- **Encrypted Token Storage**: AES-256-GCM encryption for OAuth refresh tokens
- **Smart Upload**: Stream files directly to Google Drive API without disk writes
- **Duplicate Finder**: Identify and manage duplicate files across accounts
- **Storage Optimizer**: Suggestions for moving files to accounts with free space
- **Dark/Light Mode**: Toggle between themes
- **File Preview**: Inline previews for images, PDFs, and videos
- **Search**: Quick file search and filtering
- **Sync Status**: Track upload and sync operations

## Installation

Download the latest portable `.exe` from the [Releases](https://github.com/your-org/storager/releases) page and run it. No installation required.

## Build

```bash
npm install
npm run dev
```

To package for distribution:

```bash
npm run dist
```

Output: `out/Storager-Setup-{version}-unstable.exe`

## Google Cloud Setup

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a new project
3. Enable the **Google Drive API**
4. Go to **APIs & Services > Credentials**
5. Create an **OAuth 2.0 Client ID** for Desktop application
6. Copy the Client ID and Client Secret into `.env`:

```
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret
```

7. Add `http://localhost` to the authorized redirect URIs (the app picks a random port automatically)

## Development

```bash
# Install dependencies
npm install

# Run in development mode
npm run dev

# Build TypeScript and Vite bundle
npm run build
```

## Architecture

### Backend (Main Process)
- **Express** server running inside Electron main process
- **SQLite** database via `better-sqlite3` + **Knex**
- **Googleapis** for Drive API operations
- **JWT** for local authentication
- **AES-256-GCM** for token encryption

### Frontend (Renderer Process)
- **React 18** + **TypeScript**
- **Material-UI v5** for components
- **Recharts** for data visualization
- **React Router** for navigation

### Security
- No direct file system access from renderer
- All Drive API calls go through the Express backend
- Refresh tokens encrypted at rest
- Access tokens never persisted

## License

MIT - see [LICENSE](LICENSE)
