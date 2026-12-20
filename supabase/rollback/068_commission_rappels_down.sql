-- Retour arrière de la migration 068 — rappels de commission.

alter table public.commission_sessions
  drop column if exists prepa_rappel_sent_at,
  drop column if exists membres_rappel_sent_at;

alter table public.commune_settings
  drop column if exists commission_rappel_prepa_jours,
  drop column if exists commission_rappel_membres_jours;
