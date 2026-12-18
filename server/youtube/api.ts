// YouTube Data API v3 driver: the only code that talks to YouTube's REST endpoints.
//   insertVideo   resumable upload: POST metadata -> session URL, PUT the MP4
//   setThumbnail  POST the PNG
//   insertCaption POST metadata + SRT as multipart/related
// `http` is injected so tests run offline with a fake fetch.

import type { UploadKit } from '../../src/engine/uploadKit.ts';

const UPLOAD_ROOT = 'https://www.googleapis.com/upload/youtube/v3';
// YouTube's "Education" video category.
const EDUCATION_CATEGORY = '27';
const PRIVATE = 'private';
const MP4 = 'video/mp4';
const PNG = 'image/png';
const JSON_TYPE = 'application/json; charset=UTF-8';

export interface VideoDraft { kit: UploadKit; publishAt: Date; language: string }

export type VideoBody = ReturnType<typeof videoBody>;

// Metadata for videos.insert. A private video with publishAt goes public at that time.
export function videoBody({ kit, publishAt, language }: VideoDraft) {
  return {
    snippet: {
      title: kit.title, description: kit.description, tags: kit.tags,
      categoryId: EDUCATION_CATEGORY, defaultLanguage: language, defaultAudioLanguage: language,
    },
    status: { privacyStatus: PRIVATE, publishAt: publishAt.toISOString(), selfDeclaredMadeForKids: false },
  };
}

// Google's error JSON -> "YouTube 403: <message>".
async function failure(response: Response): Promise<Error> {
  const body = await response.json().catch(() => ({})) as { error?: { message?: string } };
  return new Error(`YouTube ${response.status}: ${body.error?.message ?? response.statusText}`);
}

// One multipart/related body: JSON metadata part, then the file part.
function multipart(meta: object, file: string, boundary: string): string {
  return [
    `--${boundary}`, `Content-Type: ${JSON_TYPE}`, '', JSON.stringify(meta),
    `--${boundary}`, 'Content-Type: application/octet-stream', '', file,
    `--${boundary}--`, '',
  ].join('\r\n');
}

export function youtubeApi(http: typeof fetch, token: string) {
  const auth = { Authorization: `Bearer ${token}` };

  async function insertVideo(body: VideoBody, mp4: Uint8Array): Promise<string> {
    // Step 1: send metadata, get the upload session URL.
    const params = new URLSearchParams({ uploadType: 'resumable', part: 'snippet,status' });
    const start = await http(`${UPLOAD_ROOT}/videos?${params}`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': JSON_TYPE, 'X-Upload-Content-Length': String(mp4.length), 'X-Upload-Content-Type': MP4 },
      body: JSON.stringify(body),
    });
    if (!start.ok) { throw await failure(start); }
    const session = start.headers.get('Location');
    if (!session) { throw new Error('YouTube did not return an upload session'); }

    // Step 2: send the bytes.
    const done = await http(session, { method: 'PUT', headers: { ...auth, 'Content-Type': MP4 }, body: mp4 });
    if (!done.ok) { throw await failure(done); }
    return (await done.json() as { id: string }).id;
  }

  async function setThumbnail(videoId: string, png: Uint8Array): Promise<void> {
    const params = new URLSearchParams({ videoId, uploadType: 'media' });
    const response = await http(`${UPLOAD_ROOT}/thumbnails/set?${params}`, {
      method: 'POST', headers: { ...auth, 'Content-Type': PNG }, body: png,
    });
    if (!response.ok) { throw await failure(response); }
  }

  async function insertCaption(videoId: string, srt: string, language: string): Promise<void> {
    const boundary = `studio-${crypto.randomUUID()}`;
    const meta = { snippet: { videoId, language, name: '', isDraft: false } };
    const params = new URLSearchParams({ uploadType: 'multipart', part: 'snippet' });
    const response = await http(`${UPLOAD_ROOT}/captions?${params}`, {
      method: 'POST',
      headers: { ...auth, 'Content-Type': `multipart/related; boundary=${boundary}` },
      body: multipart(meta, srt, boundary),
    });
    if (!response.ok) { throw await failure(response); }
  }

  return { insertVideo, setThumbnail, insertCaption };
}
