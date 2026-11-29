import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  APP_SERVER_URL_STORAGE_KEY,
  clearCustomAppServerUrl,
  getConfiguredAppServerUrl,
  getCustomAppServerUrl,
  saveCustomAppServerUrl,
  validateAppServerUrl,
  probeAppServerUrl,
} from '../appServerUrl';

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear() {
      map.clear();
    },
    getItem(key: string) {
      return map.has(key) ? map.get(key)! : null;
    },
    key(index: number) {
      return Array.from(map.keys())[index] ?? null;
    },
    removeItem(key: string) {
      map.delete(key);
    },
    setItem(key: string, value: string) {
      map.set(key, String(value));
    },
  };
}

describe('appServerUrl', () => {
  let memoryStorage: Storage;

  beforeEach(() => {
    memoryStorage = createMemoryStorage();
    vi.stubGlobal('localStorage', memoryStorage);
  });

  afterEach(() => {
    clearCustomAppServerUrl();
    vi.unstubAllGlobals();
  });

  it('validates and normalizes valid HTTPS URLs and bare hostnames', () => {
    expect(validateAppServerUrl('https://ais-pre-abc.us-east1.run.app/foo?bar=1')).toEqual({
      ok: true,
      url: 'https://ais-pre-abc.us-east1.run.app',
    });
    expect(validateAppServerUrl('ais-pre-abc.us-east1.run.app/')).toEqual({
      ok: true,
      url: 'https://ais-pre-abc.us-east1.run.app',
    });
    expect(validateAppServerUrl('http://localhost:3000/')).toEqual({
      ok: true,
      url: 'http://localhost:3000',
    });
  });

  it('rejects insecure remote HTTP, empty strings, and dangerous schemes', () => {
    expect(validateAppServerUrl('').ok).toBe(false);
    expect(validateAppServerUrl('http://example.com').ok).toBe(false);
    expect(validateAppServerUrl('javascript:alert(1)').ok).toBe(false);
    expect(validateAppServerUrl('data:text/html,hi').ok).toBe(false);
  });

  it('saves, reads, and clears custom server URL in localStorage', () => {
    expect(getCustomAppServerUrl()).toBe('');
    const saved = saveCustomAppServerUrl('https://meu-app.run.app/caminho');
    expect(saved).toEqual({ ok: true, url: 'https://meu-app.run.app' });
    expect(memoryStorage.getItem(APP_SERVER_URL_STORAGE_KEY)).toBe('https://meu-app.run.app');
    expect(getConfiguredAppServerUrl()).toBe('https://meu-app.run.app');
    clearCustomAppServerUrl();
    expect(getCustomAppServerUrl()).toBe('');
  });

  it('detects full server, static web host, 404, and unreachable endpoints in probeAppServerUrl', async () => {
    const fullFetch = vi.fn(
      async () =>
        new Response('{"ok":true}', {
          status: 200,
          headers: { 'content-type': 'application/json' },
        })
    ) as unknown as typeof fetch;
    const full = await probeAppServerUrl('https://meu-app.run.app', fullFetch);
    expect(full.ok).toBe(true);
    expect(full.mode).toBe('full');

    const staticFetch = vi.fn(async (input: RequestInfo | URL) => {
      if (String(input).endsWith('/api/health')) {
        return new Response('Not Found', { status: 404 });
      }
      return new Response('<html></html>', { status: 200 });
    }) as unknown as typeof fetch;
    const webOnly = await probeAppServerUrl('https://meu-site.web.app', staticFetch);
    expect(webOnly.ok).toBe(true);
    expect(webOnly.mode).toBe('web_only');

    const notFoundFetch = vi.fn(async () => new Response('Not Found', { status: 404 })) as unknown as typeof fetch;
    const notFound = await probeAppServerUrl('https://nao-publicado.run.app', notFoundFetch);
    expect(notFound.ok).toBe(false);
    expect(notFound.mode).toBe('not_found');

    const errFetch = vi.fn(async () => {
      throw new Error('Network error');
    }) as unknown as typeof fetch;
    const unreachable = await probeAppServerUrl('https://offline.run.app', errFetch);
    expect(unreachable.ok).toBe(false);
    expect(unreachable.mode).toBe('unreachable');
  });
});

