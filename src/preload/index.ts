import { contextBridge } from 'electron';

async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const portFile = await import('fs').then((m) => m.promises.readFile(
    `${process.env.APPDATA || process.env.HOME || process.env.USERPROFILE || ''}/Storager/.port`,
    'utf-8'
  )).catch(() => '5174');

  const port = parseInt(portFile, 10) || 5174;
  const url = `http://localhost:${port}${endpoint}`;

  const token = localStorage.getItem('storager_token');

  const response = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers
    }
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(error.error || `HTTP ${response.status}`);
  }

  return response.json();
}

contextBridge.exposeInMainWorld('api', {
  auth: {
    register: (email: string, password: string, name?: string) =>
      request('/api/auth/register', { method: 'POST', body: JSON.stringify({ email, password, name }) }),
    login: (email: string, password: string) =>
      request('/api/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
    googleConnect: (userId: number, redirectUri: string) =>
      request('/api/auth/google/connect', { method: 'POST', body: JSON.stringify({ userId, redirectUri }) }),
    googleCallback: (code: string, userId: number, redirectUri: string) =>
      request('/api/auth/google/callback', { method: 'POST', body: JSON.stringify({ code, userId, redirectUri }) }),
    verify: () => request('/api/auth/verify')
  },
  accounts: {
    list: () => request('/api/accounts'),
    connect: (code: string, redirectUri: string) =>
      request('/api/accounts/connect', { method: 'POST', body: JSON.stringify({ code, redirectUri }) }),
    remove: (id: number) => request(`/api/accounts/${id}`, { method: 'DELETE' })
  },
  files: {
    list: (accountId?: number, folderId?: string, pageToken?: string) =>
      request(`/api/files?accountId=${accountId || ''}&folderId=${folderId || ''}&pageToken=${pageToken || ''}`),
    update: (id: number, virtualFolderId: number | null) =>
      request(`/api/files/${id}`, { method: 'PATCH', body: JSON.stringify({ virtualFolderId }) }),
    remove: (id: number) => request(`/api/files/${id}`, { method: 'DELETE' })
  },
  upload: {
    upload: (accountId: number, data: ArrayBuffer, filename: string, mimeType: string, parentFolderId?: string) => {
      const buffer = Buffer.from(data);
      return request('/api/upload', {
        method: 'POST',
        body: JSON.stringify({ accountId, filename, mimeType, parentFolderId, data: Array.from(buffer) })
      });
    }
  },
  dashboard: {
    getStats: () => request('/api/dashboard/stats'),
    getCharts: () => request('/api/dashboard/charts'),
    sync: (accountId?: number) => request('/api/dashboard/sync', { method: 'POST', body: JSON.stringify({ accountId }) }),
    getSyncStatus: () => request('/api/dashboard/sync/status'),
    getDuplicates: () => request('/api/dashboard/duplicates'),
    getOptimizerSuggestions: () => request('/api/dashboard/optimizer/best-accounts'),
    createFolder: (name: string, color?: string) =>
      request('/api/dashboard/folders', { method: 'POST', body: JSON.stringify({ name, color }) }),
    deleteFolder: (id: number) => request(`/api/dashboard/folders/${id}`, { method: 'DELETE' })
  }
});
