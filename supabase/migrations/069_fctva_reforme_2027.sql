-- ═══════════════════════════════════════════════════════════════
-- Migration 069 — Réforme du FCTVA (loi de finances pour 2027)
-- Art. 107 du texte adopté le 18/12/2026 (art. L.1615-6 du CGCT) :
--   . 11,404 % : taux de droit commun (16,404 % auparavant) ;
--   . 16,404 % : transition écologique, aménagement de la voirie, certaines
--     dépenses des bâtiments scolaires et des SDIS — comptes fixés par
--     ARRÊTÉ, non paru au 27/12/2026 ;
--   . attributions versées à compter du 01/01/2027 (dépenses 2025 et 2026
--     comprises pour les communes remboursées avec décalage).
-- ⚠ Au 27/12/2026 la loi est devant le Conseil constitutionnel, non promulguée.
--
-- Le taux de droit commun s'applique à tout projet ; un projet peut être
-- déclaré « éligible au taux bonifié » (projects.fctva_bonifie).
-- Miroir TS : tauxFctvaProjet() + calculerPlan() (src/lib/projects/financement.ts).
-- Idempotente. À appliquer AVANT le déploiement du code.
-- ═══════════════════════════════════════════════════════════════

-- ─── 1. Taux de la commune ───
-- Les communes encore à l'ancien taux national sont alignées, une seule fois
-- (à la création de la colonne) : une valeur ressaisie ensuite est conservée.
do $$ begin
  if not exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = 'commune_settings'
                    and column_name = 'taux_fctva_bonifie') then
    alter table public.commune_settings
      add column taux_fctva_bonifie numeric(6,3) not null default 16.404
        constraint commune_settings_fctva_bonifie_check check (taux_fctva_bonifie between 0 and 100);
    update public.commune_settings set taux_fctva = 11.404 where taux_fctva = 16.404;
  end if;
end $$;
alter table public.commune_settings alter column taux_fctva set default 11.404;

comment on column public.commune_settings.taux_fctva is 'Taux FCTVA de droit commun, en % du TTC.';
comment on column public.commune_settings.taux_fctva_bonifie is 'Taux FCTVA bonifié, en % du TTC (projets éligibles).';

-- ─── 2. Projet éligible au taux bonifié ───
alter table public.projects add column if not exists fctva_bonifie boolean not null default false;
comment on column public.projects.fctva_bonifie is
  'Projet déclaré éligible au taux bonifié du FCTVA. Sans effet hors investissement.';

-- ─── 3. Plan de financement : taux selon le projet ───
create or replace function public.project_financement(p_project_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_taux_fctva numeric;
  v_cout_ht    numeric;
  v_cout_ttc   numeric;
  v_engage_ht  numeric;
  v_sollicite  numeric;
  v_accorde    numeric;
  v_aides      numeric;
  v_emprunt    numeric;
  v_af_inv     numeric;
  v_af_fonct   numeric;
  v_fctva      numeric;
  v_part       numeric;
  v_type       text;
begin
  select p.type_code, coalesce(p.emprunt_prevu, 0), coalesce(p.autofinancement_invest, 0),
         coalesce(p.autofinancement_fonct, 0), case when p.fctva_bonifie then coalesce(cs.taux_fctva_bonifie, 16.404)
              else coalesce(cs.taux_fctva, 11.404) end
    into v_type, v_emprunt, v_af_inv, v_af_fonct, v_taux_fctva
    from public.projects p
    left join public.commune_settings cs on cs.commune_id = p.commune_id
   where p.id = p_project_id;
  if v_type is null then return null; end if;

  select coalesce(sum(coalesce(case when etat = 'previsionnel' then montant_prevu_ht else coalesce(montant_reel_ht, montant_prevu_ht) end, 0)), 0),
         coalesce(sum(coalesce(case when etat = 'previsionnel' then montant_prevu_ttc else coalesce(montant_reel_ttc, montant_prevu_ttc) end, 0)), 0),
         coalesce(sum(case when etat in ('engage', 'mandate') then coalesce(montant_reel_ht, montant_prevu_ht, 0) else 0 end), 0)
    into v_cout_ht, v_cout_ttc, v_engage_ht
    from public.project_budget_lines
   where project_id = p_project_id and deleted_at is null and sens = 'depense';

  select coalesce(sum(case when statut in ('demandee', 'ar_recu', 'accordee', 'soldee') then coalesce(montant_demande, 0) else 0 end), 0),
         coalesce(sum(case when statut in ('accordee', 'soldee') then coalesce(montant_obtenu, montant_demande, 0) else 0 end), 0),
         coalesce(sum(case when statut in ('accordee', 'soldee') then coalesce(montant_obtenu, montant_demande, 0)
                           when statut in ('demandee', 'ar_recu') then coalesce(montant_demande, 0) else 0 end), 0)
    into v_sollicite, v_accorde, v_aides
    from public.financings
   where project_id = p_project_id and deleted_at is null;

  v_fctva := case when v_type = 'investissement' then round(v_cout_ttc * v_taux_fctva / 100, 2) else 0 end;
  v_part := v_cout_ht - v_aides;

  return jsonb_build_object(
    'cout_total_ht', v_cout_ht,
    'cout_total_ttc', v_cout_ttc,
    'engage_ht', v_engage_ht,
    'subventions_sollicitees', v_sollicite,
    'subventions_accordees', v_accorde,
    'aides_retenues', v_aides,
    'emprunt', v_emprunt,
    'fctva', v_fctva,
    'taux_fctva', v_taux_fctva,
    'autofinancement_invest', v_af_inv,
    'autofinancement_fonct', v_af_fonct,
    'reste_a_financer', round(v_cout_ttc - v_aides - v_fctva - v_emprunt - v_af_inv - v_af_fonct, 2),
    'part_commune_ht', v_part,
    'part_commune_pct', case when v_cout_ht > 0 then round(100 * v_part / v_cout_ht, 2) end,
    'aides_pct', case when v_cout_ht > 0 then round(100 * v_aides / v_cout_ht, 2) end,
    'controle_part_commune_ok', case when v_cout_ht > 0 then v_part >= 0.2 * v_cout_ht end,
    'part_commune_manquante', case when v_cout_ht > 0 then greatest(0, round(0.2 * v_cout_ht - v_part, 2)) end,
    'controle_aides_ok', case when v_cout_ht > 0 then v_aides <= 0.8 * v_cout_ht end,
    'aides_depassement', case when v_cout_ht > 0 then greatest(0, round(v_aides - 0.8 * v_cout_ht, 2)) end
  );
end
$$;
revoke execute on function public.project_financement(uuid) from public, anon, authenticated;
grant execute on function public.project_financement(uuid) to service_role;
