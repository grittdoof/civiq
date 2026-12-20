-- Retour arrière de la migration 067 — suivi des dates prévisionnelles.

alter table public.commissions
  drop column if exists dates_previsionnelles_sent_at;
