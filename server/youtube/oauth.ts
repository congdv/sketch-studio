// Google sign-in for the YouTube upload, desktop-app style:
//
//   signIn: browser -> Google consent -> http://127.0.0.1:<port>/?code=… -> refresh token
//           (saved in .studio-media/youtube-token.json, gitignored, owner-only)
//   accessToken: refresh token -> short-lived access token, before each upload
//
// PKCE + a random state guard the loopback redirect.

import { createHash, randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { MEDIA_ROOT } from '../media/process.ts';

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
// upload: videos.insert and thumbnails. force-ssl: captions.insert.
const SCOPES = ['https://www.googleapis.com/auth/youtube.upload', 'https://www.googleapis.com/auth/youtube.force-ssl'];
const TOKEN_FILE = join(MEDIA_ROOT, 'youtube-token.json');
const OWNER_ONLY = 0o600;
const SIGN_IN_TIMEOUT_MS = 5 * 60_000;
const LOOPBACK = '127.0.0.1';

export interface OAuthClient { id: string; secret: string }

// Client id and secret from .env.local.
export function oauthClient(env: NodeJS.ProcessEnv = process.env): OAuthClient {
  const id = env.YOUTUBE_CLIENT_ID;
  const secret = env.YOUTUBE_CLIENT_SECRET;
  if (!id || !secret) { throw new Error('Set YOUTUBE_CLIENT_ID and YOUTUBE_CLIENT_SECRET in .env.local (see docs/youtube-upload.md)'); }
  return { id, secret };
}

export function authUrl(client: OAuthClient, redirect: string, challenge: string, state: string): string {
  const params = new URLSearchParams({
    client_id: client.id, redirect_uri: redirect, response_type: 'code', scope: SCOPES.join(' '),
    access_type: 'offline', prompt: 'consent', code_challenge: challenge, code_challenge_method: 'S256', state,
  });
  return `${AUTH_URL}?${params}`;
}

// POST a form to Google's token endpoint.
async function tokenRequest(http: typeof fetch, form: Record<string, string>) {
  const response = await http(TOKEN_URL, {
    method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(form).toString(),
  });
  const body = await response.json().catch(() => ({})) as { access_token?: string; refresh_token?: string; error?: string; error_description?: string };
  if (response.ok) { return body; }
  if (body.error === 'invalid_grant') { throw new Error('YouTube sign-in expired or was revoked. Run: npm run studio -- youtube-login'); }
  throw new Error(`Google sign-in ${response.status}: ${body.error_description ?? body.error ?? response.statusText}`);
}

export async function accessToken(http: typeof fetch, client: OAuthClient, refreshToken: string): Promise<string> {
  const body = await tokenRequest(http, {
    client_id: client.id, client_secret: client.secret, refresh_token: refreshToken, grant_type: 'refresh_token',
  });
  if (!body.access_token) { throw new Error('Google returned no access token'); }
  return body.access_token;
}

export async function readToken(): Promise<string> {
  const text = await readFile(TOKEN_FILE, 'utf8').catch(() => '');
  const token = text ? (JSON.parse(text) as { refreshToken?: string }).refreshToken : undefined;
  if (!token) { throw new Error('Not signed in to YouTube. Run: npm run studio -- youtube-login'); }
  return token;
}

async function saveToken(refreshToken: string) {
  await writeFile(TOKEN_FILE, `${JSON.stringify({ refreshToken })}\n`, { mode: OWNER_ONLY });
}

// Local server that catches Google's redirect back: ?code=…&state=…
function listenForCode(state: string): Promise<{ redirect: string; code: Promise<string> }> {
  let finish: (code: string) => void = () => {};
  let fail: (e: Error) => void = () => {};
  const code = new Promise<string>((ok, no) => { finish = ok; fail = no; });

  const server = createServer((req, res) => {
    const url = new URL(req.url ?? '/', `http://${LOOPBACK}`);
    const value = url.searchParams.get('code');
    // Ignore stray requests such as /favicon.ico.
    if (!value && !url.searchParams.has('error')) {
      res.writeHead(404).end();
      return;
    }
    if (url.searchParams.get('state') !== state || !value) {
      res.writeHead(400).end('Sign-in failed. Close this tab and try again.');
      fail(new Error(`Google sign-in failed: ${url.searchParams.get('error') ?? 'bad response'}`));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Signed in to YouTube. You can close this tab.');
    finish(value);
  });

  // Stop listening once answered or after the timeout.
  const timer = setTimeout(() => fail(new Error('Sign-in timed out')), SIGN_IN_TIMEOUT_MS);
  void code.finally(() => { clearTimeout(timer); server.close(); }).catch(() => undefined);

  return new Promise((ready) => {
    server.listen(0, LOOPBACK, () => {
      const { port } = server.address() as { port: number };
      ready({ redirect: `http://${LOOPBACK}:${port}`, code });
    });
  });
}

// Browser sign-in; saves the refresh token.
export async function signIn(client: OAuthClient, http: typeof fetch, open: (url: string) => void): Promise<void> {
  const verifier = randomBytes(32).toString('base64url');
  const challenge = createHash('sha256').update(verifier).digest('base64url');
  const state = randomBytes(16).toString('base64url');

  const { redirect, code } = await listenForCode(state);
  open(authUrl(client, redirect, challenge, state));

  const body = await tokenRequest(http, {
    client_id: client.id, client_secret: client.secret, code: await code, code_verifier: verifier,
    grant_type: 'authorization_code', redirect_uri: redirect,
  });
  if (!body.refresh_token) { throw new Error('Google returned no refresh token. Remove the app at myaccount.google.com/permissions and sign in again.'); }
  await saveToken(body.refresh_token);
}
