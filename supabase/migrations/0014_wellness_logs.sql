-- SwimPulse — questionnaire Wellness/RPE quotidien rempli par l'athlète
-- 6 critères notés 1 à 5 (tendance /30) + heures de sommeil approximatives.

create table wellness_logs (
  id uuid primary key default gen_random_uuid(),
  athlete_id uuid not null references athletes (id) on delete cascade,
  date date not null default current_date,
  sleep_hours numeric(3, 1),
  sleep_quality smallint not null check (sleep_quality between 1 and 5),
  energy smallint not null check (energy between 1 and 5),
  soreness smallint not null check (soreness between 1 and 5),
  stress smallint not null check (stress between 1 and 5),
  mood smallint not null check (mood between 1 and 5),
  nutrition smallint not null check (nutrition between 1 and 5),
  created_at timestamptz not null default now(),
  unique (athlete_id, date)
);

create index wellness_logs_athlete_id_idx on wellness_logs (athlete_id);

alter table wellness_logs enable row level security;

create policy "wellness_logs_select" on wellness_logs
  for select using (is_coach() or athlete_id = auth.uid());

create policy "wellness_logs_athlete_insert" on wellness_logs
  for insert with check (athlete_id = auth.uid());

create policy "wellness_logs_athlete_update" on wellness_logs
  for update using (athlete_id = auth.uid()) with check (athlete_id = auth.uid());

create policy "wellness_logs_athlete_delete" on wellness_logs
  for delete using (athlete_id = auth.uid());

create policy "wellness_logs_coach_all" on wellness_logs
  for all using (is_coach()) with check (is_coach());
