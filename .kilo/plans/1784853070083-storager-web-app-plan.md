# Storager Web App Implementation Plan

## Overview
Build a full-stack web app (Storager) that aggregates multiple Google Drive accounts into a unified dashboard. Users authenticate via email/password or Google OAuth, connect multiple Drive accounts, browse files in virtual folders, and upload directly to Google Drive (no server-side file storage).

## Repository State
- Branch: `main`
- Existing: `logo-grid.svg`, minimal `README.md`
- Task: Overwrite README, add full app code, commit to `main`

## Architecture

### Stack
- **Frontend**: React 18 + TypeScript + Vite + React Router + Zustand
- **Backend**: Express + TypeScript
- **Database**: MySQL 8
- **Migrations**: Knex.js
- **Auth**: JWT (access + HTTP-only refresh cookies) + Passport.js Google strategy
- **Encryption**: AES-256-GCM (app-level, key from `ENCRYPTION_KEY` env var)
- **reCAPTCHA**: Optional, toggleable via `RECAPTCHA_ENABLED` env var
- **Upload progress**: Server-Sent Events (SSE) from backend to frontend

### Directory Structure
```
/
├── client/                 # React frontend
│   ├── src/
│   │   ├── components/     # Shared UI (FileList, UploadPanel, QuotaTracker, etc.)
│   │   ├── pages/          # Login, Register, Dashboard, Files, Settings
│   │   ├── store/          # Zustand stores
│   │   ├── api/            # fetch wrappers
│   │   └── main.tsx
│   ├── index.html
│   ├── vite.config.ts
│   └── package.json
├── server/                 # Express backend
│   ├── src/
│   │   ├── routes/         # auth, drive, files, folders, upload, sync
│   │   ├── middleware/     # auth, error handling, reCAPTCHA
│   │   ├── services/       # googleDrive, encryption, quota
│   │   ├── db/             # knex setup, migrations, seeds
│   │   ├── types/          # TypeScript interfaces
│   │   └── index.ts
│   ├── knexfile.ts
│   └── package.json
├── docker-compose.yml
├── .env.example
└── README.md
```

## Database Schema (Knex migrations)

### `users`
| Column | Type | Notes |
|--------|------|-------|
| id | BIGINT UNSIGNED AI PK | |
| email | VARCHAR(255) UNIQUE | |
| password_hash | VARCHAR(255) NULL | NULL for Google-only users |
| email_verified | TINYINT(1) DEFAULT 0 | |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

### `google_connections`
| Column | Type | Notes |
|--------|------|-------|
| id | BIGINT UNSIGNED AI PK | |
| user_id | BIGINT UNSIGNED FK | |
| google_sub | VARCHAR(255) | Google unique ID |
| email | VARCHAR(255) | Connected Drive email |
| access_token_encrypted | TEXT | AES-256-GCM ciphertext |
| refresh_token_encrypted | TEXT | AES-256-GCM ciphertext |
| token_expires_at | TIMESTAMP NULL | |
| storage_quota | BIGINT | Bytes |
| storage_used | BIGINT | Bytes |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

Unique: `user_id + google_sub`

### `virtual_folders`
| Column | Type | Notes |
|--------|------|-------|
| id | BIGINT UNSIGNED AI PK | |
| user_id | BIGINT UNSIGNED FK | |
| name | VARCHAR(255) | |
| parent_folder_id | BIGINT UNSIGNED NULL FK | Self-referential |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

### `files`
| Column | Type | Notes |
|--------|------|-------|
| id | BIGINT UNSIGNED AI PK | |
| user_id | BIGINT UNSIGNED FK | |
| connection_id | BIGINT UNSIGNED FK | Which Drive account owns it |
| google_file_id | VARCHAR(255) | Google Drive file ID |
| name | VARCHAR(500) | |
| mime_type | VARCHAR(255) | |
| size | BIGINT | Bytes |
| virtual_folder_id | BIGINT UNSIGNED NULL FK | NULL = root |
| created_at | TIMESTAMP | |
| updated_at | TIMESTAMP | |

Unique: `connection_id + google_file_id`

### `refresh_tokens`
| Column | Type | Notes |
|--------|------|-------|
| id | BIGINT UNSIGNED AI PK | |
| user_id | BIGINT UNSIGNED FK | |
| token_hash | VARCHAR(255) | SHA-256 of token |
| expires_at | TIMESTAMP | |
| revoked | TINYINT(1) DEFAULT 0 | |
| created_at | TIMESTAMP | |

## Authentication Flow

### Email/Password
1. Register: POST `/api/auth/register` with email, password, optional reCAPTCHA
2. Login: POST `/api/auth/login` → returns access token (body) + refresh token (HTTP-only cookie)
3. Protected routes require `Authorization: Bearer <access_token>`
4. Refresh: POST `/api/auth/refresh` using HTTP-only cookie → rotates both tokens

### Google OAuth
1. Frontend redirects to `/api/auth/google`
2. Passport Google strategy handles OAuth flow
3. On first login: create user + auto-create `google_connections` entry
4. On subsequent login: link to existing user or create new session
5. After Google auth success, frontend lands on Dashboard with Drive connected

### Security
- Passwords: bcrypt (cost 12)
- Access tokens: JWT (HS256, 15 min expiry)
- Refresh tokens: random 32-byte hex, SHA-256 hash stored in DB, HTTP-only Secure cookie (7 day expiry)
- All Google OAuth tokens encrypted with AES-256-GCM before DB storage
- reCAPTCHA v2/v3 optional on register/login (enabled via env)
- Helmet.js for security headers
- CORS restricted to frontend origin

## Upload Flow

1. User selects file(s) in UI → UploadPanel (bottom-right) shows progress
2. Frontend POST `/api/upload/intent` with filename, mimeType, size
3. Backend:
   - Finds connected Drive account with sufficient free space (`storage_quota - storage_used >= size`)
   - Creates resumable upload session via Google Drive API in `Storager` folder
   - Returns upload URL + connection_id + google_file_id placeholder
4. Frontend streams file bytes directly to Google Drive upload URL (no server storage)
5. Frontend polls `/api/upload/status/:id` or uses SSE for progress
6. On completion, frontend confirms to backend → backend updates `files` table with final metadata
7. If no account has space → return 409 InsufficientStorage

**Key rule**: File bytes never touch the server disk. Backend orchestrates, Google Drive stores.

## File Operations

| Action | Implementation |
|--------|---------------|
| Preview | For images/PDFs/videos: serve via backend proxy with auth. For Google Workspace docs: use export URL `https://www.googleapis.com/drive/v3/files/{id}/export?mimeType=...` |
| Download | Backend proxies Google Drive download with auth check |
| Rename | PATCH `/api/files/:id` → PATCH Google Drive file metadata |
| Move | PATCH `/api/files/:id` with new `virtual_folder_id` → updates DB only (virtual folders are MySQL metadata) |
| Delete | DELETE `/api/files/:id` → soft-delete in DB + trash in Google Drive |

## Sync Flow

Manual sync button on Dashboard:
1. POST `/api/sync`
2. Backend iterates all `google_connections` for the user
3. For each connection: list files in `Storager` folder via Google Drive API
4. Compare with MySQL `files` table:
   - New in Drive → insert into MySQL
   - Missing in Drive → soft-delete in MySQL
   - Size/name changed → update MySQL
5. Update `storage_used` on each connection
6. Return summary of changes

## Quota Tracker (Dashboard)

- Aggregate `SUM(storage_quota)` and `SUM(storage_used)` across all connections
- Show per-account breakdown
- Visual progress bar: used / total
- Low-space warnings for individual accounts

## reCAPTCHA (Optional)

- Loaded in frontend forms when `VITE_RECAPTCHA_SITE_KEY` is set
- Backend validates token via `express-recaptcha` or manual HTTP call when `RECAPTCHA_SECRET_KEY` is set
- If env vars are missing, reCAPTCHA is skipped entirely

## Docker & Local Setup

### docker-compose.yml (3 services)
- `mysql`: MySQL 8, init SQL from migrations, persistent volume
- `backend`: Express app, depends on mysql
- `frontend`: Nginx serving built React app, depends on backend

### Environment Variables (.env.example)
```
# App
NODE_ENV=development
PORT=3001
FRONTEND_URL=http://localhost:5173

# Database
DB_HOST=mysql
DB_PORT=3306
DB_USER=storager
DB_PASSWORD=storager
DB_NAME=storager

# Auth
JWT_ACCESS_SECRET=...
JWT_REFRESH_SECRET=...
ENCRYPTION_KEY=...  # 64-char hex (32 bytes)

# Google OAuth
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_CALLBACK_URL=http://localhost:3001/api/auth/google/callback

# reCAPTCHA (optional)
RECAPTCHA_ENABLED=false
RECAPTCHA_SECRET_KEY=...
VITE_RECAPTCHA_SITE_KEY=...
```

### Local Setup (without Docker)
1. `npm install` in `server/` and `client/`
2. Start MySQL locally
3. Copy `.env.example` to `.env` and fill values
4. `cd server && npx knex migrate:latest`
5. `cd server && npm run dev` (backend on :3001)
6. `cd client && npm run dev` (frontend on :5173)

## README.md (Overwrite)

Sections:
1. Project description + screenshot placeholder
2. Features list
3. Tech stack
4. Prerequisites (Node 18+, MySQL 8, Google Cloud project)
5. Quick start (Docker + local)
6. Environment variables
7. Google OAuth setup instructions
8. Project structure
9. API overview
10. Development scripts

## Google OAuth Setup Docs (in README)
- Create Google Cloud project
- Enable Google Drive API
- Create OAuth 2.0 credentials (Web application)
- Add authorized redirect URIs
- Download credentials JSON, extract client_id and client_secret

## Implementation Order

1. Initialize monorepo structure, package.json files
2. Database schema + Knex migrations
3. Encryption utility (AES-256-GCM)
4. Backend auth routes (email/password + JWT)
5. Google OAuth Passport strategy + connection management
6. Drive service layer (list, upload, download, delete, quota)
7. File routes (CRUD, preview, download)
8. Virtual folder routes
9. Upload intent + SSE progress
10. Sync route
11. Frontend: auth pages, dashboard with quota tracker
12. Frontend: file browser with virtual folders
13. Frontend: upload panel (bottom-right)
14. Docker compose + .env.example
15. README
16. Commit to main

## Risks & Mitigations
- **Google Drive API rate limits**: Cache quota data, batch requests where possible
- **Token expiry**: Auto-refresh via Google API client before expiry; fallback to re-auth if refresh fails
- **Large file uploads**: Use Google Drive resumable upload, no server buffering
- **Multiple account race conditions**: Lock account selection during upload intent

## Validation
- Unit tests: encryption, auth middleware, quota selection logic
- Integration tests: auth flow, upload intent, sync (mocked Google API)
- Manual test: end-to-end register → connect Drive → upload → sync → preview → delete
