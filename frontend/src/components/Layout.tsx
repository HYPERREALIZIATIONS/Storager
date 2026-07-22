import React from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { HardDrive, Settings, FolderOpen } from 'lucide-react';
import { useAuth } from '../store/AuthContext';

export default function Layout() {
  const { user } = useAuth();

  return (
    <div className="h-screen flex flex-col">
      <header className="bg-white border-b border-gray-200 px-6 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <HardDrive className="w-6 h-6 text-brand-600" />
          <span className="text-xl font-bold text-gray-900">Grid</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-600">{user?.name || user?.email}</span>
          <NavLink to="/settings" className={({ isActive }) => `p-2 rounded-lg transition ${isActive ? 'bg-brand-50 text-brand-600' : 'text-gray-600 hover:bg-gray-100'}`}>
            <Settings className="w-5 h-5" />
          </NavLink>
          <NavLink to="/" className={({ isActive }) => `p-2 rounded-lg transition ${isActive ? 'bg-brand-50 text-brand-600' : 'text-gray-600 hover:bg-gray-100'}`}>
            <FolderOpen className="w-5 h-5" />
          </NavLink>
        </div>
      </header>
      <main className="flex-1 overflow-auto">
        <Outlet />
      </main>
    </div>
  );
}
