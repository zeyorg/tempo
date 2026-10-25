-- Enforce nonblank feedback even when a client bypasses the app validator.
alter table public.not_really_feedback
  add constraint not_really_feedback_body_nonblank_check
  check (body ~ '[^[:space:]]');
