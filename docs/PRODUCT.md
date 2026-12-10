# Product decisions

## Attachments (shipped)
- The comment box has one **+** button: Photo, Video, File.
- Limits (server-enforced in `create_media_slot`, editable in `app_config`; the app also checks before uploading and shows a popup when a file is over the limit):
  - Photo: 10 MB, up to 4 per comment (re-encoded to JPEG, EXIF stripped)
  - Video: 50 MB and 60 s, 1 per comment
  - File: 25 MB, up to 2 per comment
- Allowed file types: PDF, Word (doc/docx), Excel (xls/xlsx), PowerPoint (ppt/pptx), TXT, CSV, ZIP, MP3, M4A, WAV. Anything executable or scriptable (exe, apk, js, html, svg…) is refused, and `media-finalize` checks the real file contents, not just the name.

## Guest owners ("Spotlight") — decided, not built yet
- **Race:** a weekly score (Mon 00:00 UTC to Sun): vote 1 pt (once per prompt), comment 3, reply 2, each upvote received 1 (max 5 per comment).
- **Eligibility:** account ≥ 7 days old, not banned, current streak ≥ 3 days, not a guest in the last 4 weeks. Streak = consecutive days with at least one vote or comment.
- **The prize:** the top eligible user gets one Spotlight: a **72-hour** window to publish **one** prompt. They get a push notification and a simple "Post your prompt" screen. No dashboard, no insights, no moderation tools.
- **Safety:** the guest's prompt publishes immediately; the real owner is notified and can hide or delete it.
- **Missed streak / missed turn:** a broken streak resets to 0 and makes the user ineligible until they rebuild 3 days. If the winner does not post within 72 h, the Spotlight expires and passes to the next-ranked eligible user. Spotlights never stack.
- Needs: notifications inbox first (stage 3), then scoring tables + weekly `pg_cron` job.
