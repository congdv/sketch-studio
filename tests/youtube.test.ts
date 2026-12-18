import { test } from 'node:test';
import assert from 'node:assert/strict';
import { videoBody, youtubeApi } from '../server/youtube/api.ts';
import { accessToken, authUrl } from '../server/youtube/oauth.ts';

interface Call { url: string; method: string; headers: Record<string, string>; body: string }

// A fake fetch: records each request and answers from a list, in order.
function fakeFetch(replies: Response[]) {
  const calls: Call[] = [];
  const http = (async (url: string | URL, init: RequestInit = {}) => {
    const body = init.body instanceof Uint8Array ? new TextDecoder().decode(init.body) : String(init.body ?? '');
    calls.push({ url: String(url), method: init.method ?? 'GET', headers: init.headers as Record<string, string>, body });
    const reply = replies.shift();
    if (!reply) { throw new Error('unexpected request'); }
    return reply;
  }) as typeof fetch;
  return { http, calls };
}

const json = (value: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(value), { status, headers: { 'Content-Type': 'application/json', ...headers } });

const KIT = { title: 'Why Canada Has 2 Languages 🇨🇦', description: 'Why?\n#shorts', tags: ['canada', 'history'] };
const AT = new Date('2026-12-05T14:00:00Z');

test('video is private, scheduled, Education and not for kids', () => {
  const body = videoBody({ kit: KIT, publishAt: AT, language: 'en' });
  assert.deepEqual(body.status, { privacyStatus: 'private', publishAt: '2026-12-05T14:00:00.000Z', selfDeclaredMadeForKids: false });
  assert.equal(body.snippet.categoryId, '27');
  assert.equal(body.snippet.defaultAudioLanguage, 'en');
  assert.deepEqual(body.snippet.tags, ['canada', 'history']);
});

test('video uploads in two steps: start a session, then send the bytes', async () => {
  const session = 'https://upload.example/session-1';
  const { http, calls } = fakeFetch([
    new Response(null, { status: 200, headers: { Location: session } }),
    json({ id: 'abc123', status: { uploadStatus: 'uploaded', privacyStatus: 'private' } }),
  ]);
  const body = videoBody({ kit: KIT, publishAt: AT, language: 'en' });
  const id = await youtubeApi(http, 'token-1').insertVideo(body, new TextEncoder().encode('MP4'));

  assert.equal(id, 'abc123');
  assert.match(calls[0].url, /upload\/youtube\/v3\/videos\?uploadType=resumable&part=snippet%2Cstatus/);
  assert.equal(calls[0].headers.Authorization, 'Bearer token-1');
  assert.equal(calls[0].headers['X-Upload-Content-Length'], '3');
  assert.equal(JSON.parse(calls[0].body).status.publishAt, '2026-12-05T14:00:00.000Z');
  assert.equal(calls[1].url, session);
  assert.equal(calls[1].method, 'PUT');
  assert.equal(calls[1].body, 'MP4');
});

test('Google errors come back readable', async () => {
  const { http } = fakeFetch([json({ error: { message: 'The request cannot be completed because you have exceeded your quota.' } }, 403)]);
  await assert.rejects(youtubeApi(http, 't').insertVideo(videoBody({ kit: KIT, publishAt: AT, language: 'en' }), new Uint8Array()), /403.*exceeded your quota/);
});

test('captions go up as one multipart request tied to the video', async () => {
  const { http, calls } = fakeFetch([json({ id: 'cap1' })]);
  await youtubeApi(http, 't').insertCaption('abc123', '1\n00:00:00,000 --> 00:00:01,000\nHi\n', 'en');

  assert.match(calls[0].url, /upload\/youtube\/v3\/captions\?uploadType=multipart&part=snippet/);
  assert.match(calls[0].headers['Content-Type'], /^multipart\/related; boundary=/);
  assert.match(calls[0].body, /"videoId":"abc123"/);
  assert.match(calls[0].body, /00:00:00,000 --> 00:00:01,000\nHi/);
});

test('thumbnail is sent as the PNG itself', async () => {
  const { http, calls } = fakeFetch([json({ items: [] })]);
  await youtubeApi(http, 't').setThumbnail('abc123', new TextEncoder().encode('PNG'));
  assert.match(calls[0].url, /thumbnails\/set\?videoId=abc123&uploadType=media/);
  assert.equal(calls[0].headers['Content-Type'], 'image/png');
});

test('sign-in link asks for offline access with PKCE', () => {
  const url = new URL(authUrl({ id: 'client-1', secret: 's' }, 'http://127.0.0.1:5000', 'challenge-1', 'state-1'));
  assert.equal(url.searchParams.get('client_id'), 'client-1');
  assert.equal(url.searchParams.get('access_type'), 'offline');
  assert.equal(url.searchParams.get('code_challenge'), 'challenge-1');
  assert.equal(url.searchParams.get('code_challenge_method'), 'S256');
  assert.match(url.searchParams.get('scope') ?? '', /youtube\.upload/);
  assert.match(url.searchParams.get('scope') ?? '', /youtube\.force-ssl/);
});

test('refresh token buys an access token; a revoked one says to sign in again', async () => {
  const ok = fakeFetch([json({ access_token: 'access-1', expires_in: 3599 })]);
  assert.equal(await accessToken(ok.http, { id: 'c', secret: 's' }, 'refresh-1'), 'access-1');
  assert.match(ok.calls[0].body, /grant_type=refresh_token/);
  assert.match(ok.calls[0].body, /refresh_token=refresh-1/);

  const revoked = fakeFetch([json({ error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }, 400)]);
  await assert.rejects(accessToken(revoked.http, { id: 'c', secret: 's' }, 'old'), /youtube-login/);
});
