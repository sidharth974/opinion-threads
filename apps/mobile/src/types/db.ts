/** Hand-written to match supabase/migrations 0001–0007. Keep in sync when the schema changes. */

export type PollOption = { id: string; label: string };
export type PromptStatus = 'draft' | 'scheduled' | 'published' | 'archived';
export type MediaKind = 'image' | 'video' | 'file';
export type ThemePref = 'system' | 'dark' | 'light';

export type MediaItem = {
  id: string;
  kind: MediaKind;
  bucket: 'prompt-media' | 'thread-media';
  path: string;
  thumb_path: string | null;
  width: number | null;
  height: number | null;
  duration_ms: number | null;
  blurhash: string | null;
  /** Documents/audio only. */
  name?: string | null;
  mime?: string | null;
  size?: number | null;
};

export type Profile = {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  role: 'owner' | 'user';
  is_banned: boolean;
  is_anonymous: boolean;
  anon_handle: string;
  onboarded: boolean;
  theme_pref: ThemePref;
  push_enabled: boolean;
  show_on_leaderboard?: boolean;
  language?: 'en' | 'hi';
  followed_topics?: string[];
  gender: 'female' | 'male' | 'non_binary' | 'self_describe' | 'prefer_not' | null;
  age_range: '13_17' | '18_24' | '25_34' | '35_44' | '45_54' | '55_plus' | null;
  bio: string | null;
  interests: string[];
  avatar_emoji: string | null;
  avatar_color: string | null;
  accent_theme: string;
  created_at: string;
};

export type FeedPrompt = {
  id: string;
  title: string;
  body: string | null;
  category: string | null;
  poll_options: PollOption[];
  status: 'published' | 'archived';
  published_at: string;
  closes_at: string | null;
  is_open: boolean;
  vote_count: number;
  comment_count: number;
  my_vote: string | null;
  media: MediaItem[];
  /** Published by a Spotlight guest, not the owner. */
  is_guest?: boolean;
  /** Set when the wording was changed after publishing. */
  edited_at?: string | null;
  /** Auto-generated polls: hotlinked cover (YouTube thumbnail / Wikimedia), its credit, optional embeddable video, source link. */
  cover_url?: string | null;
  cover_credit?: string | null;
  video_id?: string | null;
  /** The video is a portrait YouTube Short (the player is sized accordingly). */
  video_short?: boolean;
  /** Blog-style background text read before voting. */
  article?: string | null;
  /** At least 10 votes and a near-even split. */
  is_heated?: boolean;
  /** Translations written with the post (currently Hindi). */
  i18n?: { hi?: { title: string; body: string | null; options: string[]; article: string | null } } | null;
  source_name?: string | null;
  source_url?: string | null;
  auto_kind?: 'daily' | 'quick' | null;
};

export type OwnerPrompt = {
  id: string;
  title: string;
  body: string | null;
  category: string | null;
  poll_options: PollOption[];
  status: PromptStatus;
  scheduled_at: string | null;
  published_at: string | null;
  closes_at: string | null;
  series_id: string | null;
  created_at: string;
  article?: string | null;
};

export type ThreadState = 'visible' | 'removed' | 'deleted';

export type ThreadRow = {
  id: string;
  prompt_id: string;
  parent_id: string | null;
  depth: number;
  state: ThreadState;
  is_hidden: boolean;
  content: string | null;
  stance_option: string | null;
  upvotes_count: number;
  created_at: string;
  edited_at: string | null;
  author_label: string | null;
  author_avatar: string | null;
  author_is_owner: boolean;
  is_mine: boolean;
  my_upvote: boolean;
  reactions: Record<string, number>;
  my_reaction: string | null;
  /** Only for non-anonymous authors. */
  author_emoji: string | null;
  author_avatar_color: string | null;
  /** Only present for the owner. */
  author_id: string | null;
  media: MediaItem[];
  gif_url?: string | null;
  gif_width?: number | null;
  gif_height?: number | null;
  /** The author argued the side they did not vote for. */
  is_steelman?: boolean;
};

export type OwnerUser = {
  id: string;
  email: string;
  display_name: string;
  avatar_url: string | null;
  anon_handle: string;
  is_anonymous: boolean;
  is_banned: boolean;
  role: 'owner' | 'user';
  created_at: string;
  comment_count: number;
  vote_count: number;
};

export type OwnerReport = {
  id: string;
  reason: string;
  details: string | null;
  status: 'open' | 'resolved';
  created_at: string;
  thread_id: string;
  thread_content: string;
  thread_hidden: boolean;
  stance_option: string | null;
  author_id: string | null;
  author_name: string | null;
  author_handle: string | null;
  author_is_anonymous: boolean | null;
  author_banned: boolean;
};

export type DashboardStats = {
  votes_today: number;
  comments_today: number;
  active_users_today: number;
  scheduled_count: number;
  published_count: number;
  open_reports: number;
  total_users: number;
};

export type PromptInsights = {
  prompt_id: string;
  title: string;
  status: PromptStatus;
  published_at: string | null;
  total_votes: number;
  comment_count: number;
  active_users: number;
  options: { id: string; label: string; votes: number; comments: number }[];
};

export type VoteDelta = { bucket: string; option_id: string; delta: number };

export type AppConfig = {
  /** Owner switch for the in-app feedback form. */
  feedback_enabled: boolean;
  comments_enabled: boolean;
  require_vote_to_comment: boolean;
  allow_user_media: boolean;
  allow_user_video: boolean;
  max_images_per_comment: number;
  max_videos_per_comment: number;
  max_image_bytes: number;
  max_video_bytes: number;
  max_video_seconds: number;
  max_file_bytes: number;
  max_files_per_comment: number;
  /** GIPHY client key; GIF button is hidden while empty. */
  gif_api_key?: string;
};

export const REPORT_REASONS = ['spam', 'harassment', 'nsfw', 'violence', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export type NotificationKind =
  | 'new_prompt'
  | 'reply'
  | 'reaction'
  | 'upvote'
  | 'spotlight_won'
  | 'spotlight_reminder'
  | 'spotlight_post'
  | 'streak'
  | 'suggestion'
  | 'system';

export type MyStreak = {
  streak: number;
  longest: number;
  active_today: boolean;
  /** Last 7 UTC days, oldest first; the last entry is today. */
  days: boolean[];
  week_score: number;
};

export type AppNotification = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  data: { prompt_id?: string; thread_id?: string; route?: string };
  read_at: string | null;
  created_at: string;
};

export type Spotlight = { id: string; status: 'active'; expires_at: string; score: number; streak: number };

export type Suggestion = {
  id: string;
  title: string;
  body: string | null;
  category: string | null;
  poll_options: PollOption[];
  status: 'pending' | 'approved' | 'rejected';
  votes_count: number;
  created_at: string;
  prompt_id: string | null;
  is_mine: boolean;
  my_vote: boolean;
  /** Owner only. */
  author_id: string | null;
  author_name: string | null;
};

export type MyStats = {
  votes: number;
  comments: number;
  minds_changed: number;
  likes_received: number;
  popular_comments: number;
  predictions: number;
  predictions_correct: number;
  streak: number;
};

export type LeaderRow = {
  rank: number;
  name: string;
  score: number;
  is_me: boolean;
  avatar_emoji: string | null;
  avatar_color: string | null;
  anon_handle: string;
};
