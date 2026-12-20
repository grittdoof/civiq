-- Retour arrière de la migration 066 — Type de commission.
-- Supprime la contrainte puis la colonne (les conseils redeviennent
-- des commissions indifférenciées).

alter table public.commissions
  drop constraint if exists commissions_type_check;

alter table public.commissions
  drop column if exists type;
