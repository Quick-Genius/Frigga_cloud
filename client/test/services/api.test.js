import { describe, expect, it } from 'vitest';
import { resolveApiBaseUrl } from '../../src/services/api.js';

describe('resolveApiBaseUrl', () => {
  it('uses /api proxy in Vite dev when VITE_API_URL=/api', () => {
    expect(
      resolveApiBaseUrl({
        DEV: true,
        VITE_BACKEND_URL: 'http://localhost:5001',
        VITE_API_URL: '/api',
      })
    ).toBe('/api');
  });

  it('uses VITE_BACKEND_URL directly in production builds even when VITE_API_URL=/api', () => {
    expect(
      resolveApiBaseUrl({
        DEV: false,
        VITE_BACKEND_URL: 'https://api.expirywatch.dev/',
        VITE_API_URL: '/api',
      })
    ).toBe('https://api.expirywatch.dev');
  });

  it('uses VITE_BACKEND_URL directly when VITE_API_URL is omitted', () => {
    expect(
      resolveApiBaseUrl({
        DEV: true,
        VITE_BACKEND_URL: 'http://localhost:5002/',
      })
    ).toBe('http://localhost:5002');
  });

  it('honors an explicit VITE_API_URL over VITE_BACKEND_URL', () => {
    expect(
      resolveApiBaseUrl({
        DEV: true,
        VITE_BACKEND_URL: 'http://localhost:5001',
        VITE_API_URL: 'https://override.example.com/',
      })
    ).toBe('https://override.example.com');
  });
});
