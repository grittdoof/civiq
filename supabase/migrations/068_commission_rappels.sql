-- ═══════════════════════════════════════════════════════════════
-- Migration 068 — Rappels automatiques avant séance de commission (Lot 3)
--
-- • commission_sessions : suivi des deux rappels (une seule fois chacun)
--   - prepa_rappel_sent_at   : rappel « préparation » au responsable
--   - membres_rappel_sent_at : rappel de convocation aux membres
-- • commune_settings : délais réglables par commune (défauts 10 j / 2 j)
--
-- ADDITIVE, idempotente. L'ancien code ne lit pas ces colonnes.
-- ═══════════════════════════════════════════════════════════════

alter table public.commission_sessions
  add column if not exists prepa_rappel_sent_at   timestamptz,
  add column if not exists membres_rappel_sent_at timestamptz;

alter table public.commune_settings
  add column if not exists commission_rappel_prepa_jours   integer not null default 10,
  add column if not exists commission_rappel_membres_jours integer not null default 2;
