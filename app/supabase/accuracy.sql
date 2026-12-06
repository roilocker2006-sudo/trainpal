-- עדכון 3.3 – דיוק בעומסים. להדביק ב-Supabase: SQL Editor → New query → Run. אפשר להריץ יותר מפעם אחת.
-- 1) מזהה אקראי לנסיעה אחת (לא קשור לאדם, מתחלף בכל נסיעה) – כדי לספור כל נוסע פעם אחת בכל קרון
alter table public.load_reports add column if not exists tok text check (length(tok) <= 16);
create index if not exists load_reports_train_tok on public.load_reports (train, tok, car, created_at desc);

-- 2) עומס לפי קרון, מדויק יותר:
--    עכשיו: רק 90 הדקות האחרונות, דיווח אחד (האחרון) לכל נוסע, ודיווח טרי שוקל יותר (חצי משקל אחרי ~14 דק')
--    בדרך כלל: אותו מספר רכבת בימים אחרים; ימים מאותו סוג (חול / סוף שבוע) שוקלים פי 4, ודיווח ישן שוקל פחות
create or replace function public.car_loads2(p_train text, p_weekend boolean)
returns table (car smallint, kind text, reports bigint, avg_load numeric, last_at timestamptz)
language sql stable security definer set search_path = public as $$
  with now_r as (
    select distinct on (coalesce(r.tok, r.id::text), r.car) r.car, r.load, r.created_at
    from load_reports r
    where r.train = p_train and r.load > 0 and r.created_at > now() - interval '90 minutes'
    order by coalesce(r.tok, r.id::text), r.car, r.created_at desc
  ), usual_r as (
    select distinct on (r.train, coalesce(r.tok, r.id::text), r.car) r.car, r.load, r.created_at, r.train
    from load_reports r
    where split_part(r.train, '@', 1) = split_part(p_train, '@', 1) and r.load > 0
      and r.train <> p_train and r.created_at > now() - interval '120 days'
    order by r.train, coalesce(r.tok, r.id::text), r.car, r.created_at desc
  ), usual_w as (
    select u.car, u.load, u.created_at,
      exp(-extract(epoch from now() - u.created_at) / (86400 * 45.0))
      * case when (extract(dow from to_date(split_part(u.train, '@', 2), 'YYYYMMDD')) in (5, 6)) = p_weekend then 1.0 else 0.25 end as w
    from usual_r u
    where split_part(u.train, '@', 2) ~ '^[0-9]{8}$'
  )
  select n.car, 'now'::text, count(*),
    round(sum(n.load * exp(-extract(epoch from now() - n.created_at) / 1200.0)) / sum(exp(-extract(epoch from now() - n.created_at) / 1200.0)), 2),
    max(n.created_at)
  from now_r n group by n.car
  union all
  select w.car, 'usual'::text, count(*), round(sum(w.load * w.w) / nullif(sum(w.w), 0), 2), max(w.created_at)
  from usual_w w group by w.car;
$$;
revoke all on function public.car_loads2(text, boolean) from public;
grant execute on function public.car_loads2(text, boolean) to anon;
