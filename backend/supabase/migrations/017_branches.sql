-- Branches: a company's locations. Each person can belong to one (null = no branch). A branch can have its own office
-- for location lock; without one, the company's office applies.
create table if not exists branches (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references organizations(id) on delete cascade,
  name text not null,
  address text,
  office_lat double precision,
  office_lng double precision,
  office_radius_m integer check (office_radius_m between 25 and 5000),
  created_at timestamptz not null default now()
);
create index if not exists branches_org on branches (org_id);
alter table branches enable row level security;
alter table staff add column if not exists branch_id uuid references branches(id) on delete set null;
