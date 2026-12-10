-- 0011_profile_customization.sql
-- Onboarding answers, profile customization and the app accent theme.
-- gender / age_range / interests are private: only the member and the owner can read them.
alter table public.profiles
  add column gender       text check (gender in ('female', 'male', 'non_binary', 'self_describe', 'prefer_not')),
  add column age_range    text check (age_range in ('13_17', '18_24', '25_34', '35_44', '45_54', '55_plus')),
  add column bio          text check (bio is null or char_length(bio) <= 160),
  add column interests    text[] not null default '{}' check (cardinality(interests) <= 8),
  add column avatar_emoji text check (avatar_emoji is null or char_length(avatar_emoji) <= 16),
  add column avatar_color text check (avatar_color is null or avatar_color ~ '^#[0-9A-Fa-f]{6}$'),
  add column accent_theme text not null default 'neon'
    check (accent_theme in ('neon', 'ocean', 'sunset', 'grape', 'mint', 'rose', 'mono'));

grant update (gender, age_range, bio, interests, avatar_emoji, avatar_color, accent_theme)
  on public.profiles to authenticated;
