import { api, authHttp } from './client';

const clean = (params = {}) =>
  Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== '' && v !== 'all'));

const crud = (path) => ({
  list: (params) => api.get(path, { params: clean(params) }).then((r) => r.data),
  get: (id) => api.get(`${path}/${id}`).then((r) => r.data.data),
  create: (body) => api.post(path, body).then((r) => r.data.data),
  update: (id, body) => api.patch(`${path}/${id}`, body).then((r) => r.data.data),
  remove: (id) => api.delete(`${path}/${id}`),
});

export const authApi = {
  login: (body) => authHttp.post('/auth/login', body).then((r) => r.data),
  logout: () => authHttp.post('/auth/logout'),
  me: () => api.get('/auth/me').then((r) => r.data.user),
};

export const provincesApi = {
  ...crud('/provinces'),
  regions: () => api.get('/provinces/regions').then((r) => r.data.data),
};
export const citiesApi = crud('/cities');
export const barangaysApi = crud('/barangays');
export const usersApi = {
  ...crud('/users'),
  unlock: (id) => api.post(`/users/${id}/unlock`).then((r) => r.data.data),
};
export const statsApi = {
  summary: () => api.get('/stats/summary').then((r) => r.data.data),
};

export const auditApi = {
  list: (params) => api.get('/audit-logs', { params: clean(params) }).then((r) => r.data),
  get: (id) => api.get(`/audit-logs/${id}`).then((r) => r.data.data),
  login: (params) => api.get('/audit-logs/login', { params: clean(params) }).then((r) => r.data),
  users: (params) => api.get('/audit-logs/users', { params: clean(params) }).then((r) => r.data),
  activity: (params) => api.get('/audit-logs/activity', { params: clean(params) }).then((r) => r.data),
};
