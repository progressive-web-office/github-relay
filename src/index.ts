/**
 * The relay of the GitHub device flow for Progressive Web Office (GIT-022).
 *
 * GitHub's device flow needs no secret, but its two endpoints send no CORS
 * headers, so a web page cannot call them. This Worker forwards those two
 * requests only, for one GitHub App (its client id) and the origins of the
 * application, and adds the headers that let the browser read the answer.
 * It keeps nothing: no secret, no storage, no log of what passes through.
 */

export interface Env {
  /** Client id of the GitHub App (public); requests for another app are refused. */
  CLIENT_ID: string;
  /** Origins allowed to call the relay, separated by commas. */
  ALLOWED_ORIGINS: string;
}

const GITHUB = 'https://github.com';

/** The two endpoints relayed, and the fields each may send to GitHub. */
const ROUTES: Record<string, { target: string; fields: readonly string[] }> = {
  '/device/code': { target: `${GITHUB}/login/device/code`, fields: ['client_id', 'scope'] },
  '/device/token': { target: `${GITHUB}/login/oauth/access_token`, fields: ['client_id', 'device_code', 'grant_type'] },
};

const DEVICE_GRANT = 'urn:ietf:params:oauth:grant-type:device_code';
/** A request body larger than this is refused (the real ones are a few hundred bytes). */
const MAX_BODY = 4096;

type Headers = Record<string, string>;

function json(status: number, body: unknown, headers: Headers = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { ...headers, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

/** The CORS headers for an allowed origin, or null. */
function corsFor(origin: string | null, env: Env): Headers | null {
  const allowed = env.ALLOWED_ORIGINS.split(',').map((s) => s.trim()).filter(Boolean);
  if (!origin || !allowed.includes(origin)) return null;
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Accept',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  };
}

/** The fields of a form or JSON body. */
async function fieldsOf(request: Request): Promise<Record<string, string> | null> {
  const text = await request.text();
  if (text.length > MAX_BODY) return null;
  const type = request.headers.get('Content-Type') ?? '';
  if (type.includes('application/json')) {
    try {
      const value = JSON.parse(text) as unknown;
      if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
      return Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === 'string'));
    } catch {
      return null;
    }
  }
  return Object.fromEntries(new URLSearchParams(text));
}

export async function handle(request: Request, env: Env, upstream: typeof fetch = fetch): Promise<Response> {
  const route = ROUTES[new URL(request.url).pathname];
  if (!route) return json(404, { error: 'not_found' });
  const cors = corsFor(request.headers.get('Origin'), env);
  if (!cors) return json(403, { error: 'origin_not_allowed' });
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
  if (request.method !== 'POST') return json(405, { error: 'method_not_allowed' }, { ...cors, Allow: 'POST, OPTIONS' });
  const input = await fieldsOf(request);
  if (!input) return json(400, { error: 'bad_request' }, cors);
  if (!env.CLIENT_ID || input.client_id !== env.CLIENT_ID) return json(403, { error: 'client_not_allowed' }, cors);
  if (route.fields.includes('grant_type') && input.grant_type !== DEVICE_GRANT) return json(400, { error: 'unsupported_grant_type' }, cors);
  // Only the fields of the device flow go to GitHub.
  const body = new URLSearchParams();
  for (const f of route.fields) if (input[f] !== undefined) body.set(f, input[f]);
  let answer: Response;
  try {
    answer = await upstream(route.target, {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'progressive-web-office-github-relay' },
      body,
    });
  } catch {
    return json(502, { error: 'github_unreachable' }, cors);
  }
  return new Response(await answer.text(), { status: answer.status, headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' } });
}

export default {
  fetch: (request: Request, env: Env): Promise<Response> => handle(request, env),
};
