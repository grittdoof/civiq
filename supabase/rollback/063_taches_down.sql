-- Retour arrière de 063_taches.sql
-- ⚠ Supprime les tâches et leurs commentaires : faire un export avant
-- (select * from taches / tache_commentaires) si des données existent.

do $$ begin
  alter publication supabase_realtime drop table public.tache_commentaires;
exception when others then null; end $$;
do $$ begin
  alter publication supabase_realtime drop table public.taches;
exception when others then null; end $$;

drop trigger if exists trg_tickets_taches on public.tickets;
drop function if exists public.taches_suivre_ticket();
drop table if exists public.tache_commentaires;
drop table if exists public.taches;
drop function if exists public.taches_touch();
drop function if exists public.user_a_module(text);

delete from public.profile_module_overrides where module_id = 'taches';
delete from public.commune_modules where module_id = 'taches';
delete from public.modules where id = 'taches';
