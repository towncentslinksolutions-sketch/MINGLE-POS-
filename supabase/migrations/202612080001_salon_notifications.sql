-- MINGLE POS: salon appointment notification tracking and explicit customer consent.
alter table public.salon_appointments
  add column if not exists notification_consent boolean not null default false;

create table if not exists public.salon_notification_logs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  appointment_id uuid not null references public.salon_appointments(id) on delete cascade,
  channel text not null check (channel in ('sms','whatsapp')),
  recipient text not null,
  status text not null default 'pending'
    check (status in ('pending','sent','failed','skipped')),
  provider_message_id text,
  error_message text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (appointment_id, channel)
);

create index if not exists salon_notification_logs_owner_created_idx
  on public.salon_notification_logs(owner_id, created_at desc);

alter table public.salon_notification_logs enable row level security;
drop policy if exists "Business members read salon notification logs" on public.salon_notification_logs;
create policy "Business members read salon notification logs"
  on public.salon_notification_logs for select to authenticated
  using (owner_id = public.current_business_owner_id());
grant select on public.salon_notification_logs to authenticated;
