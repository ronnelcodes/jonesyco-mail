-- Run in a dedicated Supabase project's SQL editor.
create table if not exists public.jonesyco_mail_workspace (
  id text primary key,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);
alter table public.jonesyco_mail_workspace enable row level security;
revoke all on public.jonesyco_mail_workspace from anon, authenticated;
grant select, insert, update, delete on public.jonesyco_mail_workspace to service_role;
