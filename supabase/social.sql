-- FilmMatch: watchlist, gezien, vrienden, Samen kijken en pushmeldingen.
--
-- LET OP: dit bestand is GERECONSTRUEERD uit hoe de code deze tabellen en functies
-- gebruikt. De echte database is nooit in de repo gezet. Namen van kolommen die de
-- code leest of schrijft kloppen; interne details (zoals de naam van de tabel
-- `friendships` en de precieze regels in de functies) zijn een beste schatting.
--
-- Draai dit NIET zomaar op de bestaande productiedatabase: `create or replace function`
-- overschrijft dan de echte functies. Het is bedoeld om een nieuwe (test)database op
-- te bouwen. Vervang dit bestand liefst door een echte dump:
--
--   npx supabase db dump --schema public -f supabase/dump.sql
--
-- Volgorde bij een lege database: schema.sql, social.sql, movie-cache.sql, catalog.sql,
-- cinema.sql, imdb-refresh-job.sql.

-- ---------------------------------------------------------------------------
-- Extra kolommen op profiles die de code gebruikt
-- ---------------------------------------------------------------------------
alter table public.profiles
  add column if not exists avatar_id text,
  -- Titel, poster en genres van films uit de registratie, zodat het profiel ze kan tonen.
  add column if not exists taste_movie_metadata jsonb not null default '{}'::jsonb,
  add column if not exists disliked_movie_ids bigint[] not null default '{}',
  add column if not exists unseen_movie_ids bigint[] not null default '{}',
  add column if not exists notify_friends boolean not null default true,
  add column if not exists notify_watchlist boolean not null default true,
  add column if not exists notify_friday boolean not null default true;

-- ---------------------------------------------------------------------------
-- Watchlist en gezien
-- ---------------------------------------------------------------------------
create table if not exists public.user_watchlist (
  user_id uuid not null references auth.users (id) on delete cascade,
  movie_id bigint not null,
  movie_data jsonb not null,
  -- Diensten waarop de film stond bij de laatste controle (cron watchlist-alerts).
  known_providers text[],
  created_at timestamptz not null default now(),
  primary key (user_id, movie_id)
);

create table if not exists public.user_watched (
  user_id uuid not null references auth.users (id) on delete cascade,
  movie_id bigint not null,
  movie_data jsonb not null,
  created_at timestamptz not null default now(),
  primary key (user_id, movie_id)
);

create index if not exists user_watchlist_created_idx on public.user_watchlist (user_id, created_at desc);
create index if not exists user_watched_created_idx on public.user_watched (user_id, created_at desc);

alter table public.user_watchlist enable row level security;
alter table public.user_watched enable row level security;

drop policy if exists "Users manage their own watchlist" on public.user_watchlist;
create policy "Users manage their own watchlist"
  on public.user_watchlist for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

drop policy if exists "Users manage their own watched list" on public.user_watched;
create policy "Users manage their own watched list"
  on public.user_watched for all to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

grant select, insert, update, delete on public.user_watchlist, public.user_watched to authenticated;

-- ---------------------------------------------------------------------------
-- Vriendschappen
-- ---------------------------------------------------------------------------
create table if not exists public.friendships (
  requester uuid not null references auth.users (id) on delete cascade,
  addressee uuid not null references auth.users (id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'declined')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  primary key (requester, addressee),
  check (requester <> addressee)
);

alter table public.friendships enable row level security;
-- Geen policies: alleen de functies hieronder (security definer) komen erbij.

create or replace function public.fm_are_friends(p_a uuid, p_b uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.friendships
    where status = 'accepted'
      and ((requester = p_a and addressee = p_b) or (requester = p_b and addressee = p_a))
  );
$$;

-- Vrienden mogen elkaars profiel en cijfers zien (vriendenpagina, matchscore, Samen kijken).
drop policy if exists "Friends can read each other's profile" on public.profiles;
create policy "Friends can read each other's profile"
  on public.profiles for select to authenticated
  using (public.fm_are_friends((select auth.uid()), id));

drop policy if exists "Friends can read each other's ratings" on public.movie_ratings;
create policy "Friends can read each other's ratings"
  on public.movie_ratings for select to authenticated
  using (public.fm_are_friends((select auth.uid()), user_id));

-- Iemand zoeken op gebruikersnaam. Vanaf 3 tekens ook op een deel van de naam;
-- bij 1 of 2 tekens moet de naam precies kloppen, anders krijg je een lijst onbekenden.
create or replace function public.fm_find_friend(p_name text)
returns table (id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.display_name
  from public.profiles p
  where length(trim(p_name)) >= 1
    and p.id <> auth.uid()
    and (
      lower(trim(p.display_name)) = lower(trim(p_name))
      or (length(trim(p_name)) >= 3
        and p.display_name ilike '%' || replace(replace(trim(p_name), '%', '\%'), '_', '\_') || '%')
    )
  order by lower(p.display_name) = lower(trim(p_name)) desc, p.display_name
  limit 10;
$$;

-- Geeft 'friends', 'incoming' (de ander vroeg jou al) of 'sent'.
create or replace function public.fm_send_friend_request(p_recipient uuid)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or p_recipient is null or p_recipient = me then
    raise exception 'Ongeldig verzoek';
  end if;
  if public.fm_are_friends(me, p_recipient) then
    return 'friends';
  end if;
  if exists (select 1 from public.friendships where requester = p_recipient and addressee = me and status = 'pending') then
    return 'incoming';
  end if;
  insert into public.friendships (requester, addressee, status)
  values (me, p_recipient, 'pending')
  on conflict (requester, addressee) do update set status = 'pending', created_at = now(), responded_at = null;
  return 'sent';
end;
$$;

-- Geeft true als er een open verzoek was dat nu beantwoord is.
create or replace function public.fm_answer_friend_request(p_sender uuid, p_accept boolean)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.friendships
  set status = case when p_accept then 'accepted' else 'declined' end,
      responded_at = now()
  where requester = p_sender and addressee = auth.uid() and status = 'pending';
  return found;
end;
$$;

-- Open verzoeken, inkomend en uitgaand.
create or replace function public.fm_friend_requests()
returns table (person_id uuid, display_name text, incoming boolean)
language sql
stable
security definer
set search_path = ''
as $$
  select case when f.addressee = auth.uid() then f.requester else f.addressee end,
         p.display_name,
         f.addressee = auth.uid()
  from public.friendships f
  join public.profiles p on p.id = case when f.addressee = auth.uid() then f.requester else f.addressee end
  where f.status = 'pending' and auth.uid() in (f.requester, f.addressee)
  order by f.created_at desc;
$$;

create or replace function public.fm_mutual_friends()
returns table (id uuid, display_name text)
language sql
stable
security definer
set search_path = ''
as $$
  select p.id, p.display_name
  from public.friendships f
  join public.profiles p on p.id = case when f.requester = auth.uid() then f.addressee else f.requester end
  where f.status = 'accepted' and auth.uid() in (f.requester, f.addressee)
  order by p.display_name;
$$;

-- ---------------------------------------------------------------------------
-- Samen kijken
-- ---------------------------------------------------------------------------
-- Films die op jouw watchlist én die van een vriend staan.
create or replace function public.watch_together_overlap(p_friend_id uuid)
returns table (movie_id bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.fm_are_friends(auth.uid(), p_friend_id) then
    raise exception 'Alleen voor vrienden' using errcode = '42501';
  end if;
  return query
    select mine.movie_id
    from public.user_watchlist mine
    join public.user_watchlist theirs on theirs.movie_id = mine.movie_id and theirs.user_id = p_friend_id
    where mine.user_id = auth.uid();
end;
$$;

-- Welke van deze films heeft de vriend nog niet gezien of beoordeeld?
-- De app vraagt maximaal 100 films per keer.
create or replace function public.watch_together_unseen(p_friend_id uuid, p_movie_ids bigint[])
returns table (movie_id bigint)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.fm_are_friends(auth.uid(), p_friend_id) then
    raise exception 'Alleen voor vrienden' using errcode = '42501';
  end if;
  return query
    select ids.id
    from unnest(p_movie_ids[1:100]) as ids(id)
    where not exists (select 1 from public.user_watched w where w.user_id = p_friend_id and w.movie_id = ids.id)
      and not exists (select 1 from public.movie_ratings r where r.user_id = p_friend_id and r.movie_id = ids.id);
end;
$$;

grant execute on function
  public.fm_find_friend(text),
  public.fm_send_friend_request(uuid),
  public.fm_answer_friend_request(uuid, boolean),
  public.fm_friend_requests(),
  public.fm_mutual_friends(),
  public.watch_together_overlap(uuid),
  public.watch_together_unseen(uuid, bigint[])
to authenticated;

-- ---------------------------------------------------------------------------
-- Pushmeldingen (alleen via de server met de service-role-sleutel)
-- ---------------------------------------------------------------------------
create table if not exists public.push_subscriptions (
  endpoint text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- Logboek zodat dezelfde melding nooit twee keer gaat (claimNotification in lib/push/send.ts).
create table if not exists public.push_log (
  recipient uuid not null references auth.users (id) on delete cascade,
  kind text not null,
  ref text not null,
  sent_at timestamptz not null default now(),
  primary key (recipient, kind, ref)
);

alter table public.push_subscriptions enable row level security;
alter table public.push_log enable row level security;
-- Geen policies: de service role negeert RLS, gewone gebruikers kunnen er niet bij.
