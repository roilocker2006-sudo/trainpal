-- עומס מכל הנוסעים (גרסה 1.7). להדביק ב-Supabase: SQL Editor → New query → Run.
-- האפליקציה לא קוראת את הטבלה עצמה: היא מקבלת רק סיכום לפי קרון (כמה דיווחים וממוצע).

-- מספר הרכבת והתאריך, למשל 7151@20261205
alter table public.load_reports add column if not exists train text check (length(train) <= 30);
create index if not exists load_reports_train on public.load_reports (train, created_at desc);

create or replace function public.car_loads(p_train text)
returns table (car smallint, kind text, reports bigint, avg_load numeric, last_at timestamptz)
language sql stable security definer set search_path = public as $$
  -- עכשיו: דיווחים מהרכבת הזו היום, ב-3 השעות האחרונות
  select r.car, 'now'::text, count(*), round(avg(r.load), 2), max(r.created_at)
  from load_reports r
  where r.train = p_train and r.created_at > now() - interval '3 hours'
  group by r.car
  union all
  -- בדרך כלל: אותה רכבת (אותו מספר) בימים אחרים, ב-120 הימים האחרונים
  select r.car, 'usual'::text, count(*), round(avg(r.load), 2), max(r.created_at)
  from load_reports r
  where split_part(r.train, '@', 1) = split_part(p_train, '@', 1)
    and r.train <> p_train and r.created_at > now() - interval '120 days'
  group by r.car;
$$;

revoke all on function public.car_loads(text) from public;
grant execute on function public.car_loads(text) to anon;

-- ---------- משוב מהאפליקציה (גרסה 1.9) ----------
create table if not exists public.feedback (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  text text not null check (length(text) between 1 and 1000),
  version text check (length(version) <= 10)
);
alter table public.feedback enable row level security;
drop policy if exists "anon send feedback" on public.feedback;
create policy "anon send feedback" on public.feedback for insert to anon with check (true);
grant insert on public.feedback to anon;
