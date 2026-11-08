-- TEM-316: offline sign-out releases its Live Activity row after reconnect.
-- The device mints a random key per activity and stores only its SHA-256 hash
-- here. release-live-activity-push matches activity_id + device_id + this hash
-- to turn the row off without an account session. Rows from older app builds
-- keep null, and offline sign-out stays refused for them.
alter table public.live_activity_push_tokens
  add column release_key_hash text;
