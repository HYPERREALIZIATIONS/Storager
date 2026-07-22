# Grid

**Grid** is a desktop app that turns multiple Google Drive accounts into one unified storage dashboard. Route uploads to the account with the most free space, organize with virtual folders, preview files, and track quota — all from your Windows desktop.

⚠️ **Version 0.1.0 — May be unstable. Use at your own risk.**

---

## Download

See the [Releases](https://github.com/grid-app/grid/releases) page for the latest setup EXE.

---

## Features

- **Multi-account Drive pooling** — connect several Google Drive accounts and use them like one drive
- **Smart upload routing** — files go to the account with the most free space
- **Virtual folders** — organize files in virtual folders (metadata-only, no Drive clutter)
- **Quota tracker** — see total, used, and free space across all connected accounts
- **Direct uploads** — files stream straight to Google Drive, never sit on your computer/server
- **File actions** — view, download, rename, move, delete
- **Google sign-in** — sign in with Google and auto-connect your first Drive account
- **Bottom-right upload progress** — track all active transfers
- **Encrypted tokens** — Google OAuth credentials are encrypted locally

---

## Setup

1. Download and run the setup EXE.
2. Register with email/password or sign in with Google.
3. Go to **Settings** → **Connect Google Drive** to add accounts.
4. Start uploading and managing files from the dashboard.

### Google Cloud Setup (first-time users)

1. Go to [Google Cloud Console](https://console.cloud.google.com/)
2. Create a project and enable the **Google Drive API**.
3. Configure the OAuth consent screen (External) and add scopes:
   - `https://www.googleapis.com/auth/drive`
   - `https://www.googleapis.com/auth/userinfo.email`
   - `https://www.googleapis.com/auth/userinfo.profile`
4. Create an **OAuth 2.0 Web Client** and add authorized origins:
   - `http://localhost:4000`
   - `http://localhost:5173`
5. Add redirect URI:
   - `http://localhost:4000/auth/google/callback`
6. Copy Client ID and Client Secret.
7. In Grid, open **Settings** → **Google Credentials**, paste them in, and save.

---

## Tech Stack

- React + Vite + Tailwind CSS (frontend)
- Express + TypeScript (backend, embedded in Electron)
- SQLite (local database via Prisma)
- Google Drive API
- Electron + electron-builder
- TypeScript end-to-end

---

## Manual/local install (Windows)

```powershell
git clone https://github.com/grid-app/grid.git
cd grid
npm run install:all
npm run dev
```

### Build installers

```powershell
npm run build
```

The setup EXE is saved to `release/`.

---

## File Structure

```
grid/
├── backend/          # Express API (SQLite + Google Drive)
├── frontend/         # React + Vite
├── electron/         # Electron main + preload
├── electron-builder.json
├── package.json
└── README.md
```

---

## Known Issues

- Early release — expect crashes and missing polish.
- Google OAuth currently expects `localhost:4000` for the redirect URI. Firewall prompts may appear and must be allowed.
- Upload very large files at your own risk; memory usage is unbounded (in-memory buffering).
- Run only on Windows for now. macOS/Linux support may come later.

---

## License

MIT
