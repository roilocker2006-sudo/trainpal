-- עדכון לגרסה 2.0 (בקרון). להדביק ב-Supabase: SQL Editor → New query → Run. אפשר להריץ יותר מפעם אחת.
-- האפליקציה לא קוראת את הטבלאות עצמן: היא מקבלת רק סיכום לפי קרון.

-- מספר הרכבת והתאריך (למשל 7151@20261205), ותגיות קרון (שקט, קר, שקע...)
alter table public.load_reports add column if not exists train text check (length(train) <= 30);
alter table public.load_reports add column if not exists tags text[] check (cardinality(tags) <= 6);
-- אפשר לדווח רק תגיות בלי עומס (load = 0)
alter table public.load_reports drop constraint if exists load_reports_load_check;
alter table public.load_reports add constraint load_reports_load_check check (load between 0 and 3);
create index if not exists load_reports_train on public.load_reports (train, created_at desc);

-- עומס לפי קרון: עכשיו (3 השעות האחרונות ברכבת הזו) ובדרך כלל (אותו מספר רכבת, 120 יום)
drop function if exists public.car_loads(text);
create or replace function public.car_loads(p_train text)
returns table (car smallint, kind text, reports bigint, avg_load numeric, last_at timestamptz)
language sql stable security definer set search_path = public as $$
  select r.car, 'now'::text, count(*), round(avg(r.load), 2), max(r.created_at)
  from load_reports r
  where r.train = p_train and r.load > 0 and r.created_at > now() - interval '3 hours'
  group by r.car
  union all
  select r.car, 'usual'::text, count(*), round(avg(r.load), 2), max(r.created_at)
  from load_reports r
  where split_part(r.train, '@', 1) = split_part(p_train, '@', 1) and r.load > 0
    and r.train <> p_train and r.created_at > now() - interval '120 days'
  group by r.car;
$$;
revoke all on function public.car_loads(text) from public;
grant execute on function public.car_loads(text) to anon;

-- תגיות לפי קרון (כמה פעמים דווחה כל תגית)
create or replace function public.car_tags(p_train text)
returns table (car smallint, kind text, tag text, n bigint)
language sql stable security definer set search_path = public as $$
  select r.car, 'now'::text, t, count(*)
  from load_reports r, unnest(r.tags) t
  where r.train = p_train and r.created_at > now() - interval '3 hours'
  group by r.car, t
  union all
  select r.car, 'usual'::text, t, count(*)
  from load_reports r, unnest(r.tags) t
  where split_part(r.train, '@', 1) = split_part(p_train, '@', 1)
    and r.train <> p_train and r.created_at > now() - interval '120 days'
  group by r.car, t;
$$;
revoke all on function public.car_tags(text) from public;
grant execute on function public.car_tags(text) to anon;

-- משוב מהאפליקציה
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
