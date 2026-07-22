import axios from 'axios';

export const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:4000',
  headers: { 'Content-Type': 'application/json' }
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('grid_access_token');
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && !original._retry) {
      original._retry = true;
      const refreshToken = localStorage.getItem('grid_refresh_token');
      if (refreshToken) {
        try {
          const res = await axios.post(`${import.meta.env.VITE_API_URL || 'http://localhost:4000'}/auth/refresh`, { refreshToken });
          localStorage.setItem('grid_access_token', res.data.accessToken);
          original.headers.Authorization = `Bearer ${res.data.accessToken}`;
          return axios(original);
        } catch {
          localStorage.removeItem('grid_access_token');
          localStorage.removeItem('grid_refresh_token');
        }
      }
    }
    return Promise.reject(error);
  }
);

export const login = async (email: string, password: string) => {
  const res = await api.post('/auth/login', { email, password });
  return res.data;
};

export const register = async (email: string, password: string, name?: string) => {
  const res = await api.post('/auth/register', { email, password, name });
  return res.data;
};

export const getMe = async () => {
  const res = await api.get('/auth/me');
  return res.data.user;
};
