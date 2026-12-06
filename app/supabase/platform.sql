-- עדכון 3.4 – מפת ממתינים על הרציף. להדביק ב-Supabase: SQL Editor → New query → Run. אפשר להריץ יותר מפעם אחת.
-- כל שורה: "מישהו מחכה לרכבת X בתחנה Y, N מטר מנקודת התחנה לאורך המסילה". בלי שם, בלי קואורדינטות;
-- tok הוא מספר אקראי לנסיעה אחת בלבד (כדי לספור כל ממתין פעם אחת).
create table if not exists public.platform_waits (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  train text not null check (length(train) <= 30),
  stn text not null check (length(stn) <= 60),
  off smallint not null check (off between -600 and 600),
  tok text not null check (length(tok) <= 16)
);
create index if not exists platform_waits_train on public.platform_waits (train, stn, created_at desc);
alter table public.platform_waits enable row level security;
drop policy if exists "anon add wait" on public.platform_waits;
create policy "anon add wait" on public.platform_waits for insert to anon with check (true);
grant insert on public.platform_waits to anon;

-- מי מחכה עכשיו (4 הדקות האחרונות, המקום האחרון של כל ממתין), מקובץ ל-10 מטר
create or replace function public.platform_crowd(p_train text, p_stn text)
returns table (off smallint, n bigint)
language sql stable security definer set search_path = public as $$
  select (round(x.off / 10.0) * 10)::smallint, count(*)
  from (
    select distinct on (w.tok) w.off
    from platform_waits w
    where w.train = p_train and w.stn = p_stn and w.created_at > now() - interval '4 minutes'
    order by w.tok, w.created_at desc
  ) x
  group by 1;
$$;
revoke all on function public.platform_crowd(text, text) from public;
grant execute on function public.platform_crowd(text, text) to anon;

-- ניקוי: שורות בנות יותר מיום לא נחוצות (אפשר להריץ מדי פעם)
delete from public.platform_waits where created_at < now() - interval '1 day';
