-- Nachtelijke filmcatalogus: welke films staan nu op welke Nederlandse streamingdienst.
-- Uitvoeren in Supabase > SQL Editor. Kan veilig vaker worden uitgevoerd.

alter table public.cached_movies
  -- Diensten waarop de film volgens de laatste nachtelijke ronde te zien is (bijv. {Netflix,Videoland}).
  add column if not exists catalog_providers text[] not null default '{}',
  -- Wanneer de nachtelijke ronde de film voor het laatst op een dienst zag.
  add column if not exists catalog_seen_at timestamptz,
  -- Populariteit en aantal stemmen volgens TMDB, om de catalogus te kunnen sorteren.
  add column if not exists tmdb_popularity double precision,
  add column if not exists tmdb_vote_count integer,
  -- Wanneer regisseur, cast, speelduur en IMDb-nummer voor het laatst bij TMDB zijn opgehaald.
  add column if not exists details_fetched_at timestamptz;

-- Snel zoeken op dienst en sorteren op populariteit.
create index if not exists cached_movies_catalog_providers_idx
  on public.cached_movies using gin (catalog_providers);
create index if not exists cached_movies_catalog_popularity_idx
  on public.cached_movies (tmdb_popularity desc)
  where catalog_seen_at is not null;
-- Opzoeken op IMDb-nummer (gebruikt door de IMDb-cache en de nachtelijke IMDb-import).
create index if not exists cached_movies_imdb_id_idx
  on public.cached_movies (imdb_id);
