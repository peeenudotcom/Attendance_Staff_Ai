-- Managers: a team picked person by person, and rights the owner ticks per manager.
-- reports_to: the manager this person reports to (their team). team_whole_branch: a manager also leads everyone in
-- their own branch (on by default, so existing branch managers keep their team). manager_rights: what a manager may do
-- ('approve', 'attendance', 'staff', 'pay'); empty means the defaults (approve and attendance).
alter table staff add column if not exists reports_to uuid references staff(id) on delete set null;
alter table staff add column if not exists team_whole_branch boolean not null default true;
alter table staff add column if not exists manager_rights text[];
create index if not exists staff_reports_to_idx on staff (reports_to);
