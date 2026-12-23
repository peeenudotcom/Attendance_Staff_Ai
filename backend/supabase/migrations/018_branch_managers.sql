-- Branch managers: role 'manager' sees and handles only the team of their own branch (staff.branch_id):
-- today, the monthly sheet, leave and correction requests, adding or fixing attendance. No salary, staff edits or settings.
alter table staff drop constraint if exists staff_role_check;
alter table staff add constraint staff_role_check check (role in ('admin', 'manager', 'staff'));
