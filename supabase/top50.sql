-- FilmMatch Top 50: de best beoordeelde films van alle gebruikers samen.
--
-- Zo zet je dit aan: Supabase > SQL Editor > New query, plak dit HELE bestand en klik op Run.
-- Je mag het gerust vaker draaien. Er wordt niets aan cijfers of accounts veranderd.
--
-- De functie geeft alleen gemiddelden en aantallen terug, nooit wie welk cijfer gaf.

create or replace function public.fm_top_movies()
returns table (movie_id bigint, average numeric, votes integer)
language sql
stable
security definer
set search_path = ''
as $$
  with ratings as (
    select r.movie_id, r.rating
    from public.movie_ratings r
    -- Het testaccount telt niet mee.
    where not exists (
      select 1 from public.profiles p
      where p.id = r.user_id and lower(trim(p.display_name)) = 'claude test'
    )
  ),
  films as (
    select r.movie_id, count(*)::integer as votes, sum(r.rating) as total, avg(r.rating) as average
    from ratings r
    group by r.movie_id
    -- Een top 50 is voor films die mensen goed vinden.
    having count(*) >= 2 and avg(r.rating) >= 7
  ),
  -- Zolang er weinig gebruikers zijn is 2 stemmen genoeg. Zodra 50 films er 3 hebben, wordt 3 de grens.
  limits as (
    select case when count(*) filter (where f.votes >= 3) >= 50 then 3 else 2 end as minimum
    from films f
  ),
  overall as (select avg(r.rating) as average from ratings r)
  select f.movie_id, round(f.average, 1), f.votes
  from films f cross join limits l cross join overall o
  where f.votes >= l.minimum
  -- Meer stemmen weegt zwaarder: elke film krijgt er twee gemiddelde stemmen bij.
  order by (f.total + 2 * o.average) / (f.votes + 2) desc, f.votes desc, f.movie_id
  limit 50;
$$;

-- Alleen voor ingelogde gebruikers.
revoke execute on function public.fm_top_movies() from public, anon;
grant execute on function public.fm_top_movies() to authenticated;

-- Zorgt dat de site de nieuwe functie meteen ziet.
notify pgrst, 'reload schema';
