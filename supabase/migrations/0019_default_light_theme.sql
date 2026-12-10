-- App opens in light mode by default; existing accounts on 'system' move to 'light' (they can switch back in Profile).
alter table public.profiles alter column theme_pref set default 'light';
update public.profiles set theme_pref = 'light' where theme_pref = 'system';
