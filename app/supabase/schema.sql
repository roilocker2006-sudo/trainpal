-- טבלת דיווחי עומס: הבסיס ללוח בקרה של עומס לפי רכבת וקרון.
-- להדביק ב-Supabase: SQL Editor → New query → Run.
create table if not exists public.load_reports (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  from_station text not null,
  to_station text not null,
  dep_time text not null,
  car smallint not null check (car between 1 and 20),
  load smallint not null check (load between 1 and 3)
);

alter table public.load_reports enable row level security;

-- האפליקציה רק מוסיפה דיווחים אנונימיים (בלי שם ובלי מזהה משתמש); אי אפשר לקרוא או לשנות מהאפליקציה.
drop policy if exists "anyone can add a load report" on public.load_reports;
create policy "anyone can add a load report" on public.load_reports
  for insert to anon with check (true);

-- סיכום לפי רכבת וקרון, לשימוש בלוח הבקרה (נקרא עם service key בלבד).
create or replace view public.load_summary with (security_invoker = true) as
select from_station, to_station, dep_time, car,
       count(*) as reports, round(avg(load)::numeric, 2) as avg_load,
       max(created_at) as last_report
from public.load_reports
group by 1, 2, 3, 4;

-- הסיכום לא נגיש מהאפליקציה – רק ללוח הבקרה עם service key.
revoke all on public.load_summary from anon, authenticated;

-- ---------- למידת נקודות עצירה של קרונות (GPS) ----------
-- כל שורה: "בתחנה X, בכיוון Y, מי שעלה במרחק N מטר מהתחנה היה בקרון C".
-- אין כאן שם, מזהה או קואורדינטות – רק מרחק לאורך המסילה.
create table if not exists public.stop_points (
  id bigint generated always as identity primary key,
  station text not null check (length(station) <= 60),
  next_station text not null check (length(next_station) <= 60),
  offset_m integer not null check (offset_m between -2000 and 2000),
  car smallint not null check (car between 1 and 16),
  created_at timestamptz not null default now()
);
create index if not exists stop_points_lookup on public.stop_points (station, next_station, created_at desc);
alter table public.stop_points enable row level security;
drop policy if exists "anon insert stop points" on public.stop_points;
create policy "anon insert stop points" on public.stop_points for insert to anon with check (true);
drop policy if exists "anon read stop points" on public.stop_points;
create policy "anon read stop points" on public.stop_points for select to anon using (true);

-- הרשאות מפורשות לאפליקציה (מפתח ציבורי): רק להוסיף דיווחים, ולקרוא נקודות עצירה
grant insert on public.load_reports to anon;
grant select, insert on public.stop_points to anon;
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

-- ---------- גרסה 2.5: מונה שימוש אנונימי ----------
-- פעם ביום לכל מכשיר: תאריך, שפה וגרסה. בלי שם, בלי מזהה, בלי מיקום.
create table if not exists public.daily_use (
  id bigint generated always as identity primary key,
  day date not null default current_date,
  lang text check (length(lang) <= 3),
  version text check (length(version) <= 10)
);
alter table public.daily_use enable row level security;
drop policy if exists "anon count use" on public.daily_use;
create policy "anon count use" on public.daily_use for insert to anon with check (day = current_date);
grant insert on public.daily_use to anon;
-- כמה משתמשים בכל יום (לראות ב-Supabase: SQL Editor → select * from usage_by_day)
create or replace view public.usage_by_day with (security_invoker = true) as
  select day, count(*) as users, count(*) filter (where lang = 'he') as he, count(*) filter (where lang <> 'he') as other_lang
  from public.daily_use group by day order by day desc;
revoke all on public.usage_by_day from anon, authenticated;
