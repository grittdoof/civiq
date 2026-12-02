-- Retour arrière de 064 : revient à la liste unique par commune (063).
-- Les tâches restent ; leur rattachement à une liste est perdu.

drop policy if exists taches_select on public.taches;
create policy taches_select on public.taches for select to authenticated
  using (commune_id = public.my_commune_id() and public.user_a_module('taches'));

drop policy if exists tache_commentaires_select on public.tache_commentaires;
create policy tache_commentaires_select on public.tache_commentaires for select to authenticated
  using (exists (
    select 1 from public.taches t
    where t.id = tache_id and t.commune_id = public.my_commune_id()
  ) and public.user_a_module('taches'));

drop index if exists idx_taches_liste_ouvertes;
drop index if exists idx_taches_liste_faites;
alter table public.taches drop constraint if exists taches_liste_id_fkey;
alter table public.taches drop column if exists liste_id;
drop table if exists public.tache_liste_partages;
drop table if exists public.tache_listes;
drop function if exists public.user_voit_liste(uuid);
