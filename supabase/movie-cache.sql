-- FilmMatch: filmcache en IMDb-cijfers (basis voor catalog.sql en imdb-refresh-job.sql).
--
-- LET OP: dit bestand is GERECONSTRUEERD uit hoe de code deze tabellen gebruikt; de echte
-- tabellen zijn nooit in de repo gezet. Kolomnamen kloppen met de code, kolomtypes en de
-- functie filmmatch_imdb_catalog zijn een beste schatting. Bedoeld om een nieuwe (test)database
-- op te bouwen, niet om op productie te draaien. Liefst vervangen door een echte dump:
--
--   npx supabase db dump --schema public -f supabase/dump.sql
--
-- Kan veilig vaker worden uitgevoerd.

-- Filmgegevens van TMDB, gevuld door /api/movies en de nachtelijke catalogus.
create table if not exists public.cached_movies (
  id bigint primary key,                 -- TMDB-id
  imdb_id text,
  title text not null default '',
  overview text not null default '',
  poster_path text not null default '',
  backdrop_path text not null default '',
  release_date text not null default '', -- TMDB-formaat 'JJJJ-MM-DD', soms leeg
  runtime_minutes integer,
  genres text[] not null default '{}',
  director text,
  cast_members text[] not null default '{}',
  rating numeric(3, 1),
  rating_source text,                    -- 'IMDb' of 'TMDb'
  providers jsonb not null default '[]'::jsonb, -- [{provider_name, logo_path, ...}]
  updated_at timestamptz not null default now()
);

-- IMDb-cijfers per IMDb-nummer (via OMDb en de nachtelijke IMDb-import).
create table if not exists public.movie_imdb_cache (
  imdb_id text primary key,
  imdb_rating numeric(3, 1),
  imdb_votes integer,
  imdb_fetched_at timestamptz not null default now()
);

alter table public.movie_imdb_cache add column if not exists imdb_votes integer;

-- Films waarvoor OMDb (nog) geen cijfer had, zodat we niet steeds opnieuw vragen.
create table if not exists public.imdb_rating_misses (
  imdb_id text primary key,
  checked_at timestamptz not null default now()
);

-- Filmgegevens zijn openbaar; alleen de server (service role) schrijft.
alter table public.cached_movies enable row level security;
alter table public.movie_imdb_cache enable row level security;
alter table public.imdb_rating_misses enable row level security;

drop policy if exists "Filmcache is openbaar" on public.cached_movies;
create policy "Filmcache is openbaar" on public.cached_movies for select using (true);
drop policy if exists "IMDb-cache is openbaar" on public.movie_imdb_cache;
create policy "IMDb-cache is openbaar" on public.movie_imdb_cache for select using (true);

-- Lijst "Hoogst gewaardeerd op IMDb" voor de gekozen diensten (rpc in /api/movies, mode imdb).
-- Geeft { movies: [...], totalPages: n } terug, 20 films per pagina.
-- Gebruikt kolommen uit catalog.sql; plpgsql controleert die pas bij het aanroepen.
create or replace function public.filmmatch_imdb_catalog(p_providers text[], p_page integer default 1)
returns jsonb
language plpgsql
stable
set search_path = ''
as $$
declare
  page_size constant integer := 20;
  result jsonb;
begin
  with rated as (
    select m.id, m.imdb_id, m.title, m.overview, m.poster_path, m.backdrop_path, m.release_date,
           m.runtime_minutes, m.genres, m.director, m.cast_members, m.providers,
           c.imdb_rating as rating, 'IMDb'::text as rating_source, c.imdb_votes
    from public.cached_movies m
    join public.movie_imdb_cache c on c.imdb_id = m.imdb_id
    where m.catalog_providers && p_providers
      and m.catalog_seen_at >= now() - interval '3 days'
      and c.imdb_rating is not null
      and coalesce(c.imdb_votes, 0) >= 1000
  ),
  page as (
    select * from rated
    order by rating desc, imdb_votes desc nulls last, id
    limit page_size offset (greatest(p_page, 1) - 1) * page_size
  )
  select jsonb_build_object(
    'movies', coalesce((select jsonb_agg(to_jsonb(page) - 'imdb_votes') from page), '[]'::jsonb),
    'totalPages', greatest(1, ceil((select count(*) from rated)::numeric / page_size))::integer
  ) into result;
  return result;
end;
$$;
