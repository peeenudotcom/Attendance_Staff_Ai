-- QR kiosk: a screen at a branch shows a QR code that changes every 20 seconds; staff scan it when they check in.
-- The kiosk is opened with a 6-digit PIN (stored hashed). Changing the PIN or turning the kiosk off signs out
-- every open kiosk (kiosk_version). qr_required: check-in in this branch only works with a fresh scan.
alter table branches add column if not exists kiosk_pin_hash text;
alter table branches add column if not exists kiosk_version integer not null default 0;
alter table branches add column if not exists kiosk_fails smallint not null default 0;
alter table branches add column if not exists kiosk_fail_at timestamptz;
alter table branches add column if not exists qr_required boolean not null default false;
-- Check-ins made by scanning the branch kiosk.
alter table attendance add column if not exists check_in_qr boolean;
