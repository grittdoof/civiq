-- ═══════════════════════════════════════════════════════════════
-- Migration 069 — Budget : dépenses non prévues au départ
--
-- project_budget_lines.imprevu : repère d'une dépense apparue en cours
-- de projet (aléa de chantier, lot ajouté). Information seulement : la
-- dépense compte toujours dans le budget et dans project_financement().
-- Le masquage d'une dépense à l'écran est une simulation côté
-- navigateur, jamais enregistrée.
--
-- ADDITIVE, idempotente. À appliquer AVANT le déploiement du code (la
-- page projet lit la colonne) ; l'ancien code ne la lit pas.
-- Retour arrière : supabase/rollback/069_budget_depenses_imprevues_down.sql
-- ═══════════════════════════════════════════════════════════════

alter table public.project_budget_lines
  add column if not exists imprevu boolean not null default false;

comment on column public.project_budget_lines.imprevu is
  'Dépense non prévue au départ (aléa, lot ajouté). N''exclut pas la ligne des calculs.';
