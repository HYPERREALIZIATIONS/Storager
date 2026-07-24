const API_BASE = '';

async function request<T>(endpoint: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem('storager_token');
  const response = await fetch(`${API_BASE}${endpoint}`, {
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

export const api = {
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
    upload: async (accountId: number, file: File, parentFolderId?: string) => {
      const buffer = await file.arrayBuffer();
      const token = localStorage.getItem('storager_token');
      const response = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        body: JSON.stringify({
          accountId,
          filename: file.name,
          mimeType: file.type || 'application/octet-stream',
          parentFolderId,
          data: Array.from(new Uint8Array(buffer))
        })
      });

      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: 'Upload failed' }));
        throw new Error(error.error);
      }
      return response.json();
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
};
