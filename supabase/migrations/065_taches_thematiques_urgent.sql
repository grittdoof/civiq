-- ═══════════════════════════════════════════════════════════════
-- 065 — Tâches : thématiques (RH, Finances…) et mention « urgent »
--
-- • tache_thematiques : liste propre à chaque commune, partagée par
--   toutes les listes de tâches de la commune. Créée à la première
--   ouverture (tache_thematiques_seed), enrichie depuis l'écran.
-- • taches.thematique_id (facultatif), taches.urgent (rouge à l'écran).
-- Additive, rejouable. Retour arrière : supabase/rollback/065_…_down.sql
-- ═══════════════════════════════════════════════════════════════

create table if not exists public.tache_thematiques (
  id          uuid primary key default gen_random_uuid(),
  commune_id  uuid not null references public.communes(id) on delete restrict,
  nom         text not null check (char_length(btrim(nom)) between 1 and 40),
  couleur     text not null default 'gris'
              check (couleur in ('marine','bleu','sarcelle','vert','ambre','prune','gris')),
  ordre       integer not null default 100,
  created_by  uuid,
  created_at  timestamptz not null default now(),
  deleted_at  timestamptz,
  deleted_by  uuid
);

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'tache_thematiques_created_by_fkey') then
    alter table public.tache_thematiques add constraint tache_thematiques_created_by_fkey
      foreign key (created_by) references public.profiles(id) on delete set null;
  end if;
  if not exists (select 1 from pg_constraint where conname = 'tache_thematiques_deleted_by_fkey') then
    alter table public.tache_thematiques add constraint tache_thematiques_deleted_by_fkey
      foreign key (deleted_by) references public.profiles(id) on delete set null;
  end if;
end $$;

-- Un nom par commune (sans tenir compte de la casse), hors thématiques retirées.
create unique index if not exists tache_thematiques_nom_uniq
  on public.tache_thematiques (commune_id, lower(btrim(nom))) where deleted_at is null;
create index if not exists tache_thematiques_commune_idx on public.tache_thematiques (commune_id, ordre);

alter table public.taches add column if not exists thematique_id uuid;
alter table public.taches add column if not exists urgent boolean not null default false;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'taches_thematique_id_fkey') then
    alter table public.taches add constraint taches_thematique_id_fkey
      foreign key (thematique_id) references public.tache_thematiques(id) on delete set null;
  end if;
end $$;
create index if not exists taches_thematique_idx on public.taches (thematique_id) where thematique_id is not null;

-- Thématiques proposées par défaut (une seule fois par commune).
create or replace function public.tache_thematiques_seed(p_commune uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if exists (select 1 from public.tache_thematiques where commune_id = p_commune) then
    return;
  end if;
  insert into public.tache_thematiques (commune_id, nom, couleur, ordre) values
    (p_commune, 'RH',                        'prune',    10),
    (p_commune, 'Finances',                  'vert',     20),
    (p_commune, 'Conseil municipal',         'marine',   30),
    (p_commune, 'Urbanisme & travaux',       'ambre',    40),
    (p_commune, 'Écoles & jeunesse',         'bleu',     50),
    (p_commune, 'Associations & vie locale', 'sarcelle', 60),
    (p_commune, 'Administration générale',   'gris',     70)
  on conflict do nothing;
end $$;

revoke all on function public.tache_thematiques_seed(uuid) from public, anon, authenticated;
grant execute on function public.tache_thematiques_seed(uuid) to service_role;

-- Lecture (temps réel) : comptes de la commune qui ont le module. Écritures : service role.
alter table public.tache_thematiques enable row level security;
drop policy if exists tache_thematiques_select on public.tache_thematiques;
create policy tache_thematiques_select on public.tache_thematiques for select to authenticated
  using (commune_id = public.my_commune_id() and public.user_a_module('taches'));
revoke all on public.tache_thematiques from anon;
revoke insert, update, delete on public.tache_thematiques from authenticated;
grant select on public.tache_thematiques to authenticated;

do $$ begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'tache_thematiques'
  ) then
    alter publication supabase_realtime add table public.tache_thematiques;
  end if;
end $$;
