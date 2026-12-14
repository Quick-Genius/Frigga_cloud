import axios from 'axios';

export function resolveApiBaseUrl(env = import.meta.env) {
  const explicitApiUrl = env?.VITE_API_URL?.trim();
  const backendUrl = env?.VITE_BACKEND_URL?.trim();

  let selected;
  if (explicitApiUrl && explicitApiUrl !== '/api') {
    selected = explicitApiUrl;
  } else if (explicitApiUrl === '/api' && env?.DEV) {
    selected = '/api';
  } else {
    selected = backendUrl || explicitApiUrl || '/api';
  }

  return selected.replace(/\/+$/, '') || '/api';
}

export const API_BASE_URL = resolveApiBaseUrl();

export const TOKEN_STORAGE_KEY = 'expirywatch_token';

export const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  if (config.skipAuth) {
    return config;
  }
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token && !config.headers?.Authorization && !config.headers?.['X-API-Key']) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function extractErrorMessage(err, fallback = 'Something went wrong') {
  const data = err?.response?.data;
  if (data?.error?.details?.length) {
    return data.error.details.map((d) => d.message).join(', ');
  }
  if (data?.error?.message) {
    return data.error.message;
  }
  return err?.message || fallback;
}
