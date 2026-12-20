-- ═══════════════════════════════════════════════════════════════
-- Migration 067 — Suivi de l'envoi des dates prévisionnelles (Lot 2)
--
-- Trace le dernier envoi groupé des « dates prévisionnelles » d'une
-- commission (email + .ics annuel aux membres pour bloquer l'agenda).
-- Sert à afficher « dates envoyées le … » et à éviter un envoi à
-- l'aveugle.
--
-- ADDITIVE, idempotente. L'ancien code ne lit pas la colonne.
-- ═══════════════════════════════════════════════════════════════

alter table public.commissions
  add column if not exists dates_previsionnelles_sent_at timestamptz;
