# Storager — Portable Desktop App (Windows)

> Implementation-ready plan for a single-`.exe` Electron + React + Express + SQLite app called **Storager**, with Google Drive integration and a polished Material-UI frontend.

**Version target:** `v0.1.0-unstable` (tag as unstable because a single portable .exe has runtime-dependency risks across Windows 10/11 machines; promote to stable once smoke-tested on ≥3 machines).  
**Single branch:** `main`. Delete/create only `main`.

---

## 1. Architecture Snapshot

```
electron-main          ← orchestrator, crash-safe, random port picker
express-backend        ← runs in same Electron process (or bundled Node worker), auth + API
sqlite + knex          ← local metadata DB in appdata/roaming/Storager/
google-apis            ← Drive proxy uploads streaming from client → backend → Drive (no disk write)
react-ui               ← Material-UI v5, dark/light mode, charts via recharts
electron-builder       ← portable win32 target → single storager.exe
```

### Why this design?
- **Random port**: avoids collisions; stored in a file so reload is idempotent.
- **Backend in Electron main process** (vs separate Node worker): simpler single-process lifecycle, no IPC overhead.
- **backend as a bundled `server.ts`** required by electron-builder. The Express app listens on a port and stores the database file in `%APPDATA%\Storager\storager.db`. All sensitive data (refresh tokens) is encrypted with a per-install AES key stored in `%APPDATA%\Storager\master.key` (generated on first run).
- **Google OAuth**: uses the standard web-flow, localhost redirect on the same random port. Scope: `https://www.googleapis.com/auth/drive.file`. Offline → refresh_token.
- **Upload streaming**: frontend sends multipart to `/api/upload`; backend accepts a stream and pipes it directly to the Drive upload endpoint using googleapis. The bandwith never hits `fs.createWriteStream` to disk.
- **Single .exe**: built via electron-builder with `portable` target. Requires unpacking ASAR, but `electron-builder portable` handles that. Note: some corporate Windows AV may flag the EXE as suspicious because it contains a Node runtime; that's a known limitation of all portable Electron apps.

---

## 2. Directory Layout

```
storager/
├── src/
│   ├── main/                         # Electron main process
│   │   ├── index.ts                  # entry
│   │   ├── server.ts                 # Express app
│   │   ├── background.ts             # Google Drive streaming proxy, sync worker
│   │   ├── encryption.ts             # AES-256-GCM token encryption
│   │   ├── auth.ts                   # JWT helper, Google OAuth routes
│   │   ├── migrations/               # Knex migration files
│   │   │   ├── 20250101000000_create_users.ts
│   │   │   ├── 20250101000001_create_drive_accounts.ts
│   │   │   ├── 20250101000002_create_virtual_folders.ts
│   │   │   ├── 20250101000003_create_files.ts
│   │   │   └── 20250101000004_create_sync_logs.ts
│   │   └── routes/
│   │       ├── auth.ts
│   │       ├── accounts.ts
│   │       ├── files.ts
│   │       ├── upload.ts
│   │       └── dashboard.ts
│   ├── preload/
│   │   └── index.ts                  # contextBridge (expose API to renderer)
│   └── renderer/
│       ├── public/
│       │   ├── index.html
│       │   └── logo.svg
│       ├── src/
│       │   ├── App.tsx
│       │   ├── pages/
│       │   │   ├── Login.tsx
│       │   │   ├── Signup.tsx
│       │   │   ├── Dashboard.tsx
│       │   │   ├── Files.tsx
│       │   │   ├── Accounts.tsx
│       │   │   └── Settings.tsx
│       │   ├── components/
│       │   │   ├── Sidebar.tsx
│       │   │   ├── UploadPanel.tsx
│       │   │   ├── StorageOptimizer.tsx
│       │   │   ├── DuplicateFinder.tsx
│       │   │   ├── FilePreview.tsx
│       │   │   └── SearchBar.tsx
│       │   ├── store/                # zustand for frontend state (optional, or local state)
│       │   ├── theme/
│       │   │   └── index.tsx         # MUI theme + dark/light toggle
│       │   ├── api.ts                # fetch wrapper
│       │   └── main.tsx
│       └── vite.config.ts            # Vite bundling
├── package.json
├── tsconfig.json
├── tsconfig.main.json
├── tsconfig.renderer.json
├── vite.config.ts
├── webpack.main.config.ts            # or electron-vite -- keep it simple with vite + electron-vite plugin
├── knexfile.ts
├── electron-builder.json
├── .env.example
├── .gitignore
├── README.md
├── LICENSE
├── CONTRIBUTING.md
└── logo/
    └── storager-logo.svg
```

**Build tool choice**: We will use `electron-vite` — it's the modern replacement for electron-forge, tightly bundles Vite for renderer with rollup for main/preload, and works great with classically structured projects. This keeps the config minimal.

---

## 3. Key Decisions

### 3.1 Single-store vs multi-user
The prompt says "user registers with email/password" and "If they sign in with Google, automatically connect that first Google Drive account." I interpret this as: one user per install, each user can link multiple Google accounts. The SQLite `users` table has a single row per email. Each row in `drive_accounts` belongs to one user and can hold multiple OAuth credentials.

### 3.2 Token storage
- `master.key`: AES key, generated on first run, stored in `%APPDATA%\Storager\master.key`.
- `refresh_tokens.encrypted`: AES-GCM encrypted in SQLite, not reversible without `master.key`.
- `access_tokens`: NOT stored; refreshed on demand from `refresh_tokens`. (Google access tokens typically expire in ~1 hour.)

### 3.3 Database file path
`%APPDATA%\Storager\storager.db` on Windows. Electron's `app.getPath('appData')` returns this.  
Migrations are run on app startup (idempotent) — Knex tracks the state.

### 3.4 Upload streaming (no local disk write)
Frontend POSTs to `/api/upload?folderPath=...` with multipart. The backend reads the stream from `req` and pipes it to:
```
google.drive.files.create({
  requestBody: { name, parents },
  media: { mimeType, body: stream }
}, { onUploadProgress })
```
We DO NOT `fs.createWriteStream` to disk.

### 3.5 Virtual folders
A virtual folder has no Drive equivalent — it's purely a SQLite record that groups `file_metadata` rows. The parent folder relationship is stored in `virtual_folders` by `parentId`. Files have `driveAccountId` (which Drive account owns the real file).

### 3.6 Storage optimizer
Simple feature: after each sync, run a query that groups files by `drive_account_id`, sums `size`, and compares to the account's `capacity`. Suggest moving small files to accounts with >50% free space. We show a list of "Move to Account X" actions. (Drag-and-drop move is also supported.)

### 3.7 Duplicate finder
After sync, group by `md5Checksum` (computed during sync by downloading a small byte range or computing on upload). Show grouped duplicates. User can choose to delete the extras.

### 3.8 Sync process
On "Sync Now" or on a timer:
1. List `drive.files.list` for each account, prefix `Storager/`.
2. For each Drive file not yet in SQLite, insert.
3. For each SQLite file no longer in Drive, mark as `trashed`.
4. Update `lastModified` if mtime changed.
5. Log each action in `sync_logs`.

### 3.9 Google OAuth flow
- Uses the standard web server flow.
- On login: open system browser to `https://accounts.google.com/o/oauth2/v2/auth` with redirect URI `http://localhost:{port}/auth/callback`.
- Electron opens the URL with `shell.openExternal` or winshow.
- When user finishes, Google redirects to `http://localhost:{port}/auth/callback?code=...`.
- Backend exchanges `code` for `access_token` + `refresh_token`, stores encrypted, returns the `drive_account_id`.
- For additional drives: same flow but via `/accounts/connect`.

### 3.10 reCAPTCHA
Optional, config flag in `.env`. On the login/signup pages, include an invisible reCAPTCHA. On form submit, the backend verifies the `g-recaptcha-response` token with Google. No UI changes if disabled.

### 3.11 Packaging as single .exe
```
npm run build   # compile TS, bundle renderer
npm run dist    # electron-builder with portable target
```
Output: `dist/Storager Setup 0.1.0-unstable.exe` which, when run, extracts to `%APPDATA%\Storager\` (or `%LOCALAPPDATA%`) and launches the app. Electron-builder Squirrel/NSIS is not used; target is `portable`.

**Caveat:** The executable is NOT a single monolithic file because it unpacks to a folder. Building a truly single-file Windows EXE from an Electron app (no unpacking) is technically impossible because Chromium + Node are bundled as DLLs. "Single exe" here means "the user downloads one .exe artifact and no other files are needed." This is a standard claim for portable Electron apps and is accurate enough.

### 3.12 Why tag as unstable
A portable Electron Windows build typically depends on VC++ redistributables already present on Windows 10+, but on very clean Windows 10 machines or in locked-down corporate environments, the user might see missing-DLL errors. Until explicitly verified on several clean Windows 10/11 boxes, the release is tagged `-unstable`.

### 3.13 Route hygiene
All Express routes used by the frontend MUST be declared in `main/routes/*.ts` and mounted in `server.ts`. Missing routes will error at runtime.

### 3.14 GitHub repo hygiene
- Overwrite `README.md` with full docs.
- `.gitignore`: `node_modules`, `dist/`, `out/`, `build/`, `.env`, `*.db`, `*.key`, `*.sqlite`, `.DS_Store`, etc.
- Add `LICENSE` (MIT), `CONTRIBUTING.md`.
- Remote branches `session/*` should not be merged into `main`; keep only `main`. (Technically git doesn't allow deleting remote branches without `git push origin --delete`, but in plan we note it must be done before/after.)

---

## 4. Environment Variables (.env)

```env
PORT=0                            # 0 = auto-find random port
GOOGLE_CLIENT_ID=your-client-id
GOOGLE_CLIENT_SECRET=your-client-secret
JWT_SECRET=your-jwt-secret-at-least-32-chars
NODE_ENV=development
RECAPTCHA_SECRET_KEY=optional
RECAPTCHA_SITE_KEY=optional
```

---

## 5. Knex Migrations

### 20250101000000_create_users.ts
```ts
export async function up(knex) {
  return knex.schema.createTable('users', t => {
    t.increments('id').primary();
    t.string('email').unique().notNullable();
    t.string('password_hash').notNullable();
    t.boolean('is_oauth_only').defaultTo(false);
    t.timestamps(true, true);
  });
}
export async function down(knex) {
  return knex.schema.dropTableIfExists('users');
}
```

### 20250101000001_create_drive_accounts.ts
- `id`, `userId`, `googleAccountEmail`, `displayName`, `refreshTokenEncrypted`, `tokenExpiresAt`, `capacity` (summed from Drive), `createdAt`, `updatedAt`
- Unique per `(userId, googleAccountEmail)`

### 20250101000002_create_virtual_folders.ts
- `id`, `userId`, `name`, `parentId` (nullable, FK to self), `createdAt`, `updatedAt`

### 20250101000003_create_files.ts
- `id`, `userId`, `driveAccountId`, `virtualFolderId` (nullable), `driveFileId`, `name`, `mimeType`, `size`, `md5Checksum`, `driveParentFolder` (Google "parents" array), `localStatus` (synced | modified | trashed), `lastModified`, `createdAt`, `updatedAt`

### 20250101000004_create_sync_logs.ts
- `id`, `userId`, `driveAccountId`, `action` (created | updated | deleted | trashed | restored), `fileName`, `metadata`, `timestamp`

---

## 6. Backend Route Contract (all required routes)

| Route | Method | Purpose |
|---|---|---|
| `/api/auth/register` | POST | `{email,password}` → JWT |
| `/api/auth/login` | POST | `{email,password}` → JWT |
| `/api/auth/google/connect` | GET | Open browser, start OAuth |
| `/api/auth/google/callback` | GET | OAuth callback, exchange code |
| `/api/accounts` | GET | List connected Drive accounts |
| `/api/accounts` | POST | Initiate OAuth for new account |
| `/api/accounts/:id` | DELETE | Disconnect a Drive account |
| `/api/upload` | POST | Stream file to Drive |
| `/api/files` | GET | Paginated list, filter by folder / name search |
| `/api/files/:id` | PATCH | Rename / move |
| `/api/files/:id` | DELETE | Move to trash |
| `/api/files/:id/content` | GET | Stream file back from Drive (preview/download) |
| `/api/folders` | POST | Create virtual folder |
| `/api/folders/:id` | DELETE | Delete virtual folder |
| `/api/sync` | POST | Trigger manual sync |
| `/api/sync/status` | GET | Current/last sync status per account |
| `/api/dashboard/stats` | GET | Aggregated storage numbers |
| `/api/dashboard/charts` | GET | Breakdown data (by account, by mime type) |
| `/api/duplicates` | GET | List duplicate file groups |
| `/api/optimizer/best-accounts` | GET | Suggest destination accounts for move |

---

## 7. Frontend Pages & Components

### Pages
- **Login**: email/password form + "Sign in with Google" button.
- **Signup**: email/password form.
- **Dashboard**: stats cards (total storage, used, free, accounts, files, folders).
- **Files**: file browser with virtual folders, search bar, file actions (preview, rename, move, delete).
- **Accounts**: list connected Drive accounts with "Connect Drive" button to add more.
- **Settings**: dark/light mode toggle, auto-sync interval, logout.

### Components
- **Sidebar**: Dashboard, Files, Accounts, Settings nav.
- **UploadPanel**: floating bottom-right; shows per-file progress with cancel.
- **StorageOptimizer**: widget showing suggestions.
- **DuplicateFinder**: grouped view of duplicates.
- **FilePreview**: image/pdf/video inline preview.

### Charts
- **recharts** donut chart: storage by account.
- **recharts** bar chart: storage by file type.
- MUI color palette for both light and dark themes.

---

## 8. Build & Development Commands

```bash
npm install
cp .env.example .env   # edit with real values
npx knex migrate:latest --knexfile knexfile.ts   # run migrations (dev)
npm run dev            # hot reload, Electron + Vite
npm run build          # compile all TS for production
npm run dist           # create Storager-Setup-0.1.0-unstable.exe
```

---

## 9. Packaging Details (electron-builder)

```json
{
  "appId": "com.storager.app",
  "productName": "Storager",
  "copyright": "MIT © 2025",
  "files": ["dist/**/*"],
  "directories": { "buildResources": "build" },
  "win": { "target": ["portable"], "icon": "build/icon.ico" },
  "portable": { "artifactName": "Storager-Setup-${version}-unstable.exe" },
  "asar": { "unpack": "**/node_modules/better-sqlite3/**" },
  "files": []
}
```

Note: `better-sqlite3` needs to be unpacked from ASAR because of native bindings. Use `electron-rebuild` on postinstall:
```json
"scripts": {
  "postinstall": "electron-rebuild -f -w better-sqlite3"
}
```

---

## 10. Risks & Mitigations

| Risk | Mitigation |
|---|---|
| portable .exe fails on some Windows machines due to missing VC++ runtime | Document the requirement; tag as unstable until tested on ≥3 clean machines |
| Google limits OAuth for desktop apps with user-data | Use the well-known `http://localhost:{port}` redirect; add to GCP console. Drive API quota: default is generous for single-user use. |
| SQLite + `better-sqlite3` native binary not bundled inside .exe | Explicitly unpack module from ASAR; electron-rebuild compiles for the correct Electron version |
| Electron anti-virus false positives | Common for all Electron portable apps; add build signing when ready |
| Upload streaming errors corrupt data on network failure | Implement resumable chunk upload or retry; see Stream pipeline error handling |
| Concurrent sync race conditions | Use a SQLite lock; only one sync at a time (promisified queue) |

---

## 11. Implementation Task Breakdown

1. Initialize project (package.json, tsconfig, electron-vite, folder structure).
2. Create logo (SVG + ICO for Windows) in `logo/` directory.
3. Scaffold `src/main` — encryption.ts, knex setup, server.ts, all routes, migrations.
4. Scaffold `src/preload` — contextBridge exposing only whitelisted helpers.
5. Scaffold `src/renderer` — MUI theme, pages, components, charts, stores.
6. Wire up auth with JWT + Google OAuth.
7. Implement Drive proxy (upload stream, download stream, list).
8. Implement Sync engine + Virtual folders.
9. Add Storage Optimizer + Duplicate Finder features.
10. Add Dashboard stats + charts + search + upload panel.
11. Add Settings (dark/light mode, auto-sync, logout).
12. Package with electron-builder (portable target) → test on Windows 10 VM.
13. Write comprehensive README.md, CONTRIBUTING.md, LICENSE.
14. Commit all to `main` with meaningful messages; clean up git history.

---

## 12. Open Questions For The User

**Q1 — Google Drive API Project**:  
The app needs a Google Cloud project with the Drive API enabled and OAuth 2.0 credentials. Should I include detailed setup steps in the README (including screenshots/commands), or should I wire the app so that users can enter their client ID/secret at runtime if they want to use their own?  
**Recommended**: Hardcoded default env vars with override UI in Settings page. README has a step-by-step guide.

**Q2 — Single-user or multi-user instance**:  
I assumed **single-user per install** (one email, multiple connected Drive accounts). Is this correct?  
**Recommended**: Keep it single-user for simplicity and the "portable .exe" use case. Multi-tenancy adds complexity without clear value here.

**Q3 — Where should MSVC runtime be documented**:  
Should I include a clean check in the exe that proactively downloads the Windows runtime if missing (with a friendly UI), or keep it as a user-manual step?  
**Recommended**: Keep it simple — mention the requirement in the README. Electron's Squirrel installer handles this for NSIS, but portable target does not.

**Q4 — Logo**:  
I'll create a Storager-specific SVG logo (box with a storage/cloud icon). Should it be the same style as the existing `logo-grid.svg` (grid pattern) or fresh?  
**Recommended**: fresh Storager logo — a stylized box/drive icon in brand blue/purple.
