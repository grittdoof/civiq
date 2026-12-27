-- Retour arrière de la migration 069 — le repère « non prévu » est perdu.
alter table public.project_budget_lines drop column if exists imprevu;
