-- עדכון 5.1 – מספר הקרונות לפי יום. להדביק ב-Supabase: SQL Editor → New query → Run. אפשר להריץ יותר מפעם אחת.
-- אותה רכבת יכולה לצאת עם מספר קרונות אחר בכל יום: קודם מה שנוסעים ספרו היום, ואם אין – מה שבדרך כלל.
alter table public.train_lengths add column if not exists day integer;
create index if not exists train_lengths_day on public.train_lengths (train, day, created_at desc);

create or replace function public.train_len2(p_train text, p_day integer)
returns table (cars smallint, votes bigint, today boolean)
language sql stable security definer set search_path = public as $$
  select x.cars, x.n, x.today from (
    select t.cars, count(*) as n, true as today
      from (select l.cars from train_lengths l where l.train = p_train and l.day = p_day order by l.created_at desc limit 15) t
      group by t.cars
    union all
    select u.cars, count(*) as n, false as today
      from (select l.cars from train_lengths l where l.train = p_train order by l.created_at desc limit 15) u
      group by u.cars
  ) x
  order by x.today desc, x.n desc
  limit 1
$$;
grant execute on function public.train_len2(text, integer) to anon;
