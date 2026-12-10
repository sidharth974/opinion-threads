/** Maps Postgres exception codes raised by our RPCs/triggers (and transport errors) to user-facing copy. */
const MESSAGES: Record<string, string> = {
  not_authenticated: 'Please sign in again.',
  not_allowed: 'Your account is not allowed to do that.',
  forbidden: 'You do not have permission to do that.',
  voting_closed: 'Voting has closed for this prompt.',
  invalid_option: 'That option is not valid.',
  vote_rate_limited: 'You are changing your vote too quickly. Try again in a few seconds.',
  vote_change_limit: 'You have reached the vote-change limit for this prompt.',
  vote_required: 'Vote first to join the discussion.',
  vote_required_to_view: 'Vote to see the results.',
  comments_disabled: 'Comments are turned off right now.',
  prompt_unavailable: 'This prompt is no longer available.',
  invalid_parent: 'That comment can no longer be replied to.',
  parent_unavailable: 'That comment can no longer be replied to.',
  max_depth: 'This thread is as deep as it can go.',
  empty_comment: 'Write something first.',
  conflict: 'That comment already exists.',
  media_disabled: 'Attachments are turned off right now.',
  video_disabled: 'Video uploads are turned off right now.',
  invalid_media: 'One of the attachments is not ready. Remove it and try again.',
  too_many_attachments: 'Too many attachments.',
  invalid_mime: 'That file type is not supported.',
  unsupported_file: 'That file type is not supported.',
  file_too_large: 'That file is too large.',
  video_too_long: 'That video is too long.',
  too_many_pending: 'Too many uploads in progress. Try again shortly.',
  rate_limited: 'You are doing that too often. Try again later.',
  handle_rate_limited: 'Wait a few seconds before generating another handle.',
  cannot_upvote_own: 'You cannot upvote your own comment.',
  thread_unavailable: 'That comment is no longer available.',
  cannot_report_own: 'You cannot report your own comment.',
  not_author: 'Only the author can edit this comment.',
  not_found: 'That item no longer exists.',
  invalid_transition: 'That change is not allowed for this prompt.',
  options_locked: 'Options cannot change after publishing.',
  times_required: 'Pick at least one start time.',
  too_many_times: 'A series can have at most 60 prompts.',
  cannot_ban_self: 'You cannot ban yourself.',
  cannot_ban_owner: 'The owner cannot be banned.',
  cannot_delete_owner: 'The owner account cannot be deleted.',
};

export function errorMessage(e: unknown): string {
  const raw =
    typeof e === 'string' ? e : e && typeof e === 'object' && 'message' in e ? String((e as { message: unknown }).message) : '';
  if (!raw) return 'Something went wrong. Please try again.';
  const code = raw.split(':')[0].trim();
  if (MESSAGES[code]) return MESSAGES[code];
  if (/network request failed|failed to fetch|network error/i.test(raw)) return 'No connection. Check your internet and try again.';
  if (/jwt|token/i.test(raw) && /expired|invalid/i.test(raw)) return 'Your session expired. Please sign in again.';
  return 'Something went wrong. Please try again.';
}
