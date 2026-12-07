-- עדכון 5.0 – מיקום חי של הרכבת. להדביק ב-Supabase: SQL Editor → New query → Run. אפשר להריץ יותר מפעם אחת.
-- נוסע שנמצא ברכבת עם בקרון פתוח שולח כל כמה שניות: מספר רכבת, נקודה, מהירות ובאיזה קרון הוא. בלי שם ובלי מזהה.
-- מי שמחכה ברציף מקבל רק את הנקודה האחרונה מ-2 הדקות האחרונות.
create table if not exists public.train_live (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  train text not null check (length(train) <= 20),
  lat double precision not null check (lat between 29 and 34),
  lon double precision not null check (lon between 34 and 36),
  acc smallint not null check (acc between 0 and 200),
  spd real check (spd between 0 and 80),
  car smallint not null default 0 check (car between 0 and 16)
);
create index if not exists train_live_t on public.train_live (train, created_at desc);
alter table public.train_live enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'train_live' and policyname = 'anon add live') then
    create policy "anon add live" on public.train_live for insert to anon with check (true);
  end if;
end $$;
grant insert on public.train_live to anon;

-- הנקודה הכי מדויקת מהדקה האחרונה (ואם אין – מ-2 הדקות האחרונות)
create or replace function public.train_live_pos(p_train text)
returns table (lat double precision, lon double precision, acc smallint, spd real, car smallint, age real)
language sql stable security definer set search_path = public as $$
  select l.lat, l.lon, l.acc, l.spd, l.car, extract(epoch from now() - l.created_at)::real
  from train_live l
  where l.train = p_train and l.created_at > now() - interval '2 minutes'
  order by (l.created_at > now() - interval '20 seconds') desc, l.acc asc, l.created_at desc
  limit 1
$$;
grant execute on function public.train_live_pos(text) to anon;
