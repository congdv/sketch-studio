# Scheduled YouTube upload

`npm run studio -- upload <project> --at "<time>"` sends a `publish-video` kit to YouTube as a **private** Short that goes public at `--at`.

```
.studio-media/publishing/<slug>/
  upload.md      ## Title / ## Description / ## Tags code blocks
  <slug>.mp4     current export (refused if the project is newer)
  thumbnail.png  optional, under 2 MB
  captions.srt   optional
        │
        ▼  YouTube Data API v3
  private video, category Education, not made for kids, publishAt = --at
  then thumbnail, then captions
```

It's a Short because the export is vertical 1080×1920 and under 3 minutes. The API has no Shorts flag.

## One-time setup

1. Go to [console.cloud.google.com](https://console.cloud.google.com) and create a project.
2. **APIs & Services → Library**: enable **YouTube Data API v3**.
3. **OAuth consent screen**: choose External. Add yourself as a test user, with the Google account that owns the channel.
4. **Credentials → Create credentials → OAuth client ID → Desktop app**.
5. Put the ID and secret in `.env.local`:

   ```sh
   YOUTUBE_CLIENT_ID=…apps.googleusercontent.com
   YOUTUBE_CLIENT_SECRET=…
   ```

6. Sign in, then pick the channel:

   ```sh
   npm run studio -- youtube-login
   ```

   The refresh token is saved in `.studio-media/youtube-token.json` (gitignored, readable only by you).

## Limits to know

- **Audit.** Until Google audits your Cloud project, every API upload is locked to private and can't be made public, even from YouTube Studio. `publishAt` does nothing. Request the audit with the [YouTube API Services audit form](https://support.google.com/youtube/contact/yt_api_form). Until it's approved, use the CLI only for test videos, and schedule real ones from YouTube Studio.
- **Testing mode.** While the consent screen is in Testing, sign-in expires after 7 days. When that happens, run `youtube-login` again. Publishing the consent screen removes this limit.
- **Quota.** Default 10,000 units/day. Uploads are the most expensive call; check costs in Google's [quota calculator](https://developers.google.com/youtube/v3/determine_quota_cost).
- **Thumbnail.** Needs a phone-verified channel. It's unverified whether an API thumbnail shows in the Shorts feed, so check the video in YouTube Studio.
- **Still by hand:** pinned comment, Related Short, playlist, location.

## Use

```sh
npm run studio -- upload <project> --at "2026-12-05 09:00" --dry-run   # check, send nothing
npm run studio -- upload <project> --at "2026-12-05 09:00"             # asks before uploading
```

`--at` is your computer's time zone unless it ends in `Z` or `±HH:MM`. It must be at least 15 minutes ahead. `--lang` sets the video and captions language (default `en`).
