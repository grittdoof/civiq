-- Retour arrière de 065 : retire les thématiques et la mention « urgent ».
-- ⚠ Perd le classement par thématique et les mentions « urgent » saisis.
do $$ begin
  if exists (select 1 from pg_publication_tables
             where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tache_thematiques') then
    alter publication supabase_realtime drop table public.tache_thematiques;
  end if;
end $$;
alter table public.taches drop constraint if exists taches_thematique_id_fkey;
drop index if exists public.taches_thematique_idx;
alter table public.taches drop column if exists thematique_id;
alter table public.taches drop column if exists urgent;
drop function if exists public.tache_thematiques_seed(uuid);
drop table if exists public.tache_thematiques;
