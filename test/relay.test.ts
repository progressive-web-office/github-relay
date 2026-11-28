import { describe, expect, it, vi } from 'vitest';
import { handle, type Env } from '../src/index';

const ENV: Env = { CLIENT_ID: 'Iv23liAPP', ALLOWED_ORIGINS: 'https://progressive-web-office.github.io, http://localhost:4173' };
const ORIGIN = 'https://progressive-web-office.github.io';

const post = (path: string, body: Record<string, string>, origin = ORIGIN, type = 'application/x-www-form-urlencoded'): Request =>
  new Request(`https://relay.example${path}`, {
    method: 'POST',
    headers: { Origin: origin, 'Content-Type': type },
    body: type.includes('json') ? JSON.stringify(body) : new URLSearchParams(body).toString(),
  });

const github = (status = 200, body: unknown = { ok: true }) => vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } }));

describe('GIT-022 relay of the GitHub device flow', () => {
  it('forwards the request of a code, with the CORS headers of the origin', async () => {
    const upstream = github(200, { device_code: 'dc', user_code: 'ABCD-1234', verification_uri: 'https://github.com/login/device', interval: 5, expires_in: 900 });
    const r = await handle(post('/device/code', { client_id: 'Iv23liAPP', scope: '' }), ENV, upstream);
    expect(r.status).toBe(200);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
    expect(r.headers.get('Cache-Control')).toBe('no-store');
    expect(await r.json()).toMatchObject({ user_code: 'ABCD-1234' });
    const [url, init] = upstream.mock.calls[0]!;
    expect(url).toBe('https://github.com/login/device/code');
    expect(new Headers(init!.headers).get('Accept')).toBe('application/json');
    expect(String(init!.body)).toBe('client_id=Iv23liAPP&scope=');
  });

  it('forwards the polling for the token, JSON accepted, with only the fields of the device flow', async () => {
    const upstream = github(200, { access_token: 'ghu_x', token_type: 'bearer' });
    const r = await handle(post('/device/token', { client_id: 'Iv23liAPP', device_code: 'dc', grant_type: 'urn:ietf:params:oauth:grant-type:device_code', client_secret: 'never', extra: 'x' }, ORIGIN, 'application/json'), ENV, upstream);
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ access_token: 'ghu_x', token_type: 'bearer' });
    const [url, init] = upstream.mock.calls[0]!;
    expect(url).toBe('https://github.com/login/oauth/access_token');
    expect(String(init!.body)).toBe('client_id=Iv23liAPP&device_code=dc&grant_type=urn%3Aietf%3Aparams%3Aoauth%3Agrant-type%3Adevice_code');
  });

  it('answers the preflight of an allowed origin', async () => {
    const r = await handle(new Request('https://relay.example/device/token', { method: 'OPTIONS', headers: { Origin: 'http://localhost:4173' } }), ENV, github());
    expect(r.status).toBe(204);
    expect(r.headers.get('Access-Control-Allow-Origin')).toBe('http://localhost:4173');
    expect(r.headers.get('Access-Control-Allow-Methods')).toBe('POST, OPTIONS');
  });

  it('refuses other origins, other apps, other grants, other paths and methods, and large bodies', async () => {
    const upstream = github();
    expect((await handle(post('/device/code', { client_id: 'Iv23liAPP' }, 'https://evil.example'), ENV, upstream)).status).toBe(403);
    expect((await handle(post('/device/code', { client_id: 'another' }), ENV, upstream)).status).toBe(403);
    expect((await handle(post('/device/token', { client_id: 'Iv23liAPP', grant_type: 'refresh_token', refresh_token: 'r' }), ENV, upstream)).status).toBe(400);
    expect((await handle(post('/login/oauth/authorize', { client_id: 'Iv23liAPP' }), ENV, upstream)).status).toBe(404);
    expect((await handle(new Request('https://relay.example/device/code', { headers: { Origin: ORIGIN } }), ENV, upstream)).status).toBe(405);
    expect((await handle(post('/device/code', { client_id: 'Iv23liAPP', scope: 'x'.repeat(5000) }), ENV, upstream)).status).toBe(400);
    expect((await handle(post('/device/code', { client_id: '' }), { ...ENV, CLIENT_ID: '' }, upstream)).status).toBe(403);
    expect(upstream).not.toHaveBeenCalled();
  });

  it('passes on the status of GitHub, and says when GitHub cannot be reached', async () => {
    const pending = await handle(post('/device/token', { client_id: 'Iv23liAPP', device_code: 'dc', grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }), ENV, github(200, { error: 'authorization_pending' }));
    expect(await pending.json()).toEqual({ error: 'authorization_pending' });
    const down = await handle(post('/device/code', { client_id: 'Iv23liAPP' }), ENV, vi.fn<typeof fetch>(async () => Promise.reject(new Error('offline'))));
    expect(down.status).toBe(502);
    expect(down.headers.get('Access-Control-Allow-Origin')).toBe(ORIGIN);
  });
});
