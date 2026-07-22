import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { login as apiLogin, register as apiRegister, getMe } from '../api';

interface User {
  id: string;
  email: string;
  name: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<void>;
  register: (email: string, password: string, name?: string) => Promise<void>;
  googleSignIn: (user: User, accessToken: string, refreshToken: string) => void;
  logout: () => void;
}

const AuthContext = createContext<AuthContextType | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(localStorage.getItem('grid_access_token'));
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      const savedToken = localStorage.getItem('grid_access_token');
      if (savedToken) {
        setToken(savedToken);
        try {
          const me = await getMe();
          setUser(me);
        } catch {
          localStorage.removeItem('grid_access_token');
          localStorage.removeItem('grid_refresh_token');
          setToken(null);
        }
      }
      setLoading(false);
    };
    init();
  }, []);

  const login = async (email: string, password: string) => {
    const data = await apiLogin(email, password);
    localStorage.setItem('grid_access_token', data.accessToken);
    localStorage.setItem('grid_refresh_token', data.refreshToken);
    setToken(data.accessToken);
    setUser(data.user);
  };

  const register = async (email: string, password: string, name?: string) => {
    const data = await apiRegister(email, password, name);
    localStorage.setItem('grid_access_token', data.accessToken);
    localStorage.setItem('grid_refresh_token', data.refreshToken);
    setToken(data.accessToken);
    setUser(data.user);
  };

  const googleSignIn = (user: User, accessToken: string, refreshToken: string) => {
    localStorage.setItem('grid_access_token', accessToken);
    localStorage.setItem('grid_refresh_token', refreshToken);
    setToken(accessToken);
    setUser(user);
  };

  const logout = () => {
    localStorage.removeItem('grid_access_token');
    localStorage.removeItem('grid_refresh_token');
    setToken(null);
    setUser(null);
  };

  return (
    <AuthContext.Provider value={{ user, token, loading, login, register, googleSignIn, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
