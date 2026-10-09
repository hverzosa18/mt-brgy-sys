import axios from 'axios';

/**
 * Access token lives in memory only (spec §12.8); the refresh token is an
 * httpOnly cookie scoped to /api/auth that JavaScript never sees.
 */
let accessToken = null;
export const tokenStore = {
  get: () => accessToken,
  set: (token) => {
    accessToken = token;
  },
  clear: () => {
    accessToken = null;
  },
};

let onSessionExpired = () => {};
export const setSessionExpiredHandler = (fn) => {
  onSessionExpired = fn;
};

const baseConfig = { baseURL: '/api', withCredentials: true, timeout: 30_000 };

/** For /auth endpoints: no auth header, no retry loop. */
export const authHttp = axios.create(baseConfig);

/** For everything else. */
export const api = axios.create(baseConfig);

// One refresh in flight at a time — concurrent 401s (and React StrictMode's
// double effects) share it instead of racing to rotate the same cookie.
let refreshPromise = null;
export function refreshSession() {
  if (!refreshPromise) {
    refreshPromise = authHttp
      .post('/auth/refresh')
      .then((res) => {
        tokenStore.set(res.data.accessToken);
        return res.data;
      })
      .finally(() => {
        setTimeout(() => {
          refreshPromise = null;
        }, 0);
      });
  }
  return refreshPromise;
}

api.interceptors.request.use((config) => {
  const token = tokenStore.get();
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

api.interceptors.response.use(
  (res) => res,
  async (error) => {
    const original = error.config;
    if (error.response?.status === 401 && original && !original._retry) {
      original._retry = true;
      try {
        await refreshSession();
        return api(original);
      } catch (refreshError) {
        tokenStore.clear();
        onSessionExpired();
        return Promise.reject(refreshError);
      }
    }
    return Promise.reject(error);
  }
);

/** Human-readable message from an API error. */
export function getErrorMessage(error, fallback = 'Something went wrong') {
  const data = error?.response?.data;
  if (data?.errors?.length) return data.errors.map((e) => e.message).join(' · ');
  return data?.message || error?.message || fallback;
}

/** Map server-side Zod issues onto react-hook-form fields. Returns true if any were applied. */
export function applyServerErrors(error, setError) {
  const issues = error?.response?.data?.errors;
  if (!Array.isArray(issues)) return false;
  let applied = false;
  for (const issue of issues) {
    if (issue.path) {
      setError(issue.path, { type: 'server', message: issue.message });
      applied = true;
    }
  }
  return applied;
}
