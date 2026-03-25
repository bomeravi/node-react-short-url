import api from './client';

type Id = string | number;
type Data = Record<string, unknown>;

// Auth
export const authAPI = {
  register: (data: Data) => api.post('/api/auth/register', data),
  login: (data: Data) => api.post('/api/auth/login', data),
  me: () => api.get('/api/auth/me'),
  updateProfile: (data: Data) => api.put('/api/auth/profile', data),
  verifyEmail: (token: string) => api.post('/api/auth/verify-email', { token }),
  forgotPassword: (email: string) => api.post('/api/auth/forgot-password', { email }),
  resetPassword: (data: Data) => api.post('/api/auth/reset-password', data),
  setPassword: (data: Data) => api.post('/api/auth/set-password', data),
  changePassword: (data: Data) => api.post('/api/auth/change-password', data),
  providers: () => api.get('/api/auth/providers'),
  linkProvider: (provider: string) => api.post(`/api/auth/link/${provider}`),
};

// Links
export const linksAPI = {
  list: (params: Record<string, unknown>) => api.get('/api/links', { params }),
  create: (data: Data) => api.post('/api/links', data),
  get: (id: Id) => api.get(`/api/links/${id}`),
  update: (id: Id, data: Data) => api.put(`/api/links/${id}`, data),
  delete: (id: Id) => api.delete(`/api/links/${id}`),
};

// Analytics
export const analyticsAPI = {
  summary: (linkId: Id, days: number) => api.get(`/api/analytics/${linkId}/summary`, { params: { days } }),
  dashboard: (days: number) => api.get('/api/analytics/dashboard/overview', { params: { days } }),
};
