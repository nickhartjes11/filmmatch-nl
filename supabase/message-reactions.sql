-- FilmMatch: met een emoji reageren op een bericht in een gesprek.
--
-- Zo zet je dit aan: Supabase > SQL Editor > New query, plak dit HELE bestand en klik op Run.
-- Je mag het gerust vaker draaien: er gaan geen berichten of emoji's verloren.
-- Nodig: messages.sql (gesprekken) staat al in de database.

create table if not exists public.fm_reactions (
  message_id bigint not null references public.fm_messages (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  -- Een naam in plaats van het tekentje zelf; de site kiest het plaatje erbij.
  emoji text not null check (emoji in ('heart', 'laugh', 'wow', 'sad', 'like', 'popcorn')),
  created_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.fm_reactions enable row level security;
-- Met opzet geen policies: alles gaat via de functies hieronder.
revoke all on public.fm_reactions from public, anon, authenticated;

-- Emoji zetten of vervangen; zonder emoji (null) haal je hem weg.
create or replace function public.fm_set_reaction(p_message_id bigint, p_emoji text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  me uuid := auth.uid();
  other uuid;
begin
  -- Alleen bij een bericht uit je eigen gesprek dat je niet hebt verwijderd.
  select case when m.sender = me then m.recipient else m.sender end into other
  from public.fm_messages m
  where m.id = p_message_id and me in (m.sender, m.recipient)
    and m.id > coalesce((
      select s.cleared_id from public.fm_chat_state s
      where s.user_id = me and s.movie_id = m.movie_id
        and s.friend_id = case when m.sender = me then m.recipient else m.sender end
    ), 0);
  if me is null or other is null then
    raise exception 'Dit bericht bestaat niet' using errcode = '42501';
  end if;
  if p_emoji is null then
    delete from public.fm_reactions r where r.message_id = p_message_id and r.user_id = me;
    return;
  end if;
  if not exists (select 1 from public.fm_mutual_friends() f where f.id = other)
    or exists (
      select 1 from public.fm_blocks b
      where (b.blocker = me and b.blocked = other) or (b.blocker = other and b.blocked = me)
    ) then
    raise exception 'Je kunt hier niet op reageren' using errcode = '42501';
  end if;
  insert into public.fm_reactions (message_id, user_id, emoji)
  values (p_message_id, me, p_emoji)
  on conflict (message_id, user_id) do update set emoji = excluded.emoji, created_at = now();
end;
$$;

-- Alle emoji's bij de berichten die je in dit gesprek ziet.
create or replace function public.fm_chat_reactions(p_friend uuid, p_movie_id bigint)
returns table (message_id bigint, mine boolean, emoji text)
language sql
stable
security definer
set search_path = ''
as $$
  select r.message_id, r.user_id = auth.uid(), r.emoji
  from public.fm_chat_messages(p_friend, p_movie_id) m
  join public.fm_reactions r on r.message_id = m.id
  order by r.message_id, r.created_at;
$$;

-- Alleen voor ingelogde gebruikers.
revoke execute on function public.fm_set_reaction(bigint, text), public.fm_chat_reactions(uuid, bigint) from public, anon;
grant execute on function public.fm_set_reaction(bigint, text), public.fm_chat_reactions(uuid, bigint) to authenticated;

-- Zorgt dat de site de nieuwe functies meteen ziet.
notify pgrst, 'reload schema';
