import React, { useEffect, useState, useRef } from 'react';
import { api } from '../api';
import { useAuth } from '../store/AuthContext';
import { Upload, RefreshCw, HardDrive, Trash2, FileText, Image, Film, Music, FolderOpen } from 'lucide-react';

interface File {
  id: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  webViewLink?: string;
  createdAt: string;
  updatedAt: string;
}

export default function Dashboard() {
  const { user, logout } = useAuth();
  const [files, setFiles] = useState<File[]>([]);
  const [accountId, setAccountId] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploadProgress, setUploadProgress] = useState<any[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const loadFiles = async () => {
    setLoading(true);
    try {
      const res = await api.get('/files', { params: { accountId: accountId || undefined } });
      if (!accountId && res.data.defaultAccountId) setAccountId(res.data.defaultAccountId);
      setFiles(res.data.files || []);
    } catch (err) {
      console.error(err);
    }
    setLoading(false);
  };

  useEffect(() => {
    loadFiles();
  }, []);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    let targetAccountId = accountId;
    if (!targetAccountId) {
      const res = await api.get('/files');
      targetAccountId = res.data.defaultAccountId;
      setAccountId(targetAccountId);
    }

    const formData = new FormData();
    formData.append('file', file);
    formData.append('accountId', targetAccountId);
    formData.append('fileName', file.name);
    formData.append('mimeType', file.type);
    formData.append('sizeBytes', String(file.size));

    const uploadId = Date.now();
    setUploadProgress(prev => [...prev, { id: uploadId, name: file.name, progress: 0 }]);

    try {
      await api.post('/uploads', formData, {
        onUploadProgress: (ev) => {
          if (ev.total) {
            const pct = Math.round((ev.loaded / ev.total) * 100);
            setUploadProgress(prev => prev.map(u => u.id === uploadId ? { ...u, progress: pct } : u));
          }
        }
      });
      setUploadProgress(prev => prev.map(u => u.id === uploadId ? { ...u, progress: 100 } : u));
      await loadFiles();
      setTimeout(() => setUploadProgress(prev => prev.filter(u => u.id !== uploadId)), 1500);
    } catch (err) {
      console.error(err);
      setUploadProgress(prev => prev.filter(u => u.id !== uploadId));
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSync = async () => {
    await api.post('/files/sync-google');
    await loadFiles();
  };

  const getFileIcon = (mimeType: string) => {
    if (mimeType.startsWith('image/')) return <Image className="w-8 h-8 text-purple-500" />;
    if (mimeType.startsWith('video/')) return <Film className="w-8 h-8 text-pink-500" />;
    if (mimeType.startsWith('audio/')) return <Music className="w-8 h-8 text-green-500" />;
    return <FileText className="w-8 h-8 text-blue-500" />;
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const handleDelete = async (fileId: string) => {
    if (!confirm('Move to trash?')) return;
    try {
      await api.delete(`/files/${fileId}`);
      await loadFiles();
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="h-screen flex flex-col bg-gray-50">
      <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <HardDrive className="w-6 h-6 text-brand-600" />
          <h1 className="text-xl font-bold text-gray-900">Grid</h1>
        </div>
        <div className="flex items-center gap-4">
          <button
            onClick={handleSync}
            className="flex items-center gap-2 px-3 py-1.5 text-sm border border-gray-300 rounded-lg hover:bg-gray-50 transition"
          >
            <RefreshCw className="w-4 h-4" /> Sync Drive
          </button>
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 px-3 py-1.5 text-sm bg-brand-600 text-white rounded-lg hover:bg-brand-700 transition"
          >
            <Upload className="w-4 h-4" /> Upload
          </button>
          <input ref={fileInputRef} type="file" onChange={handleUpload} className="hidden" />
          <button onClick={logout} className="text-sm text-gray-600 hover:text-gray-900">
            Logout
          </button>
        </div>
      </header>

      <div className="flex-1 overflow-auto p-6">
        <div className="flex items-center gap-2 mb-4">
          <FolderOpen className="w-4 h-4 text-gray-400" />
          <span className="text-sm text-gray-600">All Files</span>
        </div>

        {loading ? (
          <div className="text-center text-gray-500 py-20">Loading files...</div>
        ) : files.length === 0 ? (
          <div className="text-center text-gray-400 py-20">No files yet. Upload something to get started.</div>
        ) : (
          <div className="bg-white border border-gray-200 rounded-xl overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 border-b border-gray-200">
                <tr>
                  <th className="px-4 py-3 font-medium text-gray-600">Name</th>
                  <th className="px-4 py-3 font-medium text-gray-600 w-24">Size</th>
                  <th className="px-4 py-3 font-medium text-gray-600 w-40">Modified</th>
                  <th className="px-4 py-3 font-medium text-gray-600 w-32">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {files.map((file) => (
                  <tr key={file.id} className="hover:bg-gray-50">
                    <td className="px-4 py-3 flex items-center gap-3">
                      {getFileIcon(file.mimeType)}
                      <span className="text-gray-900 truncate max-w-xs">{file.name}</span>
                    </td>
                    <td className="px-4 py-3 text-gray-600">{formatBytes(file.sizeBytes)}</td>
                    <td className="px-4 py-3 text-gray-600">{new Date(file.updatedAt).toLocaleDateString()}</td>
                    <td className="px-4 py-3">
                      <div className="flex gap-2">
                        {file.webViewLink && (
                          <a href={file.webViewLink} target="_blank" rel="noreferrer" className="text-brand-600 hover:underline text-xs">View</a>
                        )}
                        <button onClick={() => handleDelete(file.id)} className="text-red-600 hover:text-red-700 text-xs">
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {uploadProgress.length > 0 && (
        <div className="fixed bottom-4 right-4 w-80 bg-white border border-gray-200 rounded-xl shadow-lg p-4 space-y-3">
          <h3 className="text-sm font-semibold text-gray-900">Uploads</h3>
          {uploadProgress.map(u => (
            <div key={u.id}>
              <div className="flex justify-between text-xs text-gray-600 mb-1">
                <span className="truncate max-w-[180px]">{u.name}</span>
                <span>{u.progress ?? 0}%</span>
              </div>
              <div className="w-full bg-gray-200 rounded-full h-2">
                <div
                  className="bg-brand-600 h-2 rounded-full transition-all"
                  style={{ width: `${u.progress ?? 0}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
