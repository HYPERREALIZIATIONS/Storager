import React, { useEffect, useState } from 'react';
import { api } from '../api';
import { HardDrive, Plus, Trash2, RefreshCw } from 'lucide-react';

interface Account {
  id: string;
  email: string;
  displayName: string;
  provider: string;
}

export default function Settings() {
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [connecting, setConnecting] = useState(false);

  const loadAccounts = async () => {
    try {
      const res = await api.get('/connected-accounts');
      setAccounts(res.data.accounts || []);
    } catch (err) {
      console.error(err);
    }
  };

  useEffect(() => { loadAccounts(); }, []);

  const handleConnect = async () => {
    const apiUrl = import.meta.env.VITE_API_URL || 'http://localhost:4000';
    const win = window.open(`${apiUrl}/auth/google/connect-url`, '_blank', 'width=600,height=700,noopener');
    if (!win) { alert('Pop-up blocked. Allow pop-ups for this site.'); return; }
    const handler = (ev: MessageEvent) => {
      if (ev.data?.type === 'grid-auth-success') {
        loadAccounts();
      }
    };
    window.addEventListener('message', handler);
    setTimeout(() => { window.removeEventListener('message', handler); }, 120000);
  };

  const disconnect = async (id: string) => {
    if (!confirm('Disconnect this Drive account?')) return;
    await api.delete(`/connected-accounts/${id}`);
    await loadAccounts();
  };

  return (
    <div className="p-6 max-w-4xl mx-auto">
      <h2 className="text-2xl font-bold text-gray-900 mb-6">Settings</h2>

      <div className="bg-white border border-gray-200 rounded-xl p-6 mb-6">
        <h3 className="text-lg font-semibold text-gray-900 mb-4 flex items-center gap-2">
          <HardDrive className="w-5 h-5 text-brand-600" /> Connected Drives
        </h3>
        <div className="space-y-3">
          {accounts.map(acc => (
            <div key={acc.id} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
              <div>
                <div className="font-medium text-gray-900">{acc.displayName || acc.email}</div>
                <div className="text-sm text-gray-500">{acc.email}</div>
              </div>
              <button
                onClick={() => disconnect(acc.id)}
                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          ))}
          {accounts.length === 0 && <div className="text-gray-500 text-sm">No Drive accounts connected yet.</div>}
        </div>
        <button
          onClick={handleConnect}
          disabled={connecting}
          className="mt-4 flex items-center gap-2 px-4 py-2 bg-brand-600 text-white rounded-lg hover:bg-brand-700 transition text-sm"
        >
          <Plus className="w-4 h-4" /> Connect Google Drive
        </button>
      </div>
    </div>
  );
}
