-- Retour arrière de 069 : rétablit la fonction de 041 (taux unique, 16,404 %)
-- et retire les colonnes ajoutées. Les taux saisis par les communes sont
-- ramenés à 16,404 % seulement s'ils valaient le nouveau défaut (11,404 %).
drop function if exists public.project_financement(uuid);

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
         coalesce(p.autofinancement_fonct, 0), coalesce(cs.taux_fctva, 16.404)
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


update public.commune_settings set taux_fctva = 16.404 where taux_fctva = 11.404;
alter table public.commune_settings alter column taux_fctva set default 16.404;
alter table public.commune_settings drop constraint if exists commune_settings_fctva_prioritaire_check;
alter table public.commune_settings drop column if exists taux_fctva_prioritaire;
alter table public.project_budget_lines drop column if exists fctva_prioritaire;
