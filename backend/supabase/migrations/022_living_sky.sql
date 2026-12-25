-- Living sky (the animated sky at the top of the app's Home and its little moments), chosen per company in the
-- dashboard (Settings → Look & feel): 'off', 'simple' (default) or 'live' (the 3D sky, coming in a later app version).
-- 'live' is a premium add-on that the platform admin switches on per company (Clients page).
alter table organizations add column if not exists sky_mode text not null default 'simple';
alter table organizations drop constraint if exists organizations_sky_mode_check;
alter table organizations add constraint organizations_sky_mode_check check (sky_mode in ('off', 'simple', 'live'));
alter table organizations add column if not exists sky_live_allowed boolean not null default false;
