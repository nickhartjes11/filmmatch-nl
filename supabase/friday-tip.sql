-- De vrijdagtip: elke vrijdag één film voor vanavond als pushmelding (app/api/cron/friday-tip).
-- Uitvoeren in Supabase > SQL Editor. Kan veilig vaker worden uitgevoerd.
-- Staat standaard aan voor wie meldingen aan heeft; uitzetten kan bij Profiel > Instellingen > Meldingen.

alter table public.profiles
  add column if not exists notify_friday boolean not null default true;
