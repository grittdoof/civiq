-- ═══════════════════════════════════════════════════════════════
-- 064 — Tâches : une liste par compte, partageable
--
-- Remplace la liste unique par commune (063) : chaque compte a sa
-- propre liste, privée. Son propriétaire peut la partager en entier
-- avec les personnes de son choix (de la même commune) ; elles
-- peuvent ajouter, cocher, commenter et faire un ticket. Seul le
-- propriétaire gère le partage et supprime une tâche.
--
-- • tache_listes          : une liste par compte (créée à la première
--                           ouverture du module)
-- • tache_liste_partages  : (liste, personne)
-- • taches.liste_id       : obligatoire
-- • user_voit_liste(uuid) : module + commune + (propriétaire ou partage)
--   — le super-admin n'a pas d'exception : une liste reste privée.
-- • RLS de taches / tache_commentaires réécrites sur user_voit_liste.
--
-- Idempotente. Les tâches existantes (aucune en production au
-- 2026-12-01) sont rangées dans la liste de leur auteur.
-- Retour arrière : supabase/rollback/064_taches_listes_personnelles_down.sql
-- ═══════════════════════════════════════════════════════════════

create table if not exists public.tache_listes (
  id uuid primary key default gen_random_uuid(),
  commune_id uuid not null references public.communes(id) on delete restrict,
  proprietaire_id uuid,
  created_at timestamptz not null default now()
);

do $$ begin
  alter table public.tache_listes add constraint tache_listes_proprietaire_id_fkey
    foreign key (proprietaire_id) references public.profiles(id) on delete set null;
exception when duplicate_object then null; end $$;

create unique index if not exists uq_tache_listes_proprietaire
  on public.tache_listes (proprietaire_id) where proprietaire_id is not null;

create table if not exists public.tache_liste_partages (
  liste_id uuid not null references public.tache_listes(id) on delete cascade,
  profile_id uuid not null,
  ajoute_par uuid,
  created_at timestamptz not null default now(),
  primary key (liste_id, profile_id)
);

do $$ begin
  alter table public.tache_liste_partages add constraint tache_liste_partages_profile_id_fkey
    foreign key (profile_id) references public.profiles(id) on delete cascade;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.tache_liste_partages add constraint tache_liste_partages_ajoute_par_fkey
    foreign key (ajoute_par) references public.profiles(id) on delete set null;
exception when duplicate_object then null; end $$;

create index if not exists idx_tache_liste_partages_profile on public.tache_liste_partages (profile_id);

-- ─── taches.liste_id ───
alter table public.taches add column if not exists liste_id uuid;

do $$ begin
  alter table public.taches add constraint taches_liste_id_fkey
    foreign key (liste_id) references public.tache_listes(id) on delete restrict;
exception when duplicate_object then null; end $$;

-- Reprise : une liste pour chaque auteur de tâche existante.
insert into public.tache_listes (commune_id, proprietaire_id)
select distinct on (t.created_by) t.commune_id, t.created_by
from public.taches t
where t.liste_id is null and t.created_by is not null
on conflict do nothing;

update public.taches t set liste_id = l.id
from public.tache_listes l
where t.liste_id is null and l.proprietaire_id = t.created_by;

-- Tâches sans auteur (compte supprimé) : écartées, jamais montrées.
update public.taches set deleted_at = coalesce(deleted_at, now())
where liste_id is null;
do $$ begin
  if not exists (select 1 from public.taches where liste_id is null) then
    alter table public.taches alter column liste_id set not null;
  end if;
end $$;

create index if not exists idx_taches_liste_ouvertes on public.taches (liste_id, echeance) where deleted_at is null and fait_at is null;
create index if not exists idx_taches_liste_faites on public.taches (liste_id, fait_at desc) where deleted_at is null and fait_at is not null;

-- ─── Qui voit une liste ───
create or replace function public.user_voit_liste(p_liste uuid)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select public.user_a_module('taches') and exists (
    select 1 from public.tache_listes l
    where l.id = p_liste
      and l.commune_id = public.my_commune_id()
      and (l.proprietaire_id = auth.uid()
           or exists (select 1 from public.tache_liste_partages p where p.liste_id = l.id and p.profile_id = auth.uid()))
  )
$$;

revoke all on function public.user_voit_liste(uuid) from public, anon;
grant execute on function public.user_voit_liste(uuid) to authenticated, service_role;

-- ─── RLS (lecture seule, pour le temps réel) ───
alter table public.tache_listes enable row level security;
alter table public.tache_liste_partages enable row level security;

drop policy if exists tache_listes_select on public.tache_listes;
create policy tache_listes_select on public.tache_listes for select to authenticated
  using (public.user_voit_liste(id));

drop policy if exists tache_liste_partages_select on public.tache_liste_partages;
create policy tache_liste_partages_select on public.tache_liste_partages for select to authenticated
  using (public.user_voit_liste(liste_id));

drop policy if exists taches_select on public.taches;
create policy taches_select on public.taches for select to authenticated
  using (public.user_voit_liste(liste_id));

drop policy if exists tache_commentaires_select on public.tache_commentaires;
create policy tache_commentaires_select on public.tache_commentaires for select to authenticated
  using (exists (select 1 from public.taches t where t.id = tache_id and public.user_voit_liste(t.liste_id)));

revoke all on public.tache_listes, public.tache_liste_partages from anon;
revoke insert, update, delete on public.tache_listes, public.tache_liste_partages from authenticated;
grant select on public.tache_listes, public.tache_liste_partages to authenticated;
