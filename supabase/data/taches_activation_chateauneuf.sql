-- Activation du module « Tâches » à Châteauneuf, réservé au maire, au DGS
-- et au compte « Mairie de Châteauneuf » (fonction secrétaire générale) (les autres comptes de la mairie reçoivent un
-- override désactivant). À lancer APRÈS la migration 063.
-- Vérifier d'abord la liste des personnes concernées :
--   select full_name, role, job_title from profiles p
--   join communes c on c.id = p.commune_id where c.slug = 'chateauneuf-85';
-- Retour arrière : supprimer les lignes module_id = 'taches' de
-- commune_modules et profile_module_overrides pour cette commune.

begin;

insert into public.commune_modules (commune_id, module_id)
select id, 'taches' from public.communes where slug = 'chateauneuf-85'
on conflict do nothing;

insert into public.profile_module_overrides (profile_id, module_id, enabled)
select p.id, 'taches', false
from public.profiles p
join public.communes c on c.id = p.commune_id
where c.slug = 'chateauneuf-85'
  and p.role in ('admin', 'editor')
  and coalesce(p.job_title, '') not in ('maire', 'secretaire', 'dgs')
on conflict (profile_id, module_id) do update set enabled = false;

-- Maire, DGS et secrétariat général : aucun override désactivant.
delete from public.profile_module_overrides o
using public.profiles p, public.communes c
where o.profile_id = p.id and p.commune_id = c.id and c.slug = 'chateauneuf-85'
  and o.module_id = 'taches' and p.job_title in ('maire', 'secretaire', 'dgs');

commit;
