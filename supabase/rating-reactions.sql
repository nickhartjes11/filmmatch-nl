-- FilmMatch: met een emoji reageren op het cijfer van een vriend.
--
-- Zo zet je dit aan: Supabase > SQL Editor > New query, plak dit HELE bestand en klik op Run.
-- Je mag het gerust vaker draaien: er gaan geen emoji's of andere gegevens verloren.
-- Nodig: schema.sql, social.sql en messages.sql staan al in de database.

create table if not exists public.fm_rating_reactions (
  -- Van wie het cijfer is, en voor welke film. Haalt diegene het cijfer weg, dan verdwijnen de emoji's mee.
  owner_id uuid not null,
  movie_id bigint not null,
  -- Wie de emoji gaf: hooguit één per cijfer.
  user_id uuid not null references auth.users (id) on delete cascade,
  emoji text not null check (emoji in ('heart', 'laugh', 'wow', 'sad', 'like', 'popcorn')),
  created_at timestamptz not null default now(),
  primary key (owner_id, movie_id, user_id),
  foreign key (owner_id, movie_id) references public.movie_ratings (user_id, movie_id) on delete cascade,
  check (owner_id <> user_id)
);

create index if not exists fm_rating_reactions_user_idx on public.fm_rating_reactions (user_id, created_at);

alter table public.fm_rating_reactions enable row level security;
-- Met opzet geen policies: gewone gebruikers kunnen er alleen via de functies hieronder bij.
revoke all on public.fm_rating_reactions from public, anon, authenticated;
-- De server heeft dit nodig om een melding te sturen.
grant select on public.fm_rating_reactions to service_role;

-- Emoji zetten of vervangen; zonder emoji (null) haal je hem weg.
create or replace function public.fm_set_rating_reaction(p_owner uuid, p_movie_id bigint, p_emoji text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or p_owner is null or p_movie_id is null or p_owner = me then
    raise exception 'Ongeldige emoji' using errcode = '22023';
  end if;
  if p_emoji is null then
    delete from public.fm_rating_reactions r where r.owner_id = p_owner and r.movie_id = p_movie_id and r.user_id = me;
    return;
  end if;
  if not exists (select 1 from public.fm_mutual_friends() f where f.id = p_owner)
    or not exists (select 1 from public.movie_ratings m where m.user_id = p_owner and m.movie_id = p_movie_id)
    or exists (
      select 1 from public.fm_blocks b
      where (b.blocker = me and b.blocked = p_owner) or (b.blocker = p_owner and b.blocked = me)
    ) then
    raise exception 'Je kunt hier niet op reageren' using errcode = '42501';
  end if;
  -- Rem tegen spam: hooguit 30 emoji's per minuut.
  if (select count(*) from public.fm_rating_reactions r where r.user_id = me and r.created_at > now() - interval '1 minute') >= 30 then
    raise exception 'Even rustig aan' using errcode = '54000';
  end if;
  insert into public.fm_rating_reactions (owner_id, movie_id, user_id, emoji)
  values (p_owner, p_movie_id, me, p_emoji)
  on conflict (owner_id, movie_id, user_id) do update set emoji = excluded.emoji, created_at = now();
end;
$$;

-- De nieuwste emoji's bij jouw cijfers en die van je vrienden.
-- Je ziet alleen emoji's van jezelf en van je eigen vrienden, en niets van iemand die is geblokkeerd.
create or replace function public.fm_rating_reactions_list()
returns table (owner_id uuid, movie_id bigint, user_id uuid, emoji text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  with people as (
    select f.id from public.fm_mutual_friends() f
    where not exists (
      select 1 from public.fm_blocks b
      where (b.blocker = auth.uid() and b.blocked = f.id) or (b.blocker = f.id and b.blocked = auth.uid())
    )
    union
    select auth.uid() where auth.uid() is not null
  )
  select r.owner_id, r.movie_id, r.user_id, r.emoji, r.created_at
  from public.fm_rating_reactions r
  where r.owner_id in (select p.id from people p) and r.user_id in (select p.id from people p)
  order by r.created_at desc
  limit 1000;
$$;

-- Alleen voor ingelogde gebruikers.
revoke execute on function public.fm_set_rating_reaction(uuid, bigint, text), public.fm_rating_reactions_list() from public, anon;
grant execute on function public.fm_set_rating_reaction(uuid, bigint, text), public.fm_rating_reactions_list() to authenticated;

-- Zorgt dat de site de nieuwe functies meteen ziet.
notify pgrst, 'reload schema';
