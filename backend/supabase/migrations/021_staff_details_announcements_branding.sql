-- 021: owner feedback batch (Dec 2026).
-- 1. People who don't mark attendance (e.g. the owner): left out of Today, the monthly sheet, salary and the summary.
alter table staff add column if not exists no_attendance boolean not null default false;

-- 2. My details: what staff fill in themselves (You → My details). Bank and UPI are seen only by admins and managers
--    with the pay right; bank_changed_at dates the last change (admins are told about every change).
alter table staff add column if not exists photo_ref text;          -- profile photo in the private selfies bucket (not the face-match photo)
alter table staff add column if not exists photo_at timestamptz;
alter table staff add column if not exists birth_date date;
alter table staff add column if not exists home_address text;
alter table staff add column if not exists emergency_name text;
alter table staff add column if not exists emergency_phone text;
alter table staff add column if not exists bank_holder text;
alter table staff add column if not exists bank_account text;
alter table staff add column if not exists bank_ifsc text;
alter table staff add column if not exists bank_name text;
alter table staff add column if not exists upi_id text;
alter table staff add column if not exists bank_changed_at timestamptz;

-- A new sign-in phone number needs the owner's (or their manager's) approval.
create table if not exists phone_changes (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  staff_id uuid not null references staff(id) on delete cascade,
  old_phone text not null,
  new_phone text not null,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'cancelled')),
  decided_by uuid references staff(id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists phone_changes_org_idx on phone_changes (org_id, status);
create unique index if not exists phone_changes_one_pending on phone_changes (staff_id) where status = 'pending';
alter table phone_changes enable row level security;

-- 3. One-time sign-in codes an owner or manager gives in person: who gave one to whom, and when.
create table if not exists sign_in_codes_given (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  staff_id uuid not null references staff(id) on delete cascade,
  given_by uuid references staff(id) on delete set null,
  created_at timestamptz not null default now()
);
alter table sign_in_codes_given enable row level security;

-- 4. Correction requests: a fourth choice, "Other" (they describe it; times optional).
alter table correction_requests drop constraint if exists correction_requests_kind_check;
alter table correction_requests add constraint correction_requests_kind_check
  check (kind in ('missed_check_in', 'missed_check_out', 'wrong_time', 'other'));

-- 5. Announcements to everyone, a branch or a manager's team; one read row per person ("Got it").
create table if not exists announcements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  created_by uuid references staff(id) on delete set null,
  from_name text,
  body text not null,
  audience text not null check (audience in ('all', 'branch', 'team')),
  audience_id uuid,
  audience_name text,
  holiday_date date,
  whatsapp boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists announcements_org_idx on announcements (org_id, created_at desc);
alter table announcements enable row level security;

create table if not exists announcement_reads (
  announcement_id uuid not null references announcements(id) on delete cascade,
  staff_id uuid not null references staff(id) on delete cascade,
  read_at timestamptz,
  primary key (announcement_id, staff_id)
);
create index if not exists announcement_reads_staff_idx on announcement_reads (staff_id);
alter table announcement_reads enable row level security;

-- 6. Company branding (logo + one colour), switched on per company by the platform admin.
alter table organizations add column if not exists branding_enabled boolean not null default false;
alter table organizations add column if not exists brand_color text;
-- Logos are public (they appear in emails and payslips); everything else stays private.
insert into storage.buckets (id, name, public) values ('logos', 'logos', true) on conflict (id) do nothing;
