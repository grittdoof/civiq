-- ═══════════════════════════════════════════════════════════════
-- Migration 066 — Type de commission (commission thématique / conseil)
--
-- Distingue les commissions thématiques (qui pilotent des projets :
-- Finances, Urbanisme…) des conseils récurrents de gouvernance
-- (Conseil Bureau = élus avec délégation, Conseil Majoritaire =
-- équipe majorité, et plus tard le Conseil Municipal).
--
-- But : regrouper proprement ces instances dans la liste, proposer
-- l'icône/le libellé adapté à la création, et préparer les évolutions
-- (dates prévisionnelles, rappels). Aucune donnée existante n'est
-- modifiée (toutes les commissions actuelles restent « commission »).
--
-- ADDITIVE, idempotente. L'ancien code ne lit pas la colonne ; le
-- nouveau code l'insère → à appliquer AVANT le déploiement.
-- ═══════════════════════════════════════════════════════════════

alter table public.commissions
  add column if not exists type text not null default 'commission';

do $$ begin
  alter table public.commissions
    add constraint commissions_type_check
    check (type in ('commission', 'conseil'));
exception when duplicate_object then null; end $$;
