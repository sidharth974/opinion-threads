-- Back to the original seven accent themes (the Catppuccin set was dropped).
update public.profiles set accent_theme = 'neon' where accent_theme in ('mocha', 'macchiato', 'frappe', 'latte');
alter table public.profiles drop constraint if exists profiles_accent_theme_check;
alter table public.profiles add constraint profiles_accent_theme_check check (accent_theme in
  ('neon', 'ocean', 'sunset', 'grape', 'mint', 'rose', 'mono'));
alter table public.profiles alter column accent_theme set default 'neon';
