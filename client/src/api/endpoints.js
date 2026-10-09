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

const dup = (allowDuplicate) => (allowDuplicate ? { params: { allowDuplicate: 'true' } } : undefined);

export const residentsApi = {
  list: (params) => api.get('/residents', { params: clean(params) }).then((r) => r.data),
  get: (id) => api.get(`/residents/${id}`).then((r) => r.data.data),
  create: (body, { allowDuplicate } = {}) => api.post('/residents', body, dup(allowDuplicate)).then((r) => r.data.data),
  update: (id, body, { allowDuplicate } = {}) =>
    api.patch(`/residents/${id}`, body, dup(allowDuplicate)).then((r) => r.data.data),
  remove: (id) => api.delete(`/residents/${id}`),
  /** kind: "photo" | "valid-id" */
  uploadFile: (id, kind, file, onProgress) => {
    const form = new FormData();
    form.append('file', file);
    return api
      .post(`/residents/${id}/${kind}`, form, {
        onUploadProgress: (e) => onProgress?.(e.total ? Math.round((e.loaded / e.total) * 100) : 0),
      })
      .then((r) => r.data.data);
  },
  removeFile: (id, kind) => api.delete(`/residents/${id}/${kind}`).then((r) => r.data.data),
  fileBlob: (id, kind) => api.get(`/residents/${id}/${kind}`, { responseType: 'blob' }).then((r) => r.data),
};

export const householdsApi = {
  list: (params) => api.get('/households', { params: clean(params) }).then((r) => r.data),
  get: (id) => api.get(`/households/${id}`).then((r) => r.data.data),
  create: (body) => api.post('/households', body).then((r) => r.data.data),
  update: (id, body) => api.patch(`/households/${id}`, body).then((r) => r.data.data),
  remove: (id) => api.delete(`/households/${id}`),
  puroks: () => api.get('/households/puroks').then((r) => r.data.data),
  nextNumber: () => api.get('/households/next-number').then((r) => r.data.data),
  addMember: (id, body) => api.post(`/households/${id}/members`, body).then((r) => r.data.data),
  updateMember: (id, residentId, body) => api.patch(`/households/${id}/members/${residentId}`, body).then((r) => r.data.data),
  removeMember: (id, residentId) => api.delete(`/households/${id}/members/${residentId}`).then((r) => r.data.data),
  setHead: (id, residentId) => api.post(`/households/${id}/head`, { residentId }).then((r) => r.data.data),
};

export const eligibilityTypesApi = {
  list: (params) => api.get('/eligibility-types', { params: clean(params) }).then((r) => r.data.data),
  create: (body) => api.post('/eligibility-types', body).then((r) => r.data.data),
  update: (code, body) => api.patch(`/eligibility-types/${code}`, body).then((r) => r.data.data),
  runJob: () => api.post('/eligibility-types/run-job').then((r) => r.data.data),
};

export const eligibilitiesApi = {
  list: (params) => api.get('/eligibilities', { params: clean(params) }).then((r) => r.data),
  summary: (params) => api.get('/eligibilities/summary', { params: clean(params) }).then((r) => r.data.data),
  get: (id) => api.get(`/eligibilities/${id}`).then((r) => r.data.data),
  create: (body) => api.post('/eligibilities', body).then((r) => r.data.data),
  update: (id, body) => api.patch(`/eligibilities/${id}`, body).then((r) => r.data.data),
  remove: (id) => api.delete(`/eligibilities/${id}`),
  uploadDocument: (id, file) => {
    const form = new FormData();
    form.append('file', file);
    return api.post(`/eligibilities/${id}/documents`, form).then((r) => r.data.data);
  },
  removeDocument: (id, docId) => api.delete(`/eligibilities/${id}/documents/${docId}`).then((r) => r.data.data),
  documentBlob: (id, docId) =>
    api.get(`/eligibilities/${id}/documents/${docId}`, { responseType: 'blob' }).then((r) => r.data),
};

/** Reads the filename from Content-Disposition (falls back to `fallback`). */
const filenameFrom = (headers, fallback) => /filename="?([^";]+)"?/i.exec(headers?.['content-disposition'] ?? '')?.[1] ?? fallback;

export const certificatesApi = {
  list: (params) => api.get('/certificates', { params: clean(params) }).then((r) => r.data),
  get: (id) => api.get(`/certificates/${id}`).then((r) => r.data.data),
  issue: (body) => api.post('/certificates', body).then((r) => r.data.data),
  pdfBlob: (id) => api.get(`/certificates/${id}/pdf`, { responseType: 'blob' }).then((r) => r.data),
};

export const exportsApi = {
  /** dataset: residents | households | eligibilities | audit-logs | login-logs */
  download: (dataset, params) =>
    api
      .get(`/exports/${dataset}.csv`, { params: clean(params), responseType: 'blob', timeout: 300_000 })
      .then((r) => ({ blob: r.data, filename: filenameFrom(r.headers, `${dataset}.csv`) })),
};

statsApi.charts = () => api.get('/stats/charts').then((r) => r.data.data);
