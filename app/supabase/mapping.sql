-- עדכון 3.9 – מיפוי תחנות משותף לכולם. להדביק ב-Supabase: SQL Editor → New query → Run. אפשר להריץ יותר מפעם אחת.
-- כל שורה: "בתחנה X בכיוון Y, ראש קרון 1 עוצר N מטר מנקודת התחנה" או "ברכבת מספר Z יש N קרונות". בלי שם, בלי מיקום.
create table if not exists public.station_anchors (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  station text not null check (length(station) <= 60),
  next_station text not null check (length(next_station) <= 60),
  front smallint not null check (front between -800 and 800),
  acc smallint not null check (acc between 0 and 30)
);
create index if not exists station_anchors_st on public.station_anchors (station, next_station, created_at desc);
alter table public.station_anchors enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'station_anchors' and policyname = 'anon add anchor') then
    create policy "anon add anchor" on public.station_anchors for insert to anon with check (true);
  end if;
end $$;
grant insert on public.station_anchors to anon;

create table if not exists public.train_lengths (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  train text not null check (length(train) <= 12),
  cars smallint not null check (cars between 2 and 16)
);
create index if not exists train_lengths_t on public.train_lengths (train, created_at desc);
alter table public.train_lengths enable row level security;
do $$ begin
  if not exists (select 1 from pg_policies where tablename = 'train_lengths' and policyname = 'anon add length') then
    create policy "anon add length" on public.train_lengths for insert to anon with check (true);
  end if;
end $$;
grant insert on public.train_lengths to anon;

-- איפה עוצר ראש קרון 1: החציון של 25 המיפויים האחרונים
create or replace function public.station_anchor(p_station text, p_next text)
returns table (front real, n bigint)
language sql stable security definer set search_path = public as $$
  select percentile_cont(0.5) within group (order by x.front)::real, count(*)
  from (select a.front from station_anchors a where a.station = p_station and a.next_station = p_next order by a.created_at desc limit 25) x
  having count(*) > 0;
$$;
revoke all on function public.station_anchor(text, text) from public;
grant execute on function public.station_anchor(text, text) to anon;

-- כמה קרונות ברכבת: הערך הנפוץ ב-15 המדידות האחרונות
create or replace function public.train_len(p_train text)
returns smallint
language sql stable security definer set search_path = public as $$
  select x.cars from (select l.cars from train_lengths l where l.train = p_train order by l.created_at desc limit 15) x
  group by x.cars order by count(*) desc limit 1;
$$;
revoke all on function public.train_len(text) from public;
grant execute on function public.train_len(text) to anon;
