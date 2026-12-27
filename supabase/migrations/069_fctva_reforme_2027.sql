-- ═══════════════════════════════════════════════════════════════
-- Migration 069 — Réforme du FCTVA (loi de finances pour 2027)
-- Source : Maire-info, « Ce que contient finalement le budget 2027 :
-- du FCTVA à la CPEB… » (18/12/2026).
--
--   1. Taux de droit commun réduit : 16,404 % → 11,404 %.
--   2. Taux bonifié 16,404 % conservé pour les dépenses « prioritaires » :
--      dépenses vertes, voirie, rénovation des bâtiments scolaires,
--      modernisation des Sdis. Saisi ligne par ligne (fctva_prioritaire).
--   3. Rétroactivité : dépenses engagées en 2025 et 2026, FCTVA versé dès 2027.
--
-- Miroir TS : src/lib/projects/financement.ts (calculerPlan). Toute évolution
-- se fait des deux côtés. Idempotente. Retour arrière : rollback/069.
-- ═══════════════════════════════════════════════════════════════

-- ─── 1. Taux par commune ───
alter table public.commune_settings
  add column if not exists taux_fctva_prioritaire numeric(6,3) not null default 16.404;

do $$ begin
  alter table public.commune_settings add constraint commune_settings_fctva_prioritaire_check
    check (taux_fctva_prioritaire between 0 and 100);
exception when duplicate_object then null; end $$;

comment on column public.commune_settings.taux_fctva is
  'Taux FCTVA de droit commun, en % du TTC (11,404 % depuis la réforme 2027 ; 16,404 % avant).';
comment on column public.commune_settings.taux_fctva_prioritaire is
  'Taux FCTVA bonifié, en % du TTC, pour les dépenses prioritaires (voirie, bâtiments scolaires, Sdis, dépenses vertes).';

-- Le défaut passe au nouveau taux ; les communes qui avaient encore l'ancien
-- défaut (16,404 %) sont alignées. Une valeur saisie différemment est conservée.
alter table public.commune_settings alter column taux_fctva set default 11.404;
update public.commune_settings set taux_fctva = 11.404 where taux_fctva = 16.404;

-- ─── 2. Dépense prioritaire, ligne par ligne ───
alter table public.project_budget_lines
  add column if not exists fctva_prioritaire boolean not null default false;

comment on column public.project_budget_lines.fctva_prioritaire is
  'Dépense prioritaire (voirie, rénovation de bâtiments scolaires, Sdis, dépense verte) : FCTVA au taux bonifié. Sans effet hors investissement.';

-- ─── 3. Fonction de plan de financement (miroir de financement.ts) ───
create or replace function public.project_financement(p_project_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_taux_fctva  numeric;
  v_taux_prio   numeric;
  v_cout_ht     numeric;
  v_cout_ttc    numeric;
  v_engage_ht   numeric;
  v_sollicite   numeric;
  v_accorde     numeric;
  v_aides       numeric;
  v_emprunt     numeric;
  v_af_inv      numeric;
  v_af_fonct    numeric;
  v_fctva_std   numeric := 0;
  v_fctva_prio  numeric := 0;
  v_part        numeric;
  v_type        text;
begin
  select p.type_code, coalesce(p.emprunt_prevu, 0), coalesce(p.autofinancement_invest, 0),
         coalesce(p.autofinancement_fonct, 0),
         coalesce(cs.taux_fctva, 11.404), coalesce(cs.taux_fctva_prioritaire, 16.404)
    into v_type, v_emprunt, v_af_inv, v_af_fonct, v_taux_fctva, v_taux_prio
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

  -- FCTVA : calculé ligne par ligne sur le TTC, arrondi à la ligne (comme le TS).
  if v_type = 'investissement' then
    select coalesce(sum(round(l.ttc * v_taux_fctva / 100, 2)) filter (where not l.prioritaire), 0),
           coalesce(sum(round(l.ttc * v_taux_prio / 100, 2)) filter (where l.prioritaire), 0)
      into v_fctva_std, v_fctva_prio
      from (
        select fctva_prioritaire as prioritaire,
               coalesce(case when etat = 'previsionnel' then montant_prevu_ttc
                             else coalesce(montant_reel_ttc, montant_prevu_ttc) end, 0) as ttc
          from public.project_budget_lines
         where project_id = p_project_id and deleted_at is null and sens = 'depense'
      ) l;
  end if;

  select coalesce(sum(case when statut in ('demandee', 'ar_recu', 'accordee', 'soldee') then coalesce(montant_demande, 0) else 0 end), 0),
         coalesce(sum(case when statut in ('accordee', 'soldee') then coalesce(montant_obtenu, montant_demande, 0) else 0 end), 0),
         coalesce(sum(case when statut in ('accordee', 'soldee') then coalesce(montant_obtenu, montant_demande, 0)
                           when statut in ('demandee', 'ar_recu') then coalesce(montant_demande, 0) else 0 end), 0)
    into v_sollicite, v_accorde, v_aides
    from public.financings
   where project_id = p_project_id and deleted_at is null;

  v_part := v_cout_ht - v_aides;

  return jsonb_build_object(
    'cout_total_ht', v_cout_ht,
    'cout_total_ttc', v_cout_ttc,
    'engage_ht', v_engage_ht,
    'subventions_sollicitees', v_sollicite,
    'subventions_accordees', v_accorde,
    'aides_retenues', v_aides,
    'emprunt', v_emprunt,
    'fctva', v_fctva_std + v_fctva_prio,
    'fctva_prioritaire', v_fctva_prio,
    'taux_fctva', v_taux_fctva,
    'taux_fctva_prioritaire', v_taux_prio,
    'autofinancement_invest', v_af_inv,
    'autofinancement_fonct', v_af_fonct,
    'reste_a_financer', round(v_cout_ttc - v_aides - (v_fctva_std + v_fctva_prio) - v_emprunt - v_af_inv - v_af_fonct, 2),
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
