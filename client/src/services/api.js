import axios from 'axios';

const BASE_URL = import.meta.env.VITE_API_URL || '/api';

export const TOKEN_STORAGE_KEY = 'expirywatch_token';

let tokenGetter = null;

export function setTokenGetter(fn) {
  tokenGetter = fn;
}

export const api = axios.create({
  baseURL: BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(async (config) => {
  let token = null;
  if (typeof tokenGetter === 'function') {
    try {
      token = await tokenGetter();
    } catch {
      token = null;
    }
  }
  if (!token) {
    token = localStorage.getItem(TOKEN_STORAGE_KEY);
  }
  if (token) {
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
