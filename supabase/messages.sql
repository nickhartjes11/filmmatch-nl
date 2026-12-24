-- FilmMatch: privégesprekken tussen twee vrienden, per film.
--
-- Zo zet je dit aan: Supabase > SQL Editor > New query, plak dit HELE bestand en klik op Run.
-- Je mag het gerust vaker draaien: er gaan geen berichten of andere gegevens verloren.
--
-- Veilig opgezet: niemand kan de tabellen rechtstreeks lezen of wijzigen. Alles gaat via de functies
-- hieronder, en die kijken altijd eerst wie er is ingelogd.
-- Nodig: de bestaande functie fm_mutual_friends (vriendenlijst van de ingelogde gebruiker).

-- ---------------------------------------------------------------------------
-- Tabellen
-- ---------------------------------------------------------------------------
create table if not exists public.fm_messages (
  id bigint generated always as identity primary key,
  sender uuid not null references auth.users (id) on delete cascade,
  recipient uuid not null references auth.users (id) on delete cascade,
  movie_id bigint not null,
  body text not null check (char_length(body) between 1 and 1000),
  created_at timestamptz not null default now(),
  -- Wanneer de server de melding verstuurde, zodat dat maar één keer gebeurt.
  notified_at timestamptz,
  check (sender <> recipient)
);

create index if not exists fm_messages_sender_idx on public.fm_messages (sender, recipient, movie_id, id);
create index if not exists fm_messages_recipient_idx on public.fm_messages (recipient, sender, movie_id, id);

-- Per persoon en gesprek: tot waar gelezen, tot waar verwijderd, en of de meldingen uit staan.
create table if not exists public.fm_chat_state (
  user_id uuid not null references auth.users (id) on delete cascade,
  friend_id uuid not null references auth.users (id) on delete cascade,
  movie_id bigint not null,
  last_read_id bigint not null default 0,
  cleared_id bigint not null default 0,
  muted boolean not null default false,
  primary key (user_id, friend_id, movie_id)
);

create table if not exists public.fm_blocks (
  blocker uuid not null references auth.users (id) on delete cascade,
  blocked uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked)
);

alter table public.fm_messages enable row level security;
alter table public.fm_chat_state enable row level security;
alter table public.fm_blocks enable row level security;
-- Met opzet geen policies: gewone gebruikers kunnen nergens rechtstreeks bij.
revoke all on public.fm_messages, public.fm_chat_state, public.fm_blocks from public, anon, authenticated;
-- De server heeft dit nodig om een melding te sturen.
grant select, update on public.fm_messages to service_role;
grant select on public.fm_chat_state, public.fm_blocks to service_role;

-- ---------------------------------------------------------------------------
-- Functies
-- ---------------------------------------------------------------------------

-- Bericht sturen. Kan alleen naar een vriend, en niet als een van beiden de ander blokkeerde.
create or replace function public.fm_send_message(p_friend uuid, p_movie_id bigint, p_body text)
returns table (id bigint, created_at timestamptz)
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  clean text := btrim(p_body, E' \t\r\n');
begin
  if me is null or p_friend is null or p_friend = me or p_movie_id is null or p_movie_id <= 0 then
    raise exception 'Ongeldig bericht' using errcode = '22023';
  end if;
  if clean is null or char_length(clean) not between 1 and 1000 then
    raise exception 'Een bericht heeft 1 tot 1000 tekens' using errcode = '22023';
  end if;
  if not exists (select 1 from public.fm_mutual_friends() f where f.id = p_friend)
    or exists (
      select 1 from public.fm_blocks b
      where (b.blocker = me and b.blocked = p_friend) or (b.blocker = p_friend and b.blocked = me)
    ) then
    raise exception 'Je kunt deze persoon geen bericht sturen' using errcode = '42501';
  end if;
  -- Rem tegen spam: hooguit 20 berichten per minuut.
  if (select count(*) from public.fm_messages m where m.sender = me and m.created_at > now() - interval '1 minute') >= 20 then
    raise exception 'Even rustig aan' using errcode = '54000';
  end if;
  return query
    insert into public.fm_messages as m (sender, recipient, movie_id, body)
    values (me, p_friend, p_movie_id, clean)
    returning m.id, m.created_at;
end;
$$;

-- De laatste 200 berichten van één gesprek, oudste eerst.
create or replace function public.fm_chat_messages(p_friend uuid, p_movie_id bigint)
returns table (id bigint, mine boolean, body text, created_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select r.id, r.mine, r.body, r.created_at
  from (
    select m.id, m.sender = auth.uid() as mine, m.body, m.created_at
    from public.fm_messages m
    where m.movie_id = p_movie_id
      and ((m.sender = auth.uid() and m.recipient = p_friend) or (m.sender = p_friend and m.recipient = auth.uid()))
      and m.id > coalesce((
        select s.cleared_id from public.fm_chat_state s
        where s.user_id = auth.uid() and s.friend_id = p_friend and s.movie_id = p_movie_id
      ), 0)
    order by m.id desc
    limit 200
  ) r
  order by r.id;
$$;

-- Al je gesprekken, nieuwste eerst.
create or replace function public.fm_chats()
returns table (
  friend_id uuid, display_name text, movie_id bigint, last_body text, last_mine boolean, last_at timestamptz,
  message_count bigint, unread bigint, muted boolean
)
language sql
stable
security definer
set search_path = ''
as $$
  with mine as (
    select case when m.sender = auth.uid() then m.recipient else m.sender end as other,
           m.movie_id, m.id, m.body, m.sender = auth.uid() as from_me, m.created_at
    from public.fm_messages m
    where auth.uid() in (m.sender, m.recipient)
  ), visible as (
    select v.*, coalesce(s.last_read_id, 0) as read_id, coalesce(s.muted, false) as is_muted
    from mine v
    left join public.fm_chat_state s
      on s.user_id = auth.uid() and s.friend_id = v.other and s.movie_id = v.movie_id
    where v.id > coalesce(s.cleared_id, 0)
  )
  select v.other, p.display_name, v.movie_id,
         (array_agg(v.body order by v.id desc))[1],
         (array_agg(v.from_me order by v.id desc))[1],
         max(v.created_at),
         count(*),
         count(*) filter (where not v.from_me and v.id > v.read_id),
         bool_or(v.is_muted)
  from visible v
  left join public.profiles p on p.id = v.other
  group by v.other, p.display_name, v.movie_id
  order by max(v.id) desc
  limit 200;
$$;

create or replace function public.fm_mark_chat_read(p_friend uuid, p_movie_id bigint, p_up_to bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  newest bigint;
begin
  -- Alleen tot een bericht dat echt in dit gesprek staat.
  select max(m.id) into newest from public.fm_messages m
  where m.sender = p_friend and m.recipient = me and m.movie_id = p_movie_id and m.id <= p_up_to;
  if newest is null then return; end if;
  insert into public.fm_chat_state as s (user_id, friend_id, movie_id, last_read_id)
  values (me, p_friend, p_movie_id, newest)
  on conflict (user_id, friend_id, movie_id) do update set last_read_id = greatest(s.last_read_id, excluded.last_read_id);
end;
$$;

create or replace function public.fm_set_chat_muted(p_friend uuid, p_movie_id bigint, p_muted boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if auth.uid() is null then raise exception 'Niet ingelogd' using errcode = '42501'; end if;
  insert into public.fm_chat_state (user_id, friend_id, movie_id, muted)
  values (auth.uid(), p_friend, p_movie_id, coalesce(p_muted, false))
  on conflict (user_id, friend_id, movie_id) do update set muted = excluded.muted;
end;
$$;

-- Gesprek verwijderen: het verdwijnt bij jou. Hebben jullie het allebei verwijderd, dan is het echt weg.
create or replace function public.fm_delete_chat(p_friend uuid, p_movie_id bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  newest bigint;
  theirs bigint;
begin
  select max(m.id) into newest from public.fm_messages m
  where m.movie_id = p_movie_id
    and ((m.sender = me and m.recipient = p_friend) or (m.sender = p_friend and m.recipient = me));
  if newest is null then return; end if;
  insert into public.fm_chat_state as s (user_id, friend_id, movie_id, last_read_id, cleared_id)
  values (me, p_friend, p_movie_id, newest, newest)
  on conflict (user_id, friend_id, movie_id) do update
    set last_read_id = greatest(s.last_read_id, excluded.last_read_id), cleared_id = excluded.cleared_id;
  select s.cleared_id into theirs from public.fm_chat_state s
  where s.user_id = p_friend and s.friend_id = me and s.movie_id = p_movie_id;
  delete from public.fm_messages m
  where m.movie_id = p_movie_id and m.id <= least(newest, coalesce(theirs, 0))
    and ((m.sender = me and m.recipient = p_friend) or (m.sender = p_friend and m.recipient = me));
end;
$$;

create or replace function public.fm_set_blocked(p_person uuid, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
begin
  if me is null or p_person is null or p_person = me then raise exception 'Ongeldig verzoek' using errcode = '22023'; end if;
  if p_blocked then
    insert into public.fm_blocks (blocker, blocked) values (me, p_person) on conflict do nothing;
  else
    delete from public.fm_blocks b where b.blocker = me and b.blocked = p_person;
  end if;
end;
$$;

-- Wie jij hebt geblokkeerd. Wie jou blokkeerde, krijg je nooit te zien.
create or replace function public.fm_my_blocks()
returns table (id uuid)
language sql
stable
security definer
set search_path = ''
as $$
  select b.blocked from public.fm_blocks b where b.blocker = auth.uid();
$$;

-- Alleen voor ingelogde gebruikers.
revoke execute on function
  public.fm_send_message(uuid, bigint, text), public.fm_chat_messages(uuid, bigint), public.fm_chats(),
  public.fm_mark_chat_read(uuid, bigint, bigint), public.fm_set_chat_muted(uuid, bigint, boolean),
  public.fm_delete_chat(uuid, bigint), public.fm_set_blocked(uuid, boolean), public.fm_my_blocks()
from public, anon;
grant execute on function
  public.fm_send_message(uuid, bigint, text), public.fm_chat_messages(uuid, bigint), public.fm_chats(),
  public.fm_mark_chat_read(uuid, bigint, bigint), public.fm_set_chat_muted(uuid, bigint, boolean),
  public.fm_delete_chat(uuid, bigint), public.fm_set_blocked(uuid, boolean), public.fm_my_blocks()
to authenticated;

-- Zorgt dat de site de nieuwe functies meteen ziet.
notify pgrst, 'reload schema';
