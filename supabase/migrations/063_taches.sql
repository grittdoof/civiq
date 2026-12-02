-- ═══════════════════════════════════════════════════════════════
-- 063 — Module « Tâches » : la liste de tâches partagée de la mairie
--
-- Une liste unique par commune, commune à toutes les personnes qui ont
-- le module (ex. secrétaire générale et maire). Une tâche = un objet,
-- une échéance facultative, une personne « pour » facultative, des
-- commentaires. Cochée = rayée. Elle peut devenir un ticket
-- d'intervention : elle se coche alors toute seule quand le ticket est
-- résolu ou clos (et se décoche s'il est rouvert).
--
-- • modules            : 'taches' au catalogue, sans activation auto.
-- • user_a_module(text): l'utilisateur courant a-t-il ce module ?
--   (super-admin ; sinon admin/éditeur, module actif sur sa commune,
--   pas d'override désactivant) — sert à la RLS (temps réel).
-- • taches, tache_commentaires : écriture par le service role
--   uniquement ; lecture RLS pour le temps réel.
-- • Suppression logique (deleted_at) ; FK vers profiles en SET NULL.
--
-- Additive et idempotente. Retour arrière :
-- supabase/rollback/063_taches_down.sql
-- ═══════════════════════════════════════════════════════════════

insert into public.modules (id, name, tagline, description, icon, category, is_available, is_beta, display_order)
values (
  'taches',
  'Tâches',
  'La liste de tâches partagée de la mairie',
  'Une liste de tâches simple et commune (secrétariat général, maire…) : objet, échéance, commentaires, case à cocher. Une tâche peut devenir un ticket d''intervention.',
  'ListTodo',
  'pilotage',
  true,
  true,
  25
)
on conflict (id) do nothing;

create or replace function public.user_a_module(p_module text)
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select case
    when public.my_role() = 'super_admin' then true
    when public.my_role() not in ('admin', 'editor') then false
    else exists (
      select 1 from public.commune_modules cm
      where cm.commune_id = public.my_commune_id() and cm.module_id = p_module
    ) and not exists (
      select 1 from public.profile_module_overrides o
      where o.profile_id = auth.uid() and o.module_id = p_module and o.enabled = false
    )
  end
$$;

revoke all on function public.user_a_module(text) from public, anon;
grant execute on function public.user_a_module(text) to authenticated, service_role;

-- ─── Tâches ───
create table if not exists public.taches (
  id uuid primary key default gen_random_uuid(),
  commune_id uuid not null references public.communes(id) on delete restrict,
  objet text not null,
  echeance date,
  pour_id uuid,
  fait_at timestamptz,
  fait_par uuid,
  fait_auto boolean not null default false,
  ticket_id uuid,
  created_by uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  deleted_by uuid
);

do $$ begin
  alter table public.taches add constraint taches_objet_chk check (char_length(btrim(objet)) between 1 and 300);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.taches add constraint taches_pour_id_fkey foreign key (pour_id) references public.profiles(id) on delete set null;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.taches add constraint taches_fait_par_fkey foreign key (fait_par) references public.profiles(id) on delete set null;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.taches add constraint taches_created_by_fkey foreign key (created_by) references public.profiles(id) on delete set null;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.taches add constraint taches_deleted_by_fkey foreign key (deleted_by) references public.profiles(id) on delete set null;
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.taches add constraint taches_ticket_id_fkey foreign key (ticket_id) references public.tickets(id) on delete set null;
exception when duplicate_object then null; end $$;

create index if not exists idx_taches_commune_ouvertes on public.taches (commune_id, echeance) where deleted_at is null and fait_at is null;
create index if not exists idx_taches_commune_faites on public.taches (commune_id, fait_at desc) where deleted_at is null and fait_at is not null;
create index if not exists idx_taches_ticket on public.taches (ticket_id) where ticket_id is not null;

-- ─── Commentaires ───
create table if not exists public.tache_commentaires (
  id uuid primary key default gen_random_uuid(),
  tache_id uuid not null references public.taches(id) on delete restrict,
  auteur_id uuid,
  contenu text not null,
  created_at timestamptz not null default now(),
  deleted_at timestamptz
);

do $$ begin
  alter table public.tache_commentaires add constraint tache_commentaires_contenu_chk check (char_length(btrim(contenu)) between 1 and 4000);
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.tache_commentaires add constraint tache_commentaires_auteur_id_fkey foreign key (auteur_id) references public.profiles(id) on delete set null;
exception when duplicate_object then null; end $$;

create index if not exists idx_tache_commentaires_tache on public.tache_commentaires (tache_id, created_at);

-- ─── updated_at ───
create or replace function public.taches_touch()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

drop trigger if exists trg_taches_touch on public.taches;
create trigger trg_taches_touch before update on public.taches
  for each row execute function public.taches_touch();

-- ─── Ticket résolu / clos → tâche cochée ; rouvert → décochée ───
create or replace function public.taches_suivre_ticket()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  fini_avant boolean := old.statut::text in ('resolu', 'clos');
  fini_apres boolean := new.statut::text in ('resolu', 'clos');
begin
  if fini_apres and not fini_avant then
    update public.taches
       set fait_at = now(), fait_par = null, fait_auto = true
     where ticket_id = new.id and fait_at is null and deleted_at is null;
  elsif fini_avant and not fini_apres then
    update public.taches
       set fait_at = null, fait_par = null, fait_auto = false
     where ticket_id = new.id and fait_auto and deleted_at is null;
  end if;
  return new;
end $$;

drop trigger if exists trg_tickets_taches on public.tickets;
create trigger trg_tickets_taches after update of statut on public.tickets
  for each row execute function public.taches_suivre_ticket();

-- ─── RLS : lecture seule (temps réel) ; écritures en service role ───
alter table public.taches enable row level security;
alter table public.tache_commentaires enable row level security;

drop policy if exists taches_select on public.taches;
create policy taches_select on public.taches for select to authenticated
  using (commune_id = public.my_commune_id() and public.user_a_module('taches'));

drop policy if exists tache_commentaires_select on public.tache_commentaires;
create policy tache_commentaires_select on public.tache_commentaires for select to authenticated
  using (exists (
    select 1 from public.taches t
    where t.id = tache_id and t.commune_id = public.my_commune_id()
  ) and public.user_a_module('taches'));

revoke all on public.taches, public.tache_commentaires from anon;
revoke insert, update, delete on public.taches, public.tache_commentaires from authenticated;
grant select on public.taches, public.tache_commentaires to authenticated;

-- ─── Temps réel ───
do $$ begin
  alter publication supabase_realtime add table public.taches;
exception when duplicate_object then null; when undefined_object then null; end $$;
do $$ begin
  alter publication supabase_realtime add table public.tache_commentaires;
exception when duplicate_object then null; when undefined_object then null; end $$;
