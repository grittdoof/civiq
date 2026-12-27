# CLAUDE.md — Historique de développement CiviQ

> Ce fichier sert d'historique conversationnel pour le développement de CiviQ avec Claude.ai.
> Chaque session de développement est documentée ici avec les décisions prises et les modules livrés.

---

## Contexte du projet

**Commanditaire :** Commune de Châteauneuf (maire)
**Objectif initial :** Plateforme de sondage périscolaire envoyée aux parents d'élèves pour recenser les besoins en :
- Accueil le mercredi après-midi
- Centre de loisirs pendant les vacances scolaires
- Service d'aide aux devoirs (bénévoles)
- Accueil des collégiens
- Identification de bénévoles

**Vision produit :** Plateforme SaaS multi-tenant revendable à d'autres communes (modèle modulaire).

---

## Session 1 — Fondations (2026-04-18)

### Prompt de départ
> "Plateforme de sondage périscolaire pour Châteauneuf, réutilisable (revendable à d'autres communes), modulaire, sous forme de modules indépendants à activer ou non."

### Décisions d'architecture
- **Stack** : Next.js 15 (App Router) + Supabase (PostgreSQL + Auth) + Vercel
- **Multi-tenant** : Isolation par `commune_id` + Row Level Security Supabase
- **Survey Schema** : Format JSON flexible stocké en colonne `jsonb` → permet n'importe quel sondage sans migration SQL
- **Templates** : Table `survey_templates` pour les modèles partagés entre communes
- **Auth** : Email/password + Magic link Supabase

### Modules livrés en Session 1
1. **Schéma de base de données** (`supabase/migrations/001_initial_schema.sql`)
   - Tables : `communes`, `profiles`, `surveys`, `responses`, `survey_templates`
   - Row Level Security complet
   - Fonction `get_survey_stats()`

2. **SurveyRenderer** (`src/components/survey/SurveyRenderer.tsx`)
   - Moteur de rendu multi-étapes dynamique
   - Types supportés : text, email, tel, textarea, select, radio, checkbox, checkbox_grid, scale
   - Champs conditionnels, validation, animations Framer Motion
   - Barre de progression, écran de remerciement

3. **Pages publiques** (survey/[slug])
   - Branding dynamique par commune (couleurs, logo)
   - Métadonnées SEO générées côté serveur
   - Gestion de la date de clôture

4. **Admin** (dashboard, new survey, results)
   - Dashboard avec stats (total sondages, actifs, réponses)
   - Création de sondage depuis template
   - Page de résultats avec graphiques Recharts (bar, pie)
   - Export CSV UTF-8 BOM

5. **Auth** (login + callback)
   - Connexion email/password ou magic link
   - Middleware de protection des routes `/admin`

6. **API Routes**
   - `GET/POST /api/surveys` — liste et création
   - `POST /api/responses` — soumission avec anti-doublon IP
   - `GET /api/export` — export CSV/JSON

7. **Landing page** marketing

---

## Session 2 — Corrections et complétude (2026-04-18)

### Problèmes identifiés et corrigés

#### 🔴 Critiques (pages manquantes)
- ✅ `/auth/register` — Page d'inscription email/password créée
- ✅ `/auth/reset-password` — Réinitialisation de mot de passe créée
- ✅ `/admin/setup` — Configuration de la commune après inscription (nom, code postal, couleurs)
- ✅ `/api/auth/setup` — API service-role pour créer commune + profil (contournement RLS)
- ✅ `/demo/periscolaire` — Démo interactive du sondage périscolaire (sans sauvegarde BDD)
- ✅ `/auth/callback` — Modifié pour détecter les nouveaux utilisateurs → redirect vers `/admin/setup`

#### 🟡 Type Safety
- ✅ Suppression des `as any` dans `admin/dashboard/page.tsx`
  - Ajout de `ProfileWithCommune` interface pour le join Supabase
  - Typage correct de `SurveyRow[]` et des `responses` agrégées
- ✅ Suppression des `as any` dans `survey/[slug]/page.tsx`
  - Ajout de `SurveyWithCommune` type pour le join `surveys + communes`

#### 🟡 Champs manquants dans SurveyRenderer
- ✅ `date` — Rendu `<input type="date">`
- ✅ `number` — Rendu `<input type="number">` avec min/max

#### 🟡 Dépendances inutilisées supprimées de package.json
- ✅ `zustand` — Supprimé (aucune utilisation)
- ✅ `react-hook-form` — Supprimé (aucune utilisation)
- ✅ `@hookform/resolvers` — Supprimé (aucune utilisation)
- ✅ `zod` — Supprimé (aucune utilisation)

#### 🆕 Nouvelles fonctionnalités

**SurveyBuilder** (`src/components/survey/SurveyBuilder.tsx`)
- Éditeur visuel complet du schema JSON d'un sondage
- Gestion des étapes : ajout, suppression, réordonnancement
- Gestion des champs par étape : ajout, suppression, réordonnancement
- Éditeur inline de chaque champ :
  - Tous les types supportés (11 types)
  - Label, hint, placeholder, required
  - Options (label + valeur + sous-titre) avec ajout/suppression
  - Scale : min, max, labels extremes
  - Number : min, max
  - Checkbox_grid : colonnes (1 ou 2)
  - Champs conditionnels (basés sur d'autres champs)
- Paramètres globaux du sondage (durée estimée, anonymat, barre de progression)

**Page d'édition** (`src/app/admin/surveys/[id]/edit/page.tsx`)
- Interface split : builder à gauche, paramètres à droite
- Barre sticky en haut : titre éditable inline, statut, boutons Sauvegarder / Publier / Dépublier
- Sauvegarde automatique du statut (saved / saving / error)
- Paramètres : description, date de clôture, textes personnalisés

**API PATCH/DELETE** (`src/app/api/surveys/[id]/route.ts`)
- `GET /api/surveys/:id` — Récupération sécurisée (vérif commune)
- `PATCH /api/surveys/:id` — Mise à jour partielle (schema, statut, métadonnées)
- `DELETE /api/surveys/:id` — Suppression (admin uniquement)

**Bouton Modifier** ajouté dans le tableau du dashboard (icône ✏️)

---

## Architecture des modules (vision SaaS)

```
Module CORE (toujours actif)
├── Auth multi-tenant (communes)
├── SurveyRenderer (rendu public)
├── SurveyBuilder (éditeur admin)
├── Dashboard (statistiques)
└── Export CSV/JSON

Module PERISCOLAIRE
├── Template "Besoins périscolaires" complet (5 étapes)
├── Demo interactive /demo/periscolaire
└── Questions : cantine, mercredi, vacances, collège, bénévolat

Module BUDGET_PARTICIPATIF (à venir)
└── Template priorisation d'investissements

Module URBANISME (à venir)
└── Template aménagement, mobilité, cadre de vie

Module NOTIFICATIONS (à venir)
└── Emails de confirmation aux répondants

Module PDF_REPORT (à venir)
└── Rapport PDF automatique des résultats
```

---

## Flux d'inscription (nouveau)

```
1. /auth/register
   → signUp(email, password)
   → Email de confirmation Supabase

2. Clic sur le lien email
   → /auth/callback
   → exchangeCodeForSession()
   → Vérifie si profile.commune_id existe
   → Si NON → /admin/setup
   → Si OUI → /admin/dashboard

3. /admin/setup
   → Formulaire : nom commune, code postal, email, couleurs
   → POST /api/auth/setup (service role)
   → Crée commune + profile en base
   → Redirect /admin/dashboard
```

---

## Points d'attention pour la suite

- **SQL migration** : Pas de politique INSERT sur `profiles` pour les nouveaux users → géré via `/api/auth/setup` avec le service role key. ✅
- **Slug de commune** : Généré automatiquement depuis le nom, avec fallback si doublon. ✅
- **Templates périscolaires** : Le template doit être inséré manuellement en BDD via SQL ou via l'interface super_admin (à venir).
- **Reset de mot de passe** : Nécessite la page `/auth/update-password` (non encore créée) pour que l'utilisateur saisisse son nouveau mot de passe après le clic sur le lien email.
- **Suppression de node_modules** : Après modification de package.json, lancer `npm install` pour régénérer le lockfile.

---

## Commandes utiles

```bash
# Développement
npm run dev

# Générer les types Supabase (si CLI Supabase installé)
npm run db:types

# Appliquer les migrations
npm run db:migrate

# Nettoyer les dépendances après package.json update
rm -rf node_modules && npm install
```

---

## Variables d'environnement requises

```env
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=eyJxxx
SUPABASE_SERVICE_ROLE_KEY=eyJxxx   # Uniquement côté serveur
```

---

## Session 3 — Pages légales, commit initial, premiers bugs (2026-04-19)

### Pages légales créées
- ✅ `/mentions-legales` — 7 sections (éditeur, hébergement, IP, responsabilité, données, cookies, droit applicable)
- ✅ `/confidentialite` — Politique RGPD avec tableau des finalités
- ✅ Lien « Mot de passe oublié » ajouté dans `/auth/login`

### Premier push GitHub
- Commit `1810b16` + `2c78631` → `grittdoof/civiq` sur `main`

### Bugs remontés
- 🐛 Dashboard bloqué sur « Chargement… »
- 🐛 Création de sondage cassée
- 🐛 Paramètres de commune cassés

### Fixes round 1 (commit `a4d1efb`)
- Wrapping de tous les `loadData()` dans try/finally (sinon `setLoading(false)` jamais appelé si la query échoue)
- `createError` state + redirect vers `/edit` dans `/admin/surveys/new`
- Migration `002_fix_rls_policies.sql` (v1)

---

## Session 4 — Correction RLS récursive (2026-04-19)

### Problème racine
Le 403 « Permissions insuffisantes » venait de policies RLS **récursives** :
```sql
using (commune_id in (select commune_id from profiles where id = auth.uid()))
```
→ cette subquery déclenche la policy SELECT sur `profiles`, qui elle-même contient la même subquery → boucle → `NULL` → tout bloqué.

### Solution (commit `a2cc335`)
1. Fonctions `SECURITY DEFINER` qui bypass RLS sur `profiles` :
   - `public.my_commune_id()` → `uuid`
   - `public.my_role()` → `text`
2. Toutes les policies réécrites pour utiliser ces fonctions au lieu de subqueries
3. Policy directe « Users can view own profile » (non-récursive)
4. Belt-and-suspenders : toutes les API routes lisent `profiles` via `createServiceClient()` (service role key, bypass RLS complet)
5. Nouvelle route `/api/auth/me` centralisée

---

## Session 5 — Super-admin, modules, multi-admin, design Airbnb (2026-04-20)

### Prompt de départ
> "Il faut un mode super administrateur qui gère la plateforme et puisse activer les modules. Les administrateurs éditeur (les mairies) possèdent leur propre espace qui contient le ou les modules activés. Chaque espace peut avoir plusieurs utilisateurs administrateurs. S'inspirer d'Airbnb pour le design. Fais un checkup global et corrige les bugs."

### Architecture finale des rôles
| Rôle | Scope | Peut |
|---|---|---|
| `super_admin` | Plateforme entière | Gérer toutes les communes, activer/désactiver les modules au catalogue, promouvoir des users, voir stats globales |
| `admin` | Sa commune | Gérer membres de sa mairie, activer les modules pour sa commune, inviter des éditeurs, éditer les paramètres |
| `editor` | Modules activés de sa commune | Créer, éditer, publier, supprimer des sondages (et autres modules quand ils existeront) |
| `viewer` (*administré*) | Public | Compte simple lecteur. Pas d'accès admin ni modules. Rôle réservé pour features futures (suivi d'inscription, historique de participation) |

### Livrés — Migration 003
Tables : `modules`, `commune_modules`, `commune_invitations`
Fonctions : `my_active_modules()`, `make_super_admin(email)`
Vue : `commune_stats`
Seed : 5 modules (surveys, budget, events, alerts, urbanism)
Auto-activation `surveys` pour toutes les communes existantes

### Livrés — Backend
- `src/lib/auth-helpers.ts` : `getAuthContext()`, `isSuperAdmin()`, `isCommuneAdmin()`
- `src/app/api/auth/me/route.ts` enrichi avec `is_super_admin` + `modules` activés
- API super-admin : `/api/super-admin/{communes,users,modules}/route.ts`
- API team : `/api/team/route.ts`, `/api/team/invite/route.ts`
- API modules : `/api/modules/activate/route.ts`
- API invitations : `/api/invitations/accept/route.ts` (token + preview + POST accept)

### Livrés — Frontend
- Layout `/super-admin/*` avec sidebar sombre + garde client-side
- Pages super-admin : dashboard (stats + grid communes), communes (table searchable), users (rôle éditable inline)
- Refonte `globals.css` avec design system Airbnb :
  - `--civiq-accent: #ff5a5f` (coral signature)
  - `--civiq-radius: 16px` (généreux)
  - Cards blanches avec borders subtiles
  - Boutons gradients + shadows douces
  - Pill badges

### Fixes & polish (commit `51a1dfb`)
- `createServiceClient` manquant dans l'import de `/api/surveys/route.ts` (cause de « Unexpected end of JSON input »)
- `slugify()` avec strip d'accents + collapse de tirets multiples (plus de `besoins-priscolaires--extrascolaires`)
- `/survey/[slug]` : message « Sondage non encore publié » au lieu d'un 404 sec pour les drafts
- Dashboard admin : lien public visible et cliquable pour **tous** les statuts (plus seulement `published`)
- Retrait du lien hardcodé `👁 Voir le sondage en ligne` dans la sidebar

### Migration 003 : problèmes rencontrés et solutions
- ❌ `function public.my_role() does not exist` → migration 002 jamais passée
- ❌ `42710: policy "Users can view own profile" for table "profiles" already exists` → `create policy` nu dans 002 non-idempotent
- ✅ Solution : bloc rejouable avec `drop policy if exists` + `create or replace function` fourni en session
- ❌ `42P07: relation "modules" already exists` → 003 partiellement appliqué
- ✅ Solution : bloc rejouable qui saute les tables, force seed via `on conflict do nothing`, recrée policies + fonctions + vue

---

## Session 6 — Profil, suppression sondage, CSS ajustements, docs (2026-04-20)

### Prompt de départ
> "Dans 'profil & paramètres' il faut afficher le statut du compte. Les différents profils sont : Super Administrateur (gère la plateforme), Éditeur (agents territoriaux, adjoints, conseillers municipaux rattachés à un espace mairie), Administré (compte par défaut en lecture). Dans le module Sondage, permettre la suppression. CSS : `.civiq-field-label` avec display block + 15px + bleu-nuit + margin 8px, `.civiq-btn` texte blanc. Bien mettre tout le suivi."

### Livrés
- **Profil** : bloc « Statut du compte » en tête de page avec icône, libellé et description du rôle courant (mapping `ROLE_META` dans `src/app/admin/profile/page.tsx`)
- **Dashboard admin** : bouton de suppression 🗑 avec confirmation native + optimistic update de la liste
- **API** : `DELETE /api/surveys/[id]` étendu à `editor` (avant : admin + super_admin)
- **CSS globals** :
  - Ajout `--bleu-nuit: #1a2744` dans `:root` (alias sémantique de `--civiq-primary`)
  - `.civiq-field-label` : display block, 15px, 600, `var(--bleu-nuit)`, margin-bottom 8px
  - `.civiq-btn` : `color: #fff` par défaut (variants `secondary`/`ghost` continuent à override avec `var(--civiq-text)`)
- **Docs** :
  - CLAUDE.md enrichi de Sessions 3→6 (ce fichier)
  - CHANGELOG.md créé (user-facing, versionné par date)
  - ROADMAP.md créé (feuille de route par modules + phases)

---

## Points d'attention courants

### Toujours utiliser `createServiceClient()` pour lire `profiles`
Les policies RLS de `profiles` sont protégées par `my_commune_id()` / `my_role()` qui lisent elles-mêmes `profiles` en SECURITY DEFINER. Mais en cas de doute ou sur les routes sensibles, passer par le service role reste le plus sûr. **Toujours** importer `createServiceClient` explicitement, pas seulement `createClient` (oublier cet import = 500 silencieuse = `Unexpected end of JSON input` côté client).

### Slug de sondage
Normalisé via `slugify()` dans `src/app/api/surveys/route.ts` :
- Strip accents NFD (`é`→`e`, `à`→`a`, `ç`→`c`)
- Retire les apostrophes
- Tout caractère non-alphanum → tiret
- Collapse tirets multiples
- Trim tirets en début/fin

### Migration idempotente
Toutes les futures migrations **doivent** utiliser :
- `create or replace function` pour les fonctions
- `drop policy if exists` avant `create policy`
- `on conflict do nothing` pour les seeds
- `create index if not exists` pour les index
Rien ne doit casser si la migration est rejouée.


---

## Session 7 — Module « Gestion de projet » (2026-06-07)

### Prompt de départ
> "Développe un nouveau module **Gestion de projet** permettant à une mairie de piloter ses projets d'investissement (voirie, équipements, aménagements…) en respectant un cycle de vie standard en 7 étapes avec des portes de validation, et en associant les parties prenantes à chaque étape."

### Décisions d'architecture
- **Multi-tenant** : isolation `commune_id` + RLS, restriction `admin|editor|super_admin` (pas de viewer/citoyen, comme tickets).
- **Machine à états** : implémentée en **double** — RPC SQL `advance_project_phase()` source d'autorité + state-machine TS pure pour l'UX, miroir 1:1.
- **Porte de financement** : règle non négociable, vérifiée côté serveur, non contournable même par force admin.
- **Taux d'inflation / actualisation** : nouvelle table `commune_settings` (cohérence avec future extensibilité), surchargeables par projet.
- **Signature électronique** : canvas tactile → PNG base64 dans `session_attendance.signature_data` (MVP simple, autonome, horodaté).
- **Tests** : Vitest pour la logique pure (state-machine + cost-calc), 47 tests verts.

### Migration 017 (1046 lignes, idempotente)
- 8 enums : `project_phase`, `project_competence`, `stakeholder_type`, `stakeholder_role`, `financing_status`, `commission_member_role`, `commission_session_statut`, `session_decision_type`.
- 16 tables : `commune_settings`, `projects`, `project_phase_log`, `project_subscribers`, `stakeholders`, `project_stakeholders` (RACI), `financings`, `milestones`, `project_lifecycle_costs` (1..10 ans), `project_documents`, `commissions`, `commission_members`, `commission_projects`, `commission_sessions`, `session_attendance`, `session_decisions`.
- Fonctions/RPC : `project_phase_index`, `project_can_advance(uuid, phase)`, `advance_project_phase(uuid, phase, text, bool)`, `project_global_cost(uuid)`, `user_can_edit_project(uuid)`.
- Triggers : auto-abonnement des pilotes, `updated_at`, décision type=action → jalon auto.
- Buckets Storage : `project-documents`, `commission-pdfs`.
- Lien `tickets.project_id` + extension `notification_preferences` (4 nouvelles colonnes).
- Module catalogue inséré, **pas d'activation auto** (catalogue uniquement).

### Architecture du code
```
src/lib/projects/
├── types.ts            — miroirs des enums + labels FR + interfaces
├── state-machine.ts    — décision pure de transition (mirroir RPC)
├── cost-calc.ts        — computeGlobalCost / computeEcart / formatters
├── queries.ts          — listProjects, getProject, getCommission, getSession…
├── api-helpers.ts      — requireProjectAccess / requireProjectEdit
├── push.ts             — sendProjectNotification + déclencheurs
├── pdf-document.tsx    — fiche projet
└── pdf-commission.tsx  — émargement + compte rendu

src/components/projects/  (composants client)
├── ProjectKanbanCard, ProjectStepper, ProjectPhaseAdvanceDialog
├── FinancingsEditor, StakeholdersEditor, LifecycleCostsEditor,
│   MilestonesEditor, BilanEditor, SubscribersEditor, ProjectForm
├── CostComparisonChart, PrintButton, TransformTicketButton
├── NewCommissionDialog, CommissionMembersEditor,
│   CommissionProjectsEditor, NewSessionForm
└── SignaturePad, AttendanceEditor, MinutesEditor

src/app/admin/projects/
├── page.tsx            — kanban 7 colonnes + bandeau financier
├── nouveau/page.tsx    — création (préremplissage from_ticket=…)
├── comparatif/page.tsx — table triée + chart barres
├── cartographie/page.tsx — vue transversale parties prenantes
├── revue-mensuelle/page.tsx — synthèse imprimable
└── [id]/
    ├── page.tsx        — fiche complète avec éditeurs interactifs
    └── edit/page.tsx   — édition des champs scalaires

src/app/admin/commissions/
├── page.tsx
└── [id]/
    ├── page.tsx        — membres + projets + séances
    └── sessions/
        ├── nouvelle/page.tsx
        └── [sid]/page.tsx  — émargement + CR

src/app/api/projects/**        — toutes routes gated requireModule('projects')
src/app/api/commissions/**
src/app/api/stakeholders       — annuaire commune
src/app/api/commune-settings   — taux inflation/actualisation
```

### Points d'attention
- **Toujours appeler `advance_project_phase` via la RPC**, pas un UPDATE direct. La RPC vérifie les permissions et la porte.
- **`tickets.project_id`** ajouté par migration 017 (cross-module) — le type `Ticket` a une nouvelle propriété optionnelle.
- **Storage buckets** : 20 MB max pour documents/PDFs, signed URLs via service role.
- **Notifications projets** : nouveaux préfs `notify_project_phase`, `notify_project_milestone`, `notify_project_financing`, `notify_commission` — default true.
- **Vitest** ajouté aux devDeps : `npm test` lance `tests/unit/**/*.test.ts`.

### Tests
```
npm test  → 47 ✓
- tests/unit/projects/state-machine.test.ts (29)
- tests/unit/projects/cost-calc.test.ts (18)
```

---

## Session 8 — Module Sondage : mode « inscription à un événement » (2026-07-22)

### Prompt de départ
> "Dans le module sondage : quand je sélectionne liste déroulante, ce n'est pas une liste déroulante. Le call to action de départ est « Commencer le sondage » mais je dois pouvoir le personnaliser pour créer des inscriptions à des events gratuits. Permettre d'ajouter un visuel au format bannière (l'indiquer dans le back office) et le lieu sur une maps ; l'utilisateur doit pouvoir ajouter à son agenda avant de remplir le formulaire d'inscription, et à la fin du formulaire se rendre à l'événement via une maps et ajouter l'événement à son agenda."

### Décision d'architecture
Tous les réglages vivent dans **`surveys.schema.settings`** (jsonb) — cohérent avec le principe fondateur du module (« n'importe quel sondage sans migration SQL »). Seule la bannière nécessitait du stockage binaire → migration 031 pour le bucket.

```ts
settings: {
  start_cta?: string;             // texte du bouton d'entrée
  banner_url?: string;            // visuel bannière (bucket public)
  banner_storage_path?: string;   // chemin interne, pour le nettoyage
  event?: {
    enabled, starts_at, ends_at, all_day,
    location: { name, address, lat, lng },
    organizer, details,
  }
}
```

### Livrés
- **Fix « liste déroulante »** : le type `select` rendait la même liste de boutons que `radio`. Il rend maintenant une vraie `<select>` native (`civiq-flow-select`), avec placeholder et chevron. `radio` reste la version en cartes empilées.
- `src/lib/survey-event.ts` — génération ICS (RFC 5545 : échappement, pliage à 75 caractères, VALARM -2h), URLs Google Agenda / Outlook, liens Google Maps (itinéraire + recherche), formatage FR des dates.
- `src/components/survey/EventCard.tsx` — bloc événement (date, lieu, carte, menu agenda, itinéraire), affiché sur l'écran d'accueil **et** sur l'écran de confirmation.
- `src/components/survey/EventMap.tsx` — mini-carte Leaflet + tuiles OSM.
- `src/components/survey/EventSettingsPanel.tsx` — panneau back-office monté dans la colonne de droite de `/admin/surveys/[id]/edit`.
- `POST|DELETE /api/surveys/[id]/banner` — upload bucket `survey-banners`, écrit `schema.settings`, nettoie l'ancien fichier, audit log.
- `GET /api/geocode?q=` — proxy Nominatim authentifié (User-Agent conforme, pas de CORS).
- Migration `031_survey_event_banner.sql` — bucket public + policies (idempotente).
- `tests/unit/survey-event.test.ts` — 26 tests.

### Itération 2 (même session)
> "Pour l'adresse et la localisation sur la carte, il faut permettre de déplacer le curseur manuellement. Dans le back-office de création il faut demander s'il s'agit d'un sondage ou d'un événement ; dans le cas d'un événement la section « Habillage et événement » doit être au-dessus de `edit-main`. Il est possible de masquer les étapes pour arriver directement aux questions."

- `src/components/survey/EventLocationPicker.tsx` — clic sur la carte pour poser le point + marqueur **draggable**. Remplace l'aperçu figé dans le panneau back-office ; la recherche d'adresse ne fait que pré-positionner.
- `/admin/surveys/nouveau` — choix **Sondage / Événement** en tête de page. L'événement envoie un `schema` complet (socle d'inscription : nom, email, téléphone, nb de participants) au lieu d'un `template_id` ; `event.enabled`, `start_cta` et `hide_step_intros` sont pré-réglés.
- `/admin/surveys/[id]/edit` — `EventSettingsPanel` bascule de l'aside vers `edit-main` (au-dessus du builder) dès que `settings.event.enabled` est vrai, via la prop `layout="main"` qui adapte aussi la typographie du titre.
- `settings.hide_step_intros` — `buildSlides()` n'émet plus les slides d'intro de section. Case à cocher dans l'en-tête du `SurveyBuilder`.

### Points d'attention
- **`leaflet-icons.ts` ne peut pas être importé statiquement.** Le module appelle Leaflet au chargement → `ReferenceError: window is not defined` au SSR (page blanche + hydratation morte, y compris sur les autres routes tant que le dev server n'est pas redémarré). Toujours l'importer dans l'effet : `await import("@/components/tickets/leaflet-icons")`.
- **Carte : Leaflet, pas d'iframe.** La CSP du projet (`next.config.ts`) autorise les tuiles OSM en `img-src` mais **pas** `openstreetmap.org` en `frame-src` : un embed iframe serait bloqué. Réutiliser `EventMap` / le pattern de `TicketLocationMap`.
- **Dates** : saisies en `datetime-local` (donc sans fuseau) et interprétées dans le fuseau du navigateur. `parseEventDate()` force l'interprétation **locale** des dates seules (`2026-09-12`), sinon le moteur JS les lit en UTC et décale d'un jour.
- **Bannière** : l'API persiste elle-même `schema.settings.banner_url` côté serveur *et* renvoie l'URL au client, qui met à jour son état local — sinon la sauvegarde suivante du builder écraserait la valeur avec un schema périmé.
- Le mode événement ne s'active que si `enabled` **et** `starts_at` sont renseignés (`eventIsConfigured()`).

### Tests
```
npm test  → 77 ✓ (dont 26 nouveaux sur survey-event)
```

---

## Session 9 — Compteurs de réponses et soft-delete (2026-07-22)

### Prompt de départ
> "Dans les tableaux de bord le `data-label="Réponses"` doit être MAJ quand on supprime une réponse, même chose pour les `civiq-card` et `civiq-stat-card`."

### Cause racine
Les réponses sont en **soft-delete** depuis la migration 009 (`responses.deleted_at`). Toutes les listes filtraient bien `.is("deleted_at", null)`, mais **aucun agrégat ne le faisait** : `responses(count)`, `count: "exact"`, la vue `commune_stats` et les fonctions SQL comptaient les lignes en corbeille. Le compteur restait donc figé après une suppression.

### Livrés
- `.is("responses.deleted_at", null)` sur les trois requêtes `responses(count)` (`/api/surveys`, `/admin/dashboard`, `/admin/surveys`) — le filtre porte sur la ressource imbriquée et s'applique **avant** l'agrégat.
- `.is("deleted_at", null)` sur les comptages directs : réponses 30 j, fiche commune super-admin, heatmap analytics.
- Migration `032_stats_exclude_soft_deleted.sql` : vue `commune_stats` (réponses **et** sondages), `platform_activity_by_hour()`, `get_survey_stats()`.
- `SurveysSection` : les compteurs passent de `useState` à `useMemo` dérivé de `surveys` — supprimer un sondage met aussi à jour la ligne de synthèse.
- `router.refresh()` après suppression d'une réponse : les pages serveur (`civiq-stat-card`) ne réaffichent plus l'ancien total depuis le cache du routeur.

### Point d'attention
**Tout nouvel agrégat sur `surveys` ou `responses` doit exclure `deleted_at`.** Le filtre d'une ressource imbriquée s'écrit `.is("responses.deleted_at", null)` au niveau de la requête parente (même pattern que `src/lib/tickets/queries.ts`).

---

## Session 10 — Événements : modèles et saisie du lieu (2026-07-22)

### Prompt de départ
> "En mode événement, quand on saisit une adresse on n'arrive pas à trouver l'adresse, ce n'est pas intuitif. Ajoute des modèles d'événements en formulaire de départ. Quand on crée un sondage, « Habillage & événement » ne doit pas mentionner événement, et le mode inscription à un événement ne doit pas apparaître puisqu'on le sélectionne au départ."

### Livrés
- `src/lib/event-templates.ts` — 6 modèles d'inscription (simple, réunion publique, fête/repas, atelier, sortie/voyage, exposant). En TypeScript et non dans `survey_templates` : communs à toutes les communes, versionnés avec le code, sans seed SQL.
- **Adresse en autocomplétion** dans `EventSettingsPanel` (debounce 450 ms — Nominatim limite à 1 req/s), contexte commune (`code postal + nom`) issu de `/api/auth/me`.
- `/api/geocode` accepte `?lat=&lng=` (**géocodage inverse**) et `?context=`, et renvoie un libellé court (`name, rue, CP ville`) au lieu du `display_name` verbeux. Repli sans contexte si la recherche contextualisée ne renvoie rien.
- **Carte centrée sur la commune** : la commune est géocodée une fois au montage et sert de `defaultCenter` (zoom 14). Le picker n'est monté qu'une fois ce centre résolu — il s'initialise une seule fois et ne se recentre pas ensuite.
- Bascule « Mode inscription à un événement » **supprimée** : le panneau affiche le bloc événement si `settings.event.enabled`, positionné à la création. Titre « Habillage » en colonne latérale (sondage), « Événement & habillage » en colonne principale (événement).

### Points d'attention
- **Un sondage existant ne peut plus devenir un événement depuis l'interface** (le type est figé à la création). Il faudrait éditer `schema.settings.event.enabled` en base — ou rétablir une bascule si le besoin apparaît.
- **Nominatim ne géolocalise pas les noms d'équipements** (« salle des fêtes » + commune → 0 résultat). D'où la séparation nom du lieu / adresse et le placement manuel sur la carte : c'est le chemin nominal, pas un repli.

---

## Session 11 — Accessibilité : mode nuit iOS illisible (2026-07-28)

### Prompt de départ
> "Il y a un problème avec le mode nuit sur iPhone : le fond est bleu et le texte en bleu aussi, du coup on ne voit rien. Vérifie l'accessibilité des couleurs."

### Cause racine
Le mode nuit était **à moitié implémenté** — un hybride cassé :
- Le **boot loader** (`src/app/layout.tsx`) forçait `html, body { background: #042F64 }` (bleu marine) via `@media (prefers-color-scheme: dark)`, et ce fond persistait sur **toute** l'app après l'hydratation.
- Les **tokens applicatifs** restaient en mode clair (`--fg` = bleu marine foncé `oklch(0.13 …)`) : le dark mode `[data-theme="dark"]` n'est **branché nulle part** (aucun toggle, aucun script ne pose l'attribut) et **aucun `color-scheme`** n'était déclaré → iOS assombrissait de son côté les surfaces/contrôles natifs.
- Résultat : **texte bleu marine foncé sur fond bleu marine ⇒ contraste quasi nul, illisible.**

### Décision
L'app est conçue **light-first** et truffée de couleurs claires codées en dur (ex. `SurveyBuilder` : dizaines de `#fff`/`#f0f7ff`). Un dark mode global régresserait la lisibilité de l'admin. Correction retenue : **forcer un schéma clair cohérent** (accessible tout de suite), plutôt que d'activer un dark mode non audité.

### Livrés (commit `77e08e0`)
- `src/app/globals.css` : `color-scheme: light` sur `:root` → iOS rend les contrôles natifs (inputs, selects, scrollbars) en clair même OS en mode nuit. `color-scheme: dark` ajouté sur `[data-theme="dark"]` pour cohérence future.
- `src/app/layout.tsx` : suppression du bloc `@media (prefers-color-scheme: dark)` du boot loader (le fond par défaut `html, body { background: #FFFFFF }` s'applique désormais aussi en mode nuit).

### Vérification (navigateur mobile 375×812, `prefers-color-scheme: dark` actif)
- `color-scheme` = `light`, `bodyBg` = `rgb(255,255,255)`, texte `oklch(0.13 …)` → **contraste ≈ 15:1** (WCAG AAA largement dépassé).
- Page publique du sondage lisible en mode nuit (screenshot).

### Points d'attention
- **Le dark mode reste volontairement désactivé.** Les tokens `[data-theme="dark"]` existent mais ne sont pas câblés ; un commentaire dans `globals.css` signale qu'un **audit des couleurs codées en dur** (admin surtout) est requis avant toute activation via `prefers-color-scheme` ou un toggle.
- **`themeColor` dark (#042F64) est conservé** (couleur de la barre d'adresse iOS uniquement, pas le contenu) — barre marine + page blanche = cohérent et on-brand, pas un problème d'accessibilité.
- **Toute future surface qui réagit à `prefers-color-scheme: dark`** (boot, splash, meta) doit rester cohérente avec les tokens : ne pas repeindre `html/body` en sombre tant que `--fg`/`--bg` restent en clair.

---

## Session 12 — Cohérence du parcours d'inscription + validation super-admin (2026-07-30)

### Prompt de départ
> "Vérifie le parcours lors de l'inscription des utilisateurs avec la validation du super admin, il y a des incohérences." → puis « corrige tout ».

### Incohérences trouvées (audit du flux)
Le workflow cible : `/auth/register` → email/OTP → `resolvePostLoginRedirect` crée un `commune_request` pending → super-admin valide/refuse dans `/super-admin/requests`. Cinq incohérences le contredisaient :

1. **🔴 Parcours legacy contournant la validation.** `/admin/setup` + `POST /api/auth/setup` (Session 2) créaient une commune **et** posaient `role='admin'` directement, sans approbation. L'API restait live (middleware = « authentifié » seulement) → n'importe quel compte pouvait s'auto-promouvoir admin d'une nouvelle commune.
2. **🔴 Le refus ne « tenait » pas.** `resolvePostLoginRedirect` ne testait que l'absence d'une demande **pending** avant d'en recréer une depuis `user_metadata` (où `signup_intent='commune'` est gravé à vie). Après un refus (`rejected`), la connexion suivante réinsérait la demande identique → décision du super-admin annulée.
3. **🟠 Email de décision promis mais jamais envoyé.** `register` et `OnboardingForm` affirmaient « vous recevrez un email dès validation » — aucun envoi n'existe côté approve/reject.
4. **🟠 Parcours « administré » (viewer) orphelin et sans issue.** `/auth/signup` (magic-link, rôle viewer) n'était lié nulle part ; et un viewer sans commune était renvoyé login → dashboard → `/admin/onboarding` (entonnoir commune) sans espace viewer réel.
5. **🟡 Approbation autorisant `viewer`.** Le prompt de `/super-admin/requests` proposait admin/editor/**viewer** → cas « viewer rattaché » non géré ailleurs.

### Livrés
- **#1** — Supprimés `src/app/admin/setup/page.tsx`, `src/app/api/auth/setup/route.ts`. Bypass `isSetup` retiré de `admin/layout.tsx` et `AdminShell.tsx`. Seule porte d'accès admin restante : validation super-admin.
- **#2** — `resolvePostLoginRedirect` (`src/lib/auth-post-login.ts`) : la demande auto n'est créée que si **aucune** demande n'existe (tous statuts confondus, `.limit(1)`), au lieu de « pas de pending ». Un refus n'est plus régénéré ; l'utilisateur re-soumet manuellement depuis `/admin/onboarding`.
- **#3** — Copie corrigée dans `register/page.tsx` et `OnboardingForm.tsx` : « la décision s'affichera à votre prochaine connexion » (plus de promesse d'email).
- **#4** — Supprimé `src/app/auth/signup/page.tsx` (orphelin). Entrée unique : `/auth/register`.
- **#5** — Rôle d'approbation borné à `admin|editor`, côté client (`requests/page.tsx`) **et** serveur (`commune-requests/[id]/route.ts`, clamp `candidateRole → 'admin' | 'editor'` même pour une donnée legacy `requested_role='viewer'`).

### Vérification
- `npx tsc --noEmit` → exit 0 ; `npm test` → 77 ✓ ; aucune référence morte (`admin/setup`, `api/auth/setup`, `auth/signup`, `isSetup`).
- Flux d'auth non exerçable dans le preview sans session Supabase → validation par typecheck + tests.

### Points d'attention
- **Une seule voie pour devenir admin/editor : `commune_request` approuvée.** Ne jamais réintroduire d'écriture directe de `role='admin'` + `commune_id` hors de `/api/super-admin/commune-requests/[id]`.
- **`signup_intent` est immuable** dans `user_metadata` : toute logique post-login qui s'en sert doit se garder contre la réexécution (idempotence via l'état en base, pas via la metadata).
- **Aucun provider email câblé.** Si une notification de décision devient nécessaire, l'ajouter dans l'endpoint approve/reject et rétablir la copie correspondante.
- **Rôle `viewer` = lecteur sans commune.** Il n'a pas d'espace admin ; ne pas le rattacher à une commune via l'approbation.

---

## Session 13 — Emails de décision, ordre d'inscription, modules à l'approbation (2026-07-30)

### Prompt de départ
> "Quand l'utilisateur est confirmé ou refusé par le super admin, il reçoit un mail charté avec le logo GoCiviq et les coordonnées de la mairie quand une mairie a été sélectionnée. Lors de l'inscription l'utilisateur doit voir en premier « se rattacher à une commune ». Lors de la demande de rattachement que le super admin valide, le super admin sélectionne les modules à activer pour le compte."

### Livrés
1. **Ordre d'inscription** — `/auth/register` : l'option « Me rattacher à une commune existante » est désormais **première et sélectionnée par défaut** (`choice` init `"join"`). L'onboarding avait déjà `join` par défaut.
2. **Emails transactionnels de décision** (approbation / refus)
   - `src/lib/email.ts` — `sendEmail()` via l'**API REST Resend** (pas de SDK, zéro dépendance npm, pas de churn de lockfile). **Gracieux** : si `RESEND_API_KEY`/`EMAIL_FROM` manquent → log + `{ sent: false }`, **jamais de throw** (une décision ne doit jamais échouer à cause d'un email). Helper `getSiteUrl()` (env → `VERCEL_URL` → prod).
   - `src/lib/emails/commune-decision.ts` — reprend **à l'identique la charte du template d'auth Supabase** (`supabase/templates/magic-link.html`) : fond `#f5f7fb`, carte blanche arrondie 560px (`border #e6eaf2`, radius 18), **logo horizontal SVG** `brand/logo-horizontal.svg` centré, eyebrow bleu `#2f6fdb` majuscule, titre navy `#042f64`, **bouton pill navy**, bandeau footer `#f9fafc`, baseline « GoCiviq - Plate-forme citoyenne… ». L'email d'approbation inclut un **bloc coordonnées mairie** (nom, CP, email, téléphone, site) ; le refus inclut le motif. → cohérence visuelle totale avec l'email de lien magique.
   - Câblage dans `POST /api/super-admin/commune-requests/[id]` : après succès BDD, envoi best-effort (`getRecipient()` lit l'email via `auth.admin.getUserById` + le nom via `profiles`).
3. **Sélection des modules à l'approbation**
   - L'endpoint approve accepte `modules: string[]` → filtre sur `modules.is_available` → upsert `commune_modules` (PK `(commune_id, module_id)`, `onConflict`).
   - `/super-admin/requests` : le `window.prompt` de rôle est remplacé par une **modale** (rôle admin/editor + cases à cocher des modules, catalogue via `/api/super-admin/modules`, présélection `surveys`).

### Configuration requise (Vercel → Environment Variables)
Pour que les emails partent réellement :
```
RESEND_API_KEY = re_xxx
EMAIL_FROM     = "GoCiviq <no-reply@votredomaine.fr>"   # domaine vérifié dans Resend
NEXT_PUBLIC_SITE_URL = https://votre-app.vercel.app      # liens + logo des emails
```
Sans ces variables, tout le flux fonctionne **sauf** l'envoi d'email (dégradation silencieuse, la décision reste consultable à la reconnexion).

### Vérification
- `npx tsc --noEmit` → exit 0 ; `npm test` → 77 ✓.
- Rendu des deux emails généré et contrôlé (logo, couleurs marine/or, coordonnées mairie, CTA) — aperçus envoyés à l'utilisateur.

### Points d'attention
- **Provider email = Resend via REST.** Pour changer de provider, ne modifier que `src/lib/email.ts` (l'appelant est agnostique). Le domaine `EMAIL_FROM` doit être vérifié côté Resend, sinon 4xx.
- **Charte email = celle de `supabase/templates/magic-link.html`.** Toute évolution du look des emails de décision doit rester alignée sur ce template (logo horizontal SVG, eyebrow bleu, titre navy, bouton pill, footer). Le logo dépend de `NEXT_PUBLIC_SITE_URL` — sans elle, fallback `https://gociviq.fr`.
- **Copie register/onboarding remet la promesse email** (Session 12 l'avait retirée) : cohérent seulement une fois Resend configuré.
- **Activation modules à l'approbation ≠ exclusive** : upsert idempotent, complémentaire du toggle depuis `/super-admin/communes/[id]`.

---

## Session 14 — Coordonnées mairie (email refus, édition super-admin, saisie à la création) + vérif modules (2026-07-30)

### Prompt de départ
> "Dans le mail rejection il faut aussi ajouter les coordonnées de la mairie. Ces informations sont toujours saisissables/modifiables par le super admin dans la route communes/ — on peut aussi les saisir lors de la création d'une commune dans le formulaire d'inscription. Sélection des modules à la validation → il faut que cela marche pour l'utilisateur, vérifie bien."

### Cause racine découverte
`communes` **n'avait pas de colonne `phone`** (le `phone` de la migration 012 est sur `profiles`). Le code d'approbation/PATCH aurait planté à l'exécution. → **Migration 033** ajoute `communes.phone`.

### Livrés
1. **Email de refus enrichi** — `buildRejectionEmail` accepte `commune: CommuneContact`. L'endpoint reject récupère les coordonnées de la commune visée (cas `join`) et les joint (même bloc que l'approbation). Cas `create` : pas de commune → seul le nom proposé apparaît dans le texte.
2. **Édition des coordonnées par le super-admin** (`/super-admin/communes/[id]`)
   - `PATCH /api/super-admin/communes/[id]` accepte désormais `phone` + `website_url` (en plus de name/code_postal/contact_email), trim → null, et refuse un nom vide.
   - Nouvelle section « Coordonnées de la mairie » avec formulaire éditable (nom, CP, téléphone, email, site) + bouton Modifier/Enregistrer. La note rappelle que ces infos figurent dans les emails.
3. **Saisie à la création** (formulaire d'inscription + onboarding)
   - **Migration 033** : `commune_requests.proposed_phone` + `proposed_website`.
   - `/auth/register` (onglet créer) : champs Email officiel + Téléphone + Site web → `user_metadata` (`create_commune_email/phone/website`).
   - `resolvePostLoginRedirect` : reporte ces métadonnées dans le `commune_request` auto-créé (`proposed_email/phone/website`).
   - `/admin/onboarding` (onglet créer) : ajout Téléphone + Site web (email déjà présent) → `POST /api/commune-requests` (qui accepte `proposed_phone/proposed_website`).
   - **Approbation** : la commune est créée avec `phone` + `website_url` (email déjà repris via `proposed_email`). Le super-admin peut ensuite tout modifier.
4. **Flux modules vérifié de bout en bout**
   - Approbation upsert `commune_modules` (PK `(commune_id, module_id)`, filtre `is_available`).
   - `admin/layout.tsx` (AdminShell) recalcule les modules effectifs du user (editor/admin) depuis `commune_modules` moins les overrides → passe les clés à `NAV_GROUPS` (ids `surveys`/`tickets`/`projects`). Page `force-dynamic` → visible dès la navigation suivante. **OK**.

### Vérification
- `npx tsc --noEmit` → exit 0 ; `npm test` → 77 ✓.
- Aperçus emails régénérés (approbation + refus avec coordonnées) envoyés à l'utilisateur.

### Points d'attention
- **⚠ Migration 033 à appliquer dans Supabase avant de tester** : sans `communes.phone`, l'approbation d'une demande `create` (insert avec `phone`) et le PATCH des coordonnées **échouent**. Les colonnes `proposed_phone/proposed_website` sont également requises pour la saisie à la création.
- **`website_url` / `contact_email` existent depuis la migration 001** ; seule `phone` manquait sur `communes`.
- **Modules « catalogue sans UI »** (`budget`, `events`, `alerts`, `urbanism`) restent sélectionnables à l'approbation mais n'ajoutent aucune navigation (pas d'implémentation) — cohérent avec le toggle de la fiche commune.

---

## Session 15 — Restriction réelle des modules à l'approbation (2026-07-31)

### Prompt de départ
> "L'utilisateur nouvellement créé a toujours accès à tous les modules alors que le super admin a autorisé seulement le module sondage par exemple."

### Cause racine
Les modules sont **partagés au niveau commune** (`commune_modules`). À l'approbation, la Session 13 ne faisait qu'**upsert** (ajouter) les modules choisis — jamais restreindre. Donc un utilisateur qui **rejoint** une commune déjà dotée de plusieurs modules (ex. Châteauneuf : surveys + budget + tickets seedés par les migrations 003/005/011) les héritait **tous**, quel que soit le choix du super-admin. La nav, le dashboard et les pages (`isModuleActive`) étaient pourtant bien gated — mais sur `commune_modules`, pas par utilisateur.

### Correctif — restriction par UTILISATEUR
Le contrôle fin par utilisateur existait déjà : `profile_module_overrides(profile_id, module_id, enabled=false)`. L'endpoint d'approbation (`/api/super-admin/commune-requests/[id]`) l'utilise désormais :
- **create** : active les modules choisis sur la **nouvelle** commune (`commune_modules`).
- **join** : ne touche **pas** aux modules de la commune (config partagée).
- **dans les deux cas** : écrit des overrides pour que l'utilisateur approuvé ne voie **que** les modules choisis — `enabled=false` sur chaque module actif de la commune non choisi, et suppression de tout override désactivant sur les modules choisis. Les autres membres de la commune ne sont pas impactés.

### UI modale d'approbation (`/super-admin/requests`)
- **join** : `openApprove` récupère les modules actifs de la commune (`GET /api/super-admin/communes/[id]`), n'affiche **que ceux-là**, tous précochés → le super-admin décoche pour restreindre ce user. Libellé « Modules accessibles à cet utilisateur ».
- **create** : catalogue complet, `surveys` précoché.

### Vérification
- `npx tsc --noEmit` → 0 ; `npm test` → 77 ✓.
- Chaîne d'autorisation confirmée : overrides → `AdminShell`/`dashboard` (`commune_modules` moins overrides) + `isModuleActive`/`requireModule` (pages + API) → nav, widgets, pages et API tous restreints.

### Points d'attention
- **Le correctif est prospectif** (au moment de l'approbation). Un utilisateur déjà sur-doté doit être ajusté manuellement via les toggles par-utilisateur de `/super-admin/communes/[id]` (`toggleUserModule` → `/api/super-admin/users/[id]/modules`).
- **Modules = niveau commune ; autorisation = niveau utilisateur.** Pour restreindre un membre sans impacter les autres, toujours passer par `profile_module_overrides`, jamais par la suppression de `commune_modules`.

---

## Session 16 — Commissions : erreur émargement + convocations email avec réponse de présence (2026-09-24)

### Prompt de départ
> "Dans /admin/commissions, la création d'une nouvelle séance génère une erreur (500 sur `/attendance`), parfois ça mouline et rien ne se passe. Les membres invités doivent recevoir un mail de convocation — ceux sans compte ne le reçoivent pas. Permettre de valider l'envoi. L'email : ordre du jour, logo de la commune, petit logo GoCiviq en footer, adresse de la mairie, ajout agenda (Apple, Microsoft, Google). Les membres valident ou déclinent leur présence depuis l'email, et c'est remonté dans le logiciel."

### Causes racines (logs Vercel + code)
1. **500 sur `POST …/attendance`** : l'unicité `(session_id, commission_member_id)` des membres externes (migration 018) est un index **partiel** (`where commission_member_id is not null`). `upsert({ onConflict })` de PostgREST génère un `ON CONFLICT` sans prédicat → Postgres 42P10. Chaque émargement d'externe échouait ; le client ignorait l'erreur (d'où les clics répétés).
   - Bonus : en mise à jour, l'upsert réécrivait `signature_data = null` → **marquer la présence effaçait une signature**.
2. **« Ça mouline »** : `NewSessionForm` faisait `await res.json()` sans try/catch → réponse non-JSON (timeout/502) = spinner infini.
3. **Convocations non reçues** : envoi en *fire-and-forget* après la réponse (gelé par Vercel dès la réponse envoyée), emails via `listUsers` limité aux comptes confirmés, **externes ignorés** (`user_id` null), email brut sans charte. Le texte promettait un rappel J-1 **qui n'existe pas** (aucun cron).
4. Les erreurs `A listener indicated an asynchronous response…` viennent d'une **extension navigateur**, pas de l'app.

### Livrés
- **Migration `034_commission_convocations.sql`** (idempotente) : contrainte unique pleine sur `session_attendance(session_id, commission_member_id)` ; `communes.address` ; table `session_convocations` (jeton personnel, statut `pending|accepted|declined`, commentaire, suivi d'envoi, RLS lecture équipe) ; `commission_sessions.convocation_sent_at`.
- **Route attendance** : select → update/insert (fonctionne avant ET après la migration), vérif commune, ne touche qu'aux champs fournis. `AttendanceEditor` affiche les erreurs.
- `src/lib/projects/convocation.ts` (pur, testé) : format date, ICS (TZID Europe/Paris + VTIMEZONE, UID stable par séance), liens Google / Outlook 365, texte brut de l'ODJ, jeton 192 bits.
- `src/lib/projects/convocation-send.ts` : destinataires = **tous les membres** (email du compte via `getUserById`, sinon `external_email`), membres sans email remontés en `skipped` ; envoi **synchrone** via `sendEmailBatch` (API batch Resend, 1 requête) ; push aux membres avec compte.
- `src/lib/emails/commission-convocation.ts` : logo commune (repli nom), date/lieu, ODJ, boutons présent/absent, agenda Apple/Google/Outlook, pied mairie (adresse, tél., email, site), petit logo GoCiviq **PNG** (`public/brand/logo-horizontal.png` — Gmail n'affiche pas le SVG).
- API : `POST /api/commissions/:id/sessions` (`send_convocation`, `convocation_member_ids`, rapport renvoyé) ; `GET|POST …/sessions/:sid/convocations` (suivi, envoi, relance) ; publiques `POST /api/convocations/:token` (réponse) et `GET /api/convocations/:token/ics`.
- Page publique **`/convocation/[token]`** : la réponse est présélectionnée depuis l'email puis **confirmée d'un clic** (les antivirus de messagerie pré-ouvrent les liens : un GET qui enregistre fausserait les réponses). Modifiable jusqu'à la séance.
- `NewSessionForm` : case « Envoyer la convocation », liste des destinataires (cochables, alerte « Aucun email »), **étape de confirmation** avant envoi, rapport en cas d'échec partiel.
- Page séance : section **Convocations** (`ConvocationsPanel`) — compteurs présents/excusés/sans réponse, statut par membre, commentaire, envoi/relance/renvoi individuel avec confirmation.
- Adresse + téléphone de la mairie éditables dans `/admin/profile` et `/super-admin/communes/[id]`.
- **Logo de la commune** (aucun écran n'existait) : `CommuneLogoUpload` dans `/admin/profile` (admin) et `/super-admin/communes/[id]`, API `POST|DELETE /api/communes/:id/logo` (super-admin ou admin de la commune), bucket public `commune-logos` (PNG/JPG, 2 Mo, **ni SVG ni WebP** — Gmail et react-pdf ne les lisent pas), `communes.logo_storage_path` pour nettoyer l'ancien fichier.
- `/api/auth/me` lit `communes(*)` (robuste aux ajouts de colonnes).
- Tests : `tests/unit/projects/convocation.test.ts` (18).

### Vérification
- `npx tsc --noEmit` → 0 (hors types `.next` périmés préexistants) ; `npm test` → 95 ✓.
- Email rendu et contrôlé visuellement (desktop + mobile).
- Flux complet non exécutable localement sans la migration 034 en base.

### Points d'attention
- **⚠ Appliquer la migration 034 avant de déployer** : sans elle, la création avec envoi et la page séance (lecture `session_convocations`) échouent.
- **Convention de date `date_seance`** : heure murale stockée dans les composantes UTC (saisie `datetime-local` → timestamptz en session UTC). Les helpers de convocation lisent les composantes UTC et publient en Europe/Paris. Ne pas « corriger » un seul endroit sans migrer l'ensemble de l'affichage.
- **Réponse de présence ≠ émargement** : `session_convocations.status` est une intention ; la présence réelle reste `session_attendance`.
- **Pas de rappel J-1 automatique** : la relance est manuelle (« Relancer les membres sans réponse »). Un cron pourrait appeler `sendSessionConvocations({ isReminder: true })`.
- Les emails de convocation partent en `reply_to` = `communes.contact_email`.

### Itération 3 (même session) — Compte rendu : mise en forme + envoi du PDF
> "Quand on rédige le compte rendu, permettre la mise en forme (gras, italique, souligné, titre…). La validation doit permettre l'envoi par mail du PDF aux membres. On peut envoyer plusieurs fois et choisir à qui."

- **`RichTextEditor`** : + souligné, titre (h2), sous-titre (h3), texte normal ; `styleWithCSS=false` (balises sémantiques). `sanitizeRichText` réécrit désormais les balises autorisées **sans attributs** (style/class collés depuis Word).
- **`MinutesEditor`** : éditeur riche (le texte brut legacy est converti via `toRichHtml`) ; « Valider & verrouiller… » ouvre un dialogue : envoi du PDF (coché par défaut), choix des destinataires, message d'accompagnement. Après validation : bouton « Envoyer le compte rendu par email » **répétable**, avec la date du dernier envoi par membre (présélection : ceux qui ne l'ont pas encore reçu).
- `src/lib/projects/rich-text.ts` : `toRichHtml`, `parseRichText` (HTML → blocs pour react-pdf). **Le PDF (CR, émargement) affichait l'ordre du jour en HTML brut** : corrigé via `RichTextPdf`.
- `src/lib/projects/minutes-pdf.ts` : génération du PDF partagée (téléchargement + email).
- `POST|GET /api/commissions/:id/sessions/:sid/minutes/send` : 1 email par destinataire avec PDF joint (l'API batch Resend n'accepte pas les pièces jointes), espacés de 550 ms (limite 2 req/s), 60 max ; historique `session_minutes_sends` (migration 034 §6). Autorisés : admin, éditeur, super-admin, secrétaire de séance.
- `src/lib/emails/commune-shell.ts` : enveloppe commune (logo, pied mairie, logo GoCiviq) partagée par convocation et compte rendu.
- `sendEmail` accepte `attachments` et `text`.
- Tests : `tests/unit/projects/rich-text.test.ts` → `npm test` 104 ✓.

#### Points d'attention
- **Italique dans le PDF** : Inter n'est embarquée qu'en Regular/Bold → l'italique utilise **Helvetica Oblique** (police standard PDF). Pour une typo homogène, ajouter `Inter-Italic.ttf` / `Inter-BoldItalic.ttf` dans `public/fonts` et les enregistrer dans `pdf-commission.tsx`.
- La validation n'envoie plus rien automatiquement par email : l'envoi est un choix explicite (le push de validation reste).

### Itération 4 (même session) — Logos dans les PDF
> "Le PDF doit comporter le logo de la commune et le logo GoCiviq plus discret."

- `pdf-header.tsx` (commun à tous les PDF projets/commissions) : logo commune agrandi en tête (46 pt de haut, 130 pt max de large) ; l'encadré texte « GoCiviq » de l'en-tête est retiré au profit d'un **petit logo PNG semi-transparent en pied de page**.
- `pdfSafeImageUrl()` : react-pdf ne lit que PNG/JPEG → un logo SVG/WebP est ignoré au lieu de faire échouer le PDF. L'upload du logo est restreint à **PNG/JPG** (API, composant, bucket).
- `next.config.ts` : `outputFileTracingIncludes` étendu à `/api/commissions/**` et `/api/projects/**` (polices TTF + logo PNG lus depuis `process.cwd()`).

---

## Session 17 — Audit du module Projets, correctifs sécurité P0, refonte lot A (2026-09-25)

### Prompt de départ
> Audit complet du module Projets & Commissions (livrable `docs/audit-module-projets.md`), puis refonte en lots validés un par un. Contexte : élus bénévoles sans formation juridique ; la simplicité est un critère d'acceptation ; multi-communes ; aucune perte de données (archives publiques).

### Audit (Session 1 du brief) — `docs/audit-module-projets.md`
- La complexité perçue vient du **moteur de phases à portes** appliqué à tous les types (les 3 gabarits existaient déjà depuis 028), pas de l'absence de types. Usage réel = « suivi simple » (25/39 projets, 2 budgets renseignés, 0 devis).
- **La phase n'avançait jamais** depuis l'UI (`ProjectPhaseAdvanceDialog` jamais importé) ; `FieldSection` n'aiguillait pas `cost10y`/`financings` ; création silencieuse = 8 projets « Sans titre ».
- Design system réel ≠ brief : Montserrat + azur `#2F6FDB` + CSS `pj-*` (pas de Fraunces/DM Sans/teal/shadcn). **Décision : garder le réel.** Couleur événement validée : `#B0306A`.
- Décisions : étendre les tables existantes (pas de doublons FR) ; table `contacts` unique ; bureau municipal = rôle `admin` ; Google Agenda à prévoir ; seuil du maire = délibération de délégation (paramètre communal).

### Correctifs P0 — PR grittdoof/civiq#4 (migration 035 appliquée en prod)
- `make_super_admin`, `purge_*`, `log_audit` étaient **exécutables par anon** (élévation de privilège) → revoke. Storage `project-documents`/`commission-pdfs` lisibles par tout compte connecté → policies supprimées (accès service role + URLs signées). XSS `sanitizeRichText` (`<img/src=x onerror>`) → réécrit dans `lib/projects/rich-text` + ré-assaini à l'affichage. IDOR routes commissions/séances → `requireCommissionEdit` / `requireSessionEdit`.

### Lot A — fondations (branche `claude/projets-lot-a`)
- **036** (appliquée en prod) : `deleted_at`/`deleted_by` sur 13 tables, `archived_at`/`archive_motif` sur `projects`, **toutes les FK en cascade → RESTRICT**. DELETE des routes = suppression logique ; fichiers Storage jamais supprimés.
- **037** : `commune_settings` étendue (délégation au maire + délibération, guide interne des achats, FCTVA 16,404 %, code INSEE) ; référentiel `types_projet` (jalons modèles, blocs actifs) + `projects.type_code` synchronisé avec l'enum `type` par trigger.
- **038** : `milestones` = étapes (statut 3 états, dates prévisionnelle/réelle, `est_un_jalon`, `remonter_au_reporting`, commentaire + note interne) ; `fait`/`echeance` synchronisés par trigger ; `projects.avancement_pct` dénormalisé par trigger (NULL = « non renseigné ») + surcharge manuelle.
- **039** : `contacts` (reprise des stakeholders avec le même id, 16 membres externes → 13 contacts dédoublonnés), `milestone_contacts`, `anonymize_contact()` (RGPD) ; `stakeholders` renommée `stakeholders_legacy` + **vue de compatibilité temporaire** `stakeholders`.
- Données : `supabase/data/lot_a_rattachement_chateauneuf.sql` (11 archivages, 1 retypage → 28 projets actifs).
- Écran `/admin/projects/parametres` (admin : édition ; éditeur : lecture), composant `LearnMore` (« En savoir plus » accessible), tokens `--type-investment|event|tracking`.
- Export : `scripts/export-module-projets.mjs` (JSON + CSV + fichiers Storage + manifest SHA-256 → `backups/`, ignoré par git). Instantané en base : schéma `backup_lot_a_20260925`.

### Points d'attention
- **Toute lecture** de `projects`, `milestones`, `project_documents`, `financings`, `project_quotes`, `project_budget_lines`, `project_deliberations`, `project_authorizations`, `project_communications`, `commissions`, `commission_sessions`, `session_documents`, `commission_members`, `contacts` doit filtrer `.is("deleted_at", null)` ; les listes actives filtrent aussi `projects.archived_at`.
- **Plus de DELETE physique** : utiliser `softDeleteFields()` (`lib/projects/soft-delete.ts`). Une FK RESTRICT qui échoue signale un historique à préserver.
- Parties prenantes = `contacts` ; exposer la forme historique via `STAKEHOLDER_COLUMNS` (`type:categorie`).
- **Ordre de déploiement** : 039 renomme `stakeholders` → à appliquer au moment du déploiement du code du lot A. Supprimer la vue `stakeholders` au lot B.
- Chaque migration a son retour arrière dans `supabase/rollback/` (hors `migrations/`).

### Lot B — parcours de création + écran de vie (branche `claude/projets-lot-b`)
- **040** (appliquée en prod) : `projects.commission_pilote_id` (reprise : 27 projets), `fourchette_estimation`, `echeance_souhaitee`, `evenement_debut|fin`, `lieu`, `jauge`, `blocs_supplementaires` ; table `project_contributors` ; RPC `create_project_from_wizard(jsonb)` (service role uniquement, vérifie l'appartenance à la commune de chaque référence) ; suppression de la vue de compatibilité `stakeholders`.
- **Plus de création silencieuse** : `/admin/projects/nouveau` = `ProjectWizard` (une question par écran, brouillon localStorage, 3 parcours). Suivi simple = 1 écran (titre, commission, élu référent). Événement = rétroplanning calculé à rebours (`proposerJalons`). Investissement = encart marchés publics par fourchette (`encartMarchesPublics`, seuils en constantes jusqu'au lot C).
- **Écran de vie** `/admin/projects/[id]` (n'est plus une redirection vers /phase) : bandeau (photo, type, commission, élu référent, compte à rebours), jauges (avancement + budget « non renseigné » jusqu'au lot C), onglets par type ; `EtapesEditor` (ajout sur une ligne, statut 3 états, retards, pièce jointe/partie prenante/commentaire + note interne, réordonnancement, FAB mobile). Budget/Financeurs en lecture + lien « Vue détaillée (ancienne) » jusqu'au lot C.
- Changement de type : `POST /api/projects/:id/type` (règles `decideTypeChange`, refus/avertissement structurés) ; `PATCH` n'accepte plus `type`. Suivi simple : « Ajouter des devis » / « Ce projet prend de l'ampleur ».
- Composants doctrine : `AlerteBlock` (constat → conséquence → actions, registre), `FieldHelp` (aide repliée après 3 affichages), `LearnMore`, `TypeBadge`, `GaugeLazy` (recharts chargé en différé : 370 → 268 ko sur l'écran de vie).
- Upload documents : type réel déduit de l'extension (liste blanche), rattachement à une étape, note interne ; URLs signées fraîches dans `getProject`.

#### Points d'attention (lot B)
- **SVG + tokens** : l'attribut `fill` ne résout pas `var(--x)` → passer les couleurs recharts par CSS (`.pj-gauge …`).
- Statuts d'étape : fonds `STATUT_COLORS` des tickets, **texte foncé** (l'orange #F59E0B des tickets est à ~2:1).
- `milestones.phase` reste renseignée par l'ancienne interface (toutes les phases des 3 gabarits acceptées) ; les étapes du nouvel écran n'ont pas de phase.

### Lot C — argent : budget, devis, seuils, plan de financement (branche `claude/projets-lot-c`)
- **041** (⚠ à appliquer AU MOMENT du merge : contraintes que l'ancien code ne respecte pas) :
  - `seuils_commande_publique` (table globale versionnée par date d'effet, seed du brief **à revérifier**) + `seuil_applicable()` ; écran `/super-admin/seuils` (nouvelle valeur = clôture de l'ancienne, jamais d'écrasement) + rappel annuel en janvier.
  - Budget : `base` (HT investissement / TTC événement), `taux_tva`, `etat` prévu → engagé → payé, `section`, `chapitre_m57`, `operation` ; montants HT/TTC **générés**.
  - Devis : `montant_ht` obligatoire (CHECK), TTC calculé par trigger, `contact_id` (entreprise), `lot`, `date_reception`, `validite` ; un seul retenu par lot (index unique partiel).
  - Plan : `emprunt_prevu`, `autofinancement_invest|fonct`, `autofinancement_assume` (+ par/le), `date_consultation`, `categorie_achat` ; `project_financement()` (service role) calcule plan + contrôles 20 % / 80 %.
  - **Verrou** `milestones.verrou = 'commencement_execution'` : trigger `trg_milestones_zz_commencement` (nommé « zz » pour passer après la synchro `fait`→`statut`) refuse en cours/terminé sans accusé de réception non refusé ni autofinancement assumé → API 409 `{ alerte }` (message doctrine `ALERTE_COMMENCEMENT`).
- Logique pure : `marches.ts` (seuil à la date de consultation, 3 alertes distinctes, silence si paramètre vide), `financement.ts` (miroir 1:1 de `project_financement`), `money-validation.ts` (HT obligatoire, statuts de subvention).
- UI : `BudgetEditor`, `DevisComparator`, `SubventionsEditor` (accusé de réception central, relance > 21 jours), `PlanFinancement` (recalcul instantané, valeur serveur après enregistrement) ; badges du bandeau (délibération nécessaire, part communale < 20 %, subvention sans accusé de réception) ; jauge « Budget consommé » = engagé / prévu.

#### Points d'attention (lot C)
- **Toute évolution du calcul du plan se fait des deux côtés** : SQL `project_financement` et TS `calculerPlan`.
- L'ancienne vue par phases (`QuotesComparator`) ne sait pas saisir le HT obligatoire : l'écran de vie est la voie normale.
- Un événement n'affiche jamais ni plan de financement, ni FCTVA, ni contrôle 20 % (critère d'acceptation).

### Lot D — subventions et financeurs (branche `claude/projets-lot-d`)
- **042** (appliquée en prod, additive) : `aides_cache` (par commune, écrit par le service role uniquement), `aides_sync_log`, `financeurs_locaux` (édition admin), `financings.source` (`api|local|saisie_libre`) + `aide_ref` + `financeur_local_id`, `campagne_alertes` (une alerte par commune et par mois).
- **API Aides-territoires** (doc publique : https://aides-territoires.beta.gouv.fr/data/, v1.8.4) : `POST /api/connexion/` en-tête `X-AUTH-TOKEN` → jeton Bearer 24 h ; `GET /api/aids/?perimeter_codes=<INSEE>&organization_type_slugs=commune`. Clé : variable d'env **`AIDES_TERRITOIRES_API_KEY`** (jamais en base ni côté client). Lecture tolérante du format (`lirePage`, `normaliserAide`) : `results`/`hydra:member`, `next`/`hydra:view.hydra:next`.
- **Crons** (vercel.json) : `/api/cron/aides-territoires` (lundi 3 h, cache hebdo ; résultat vide ⇒ ancien cache conservé) ; `/api/cron/campagne-subventions` (le 1er du mois 7 h ; actif de septembre à décembre ; `?force=1` pour tester). Protégés par `CRON_SECRET`.
- **Jamais d'appel à l'API dans le rendu** : suggestions = `suggererAides()` sur le cache (onglet Financeurs, récapitulatif de l'assistant via `GET /api/aides/suggestions`). Aucun montant ni taux affiché ; mention « Piste à explorer — … » ; attribution Licence Ouverte + date de mise à jour.
- **Alerte de campagne** : investissements dont `echeance_souhaitee` tombe l'année suivante, sans demande déposée ni autofinancement assumé → push + email à l'élu référent et au(x) maire(s) (`profiles.job_title = 'maire'`) ; bandeau en tête de `/admin/projects` (lien `?campagne=AAAA`).
- Écran `/admin/projects/financeurs` : état du cache, « Actualiser maintenant » (admin, 1×/h), fiches locales. `ProjectDatesEditor` : échéance (investissement) et date/lieu (événement) modifiables sur l'écran de vie.

### Lot E — calendrier, flux iCal, Google Agenda (branche `claude/projets-lot-e`)
- **043** (appliquée en prod, additive) : `calendar_feeds` (jeton aléatoire 192 bits, un lien actif par utilisateur, périmètre `tout|mes`), `google_calendar_links` (jeton de rafraîchissement **chiffré AES-256-GCM**, aucune policy : service role seul), `google_calendar_events` (empreinte des événements poussés).
- **Calendrier** `/admin/calendrier` : étapes (date réelle si terminée, sinon prévisionnelle, repli `echeance`), date des événements, séances, relances de subvention (dépôt + 21 j sans accusé de réception). Filtres type / commission / statut d'étape (dont « en retard ») / élu référent. **Type = fond + icône (tokens `--type-*`), commission = pastille** ; légende en tête ; type et retard dans le texte accessible.
- Logique pure : `lib/projects/calendar.ts` (`construireEvenements`, `restreindreAuProfil`, `filtrerEvenements`, `versIcs`, `texteAccessible`) ; primitives iCal partagées `lib/calendar/ics.ts` (reprises par `convocation.ts`).
- **Flux iCal** : `GET /api/agenda/<jeton>.ics` (public, 404 sans détail si lien inconnu/révoqué ou titulaire sans accès au module) ; gestion `GET|POST|PATCH|DELETE /api/calendar/feed`. Boutons « Ajouter à Google Agenda » (`?cid=webcal://…`) et Apple/Outlook (`webcal://`).
- **Google Agenda** (masqué tant que `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_TOKEN_KEY` manquent) : portée `calendar.app.created` (agenda « GoCiviq — <commune> » créé par l'app, aucun accès aux autres agendas), sens unique GoCiviq → Google. OAuth : `/api/google-calendar/connect` → `/callback` (état HMAC + cookie nonce). Poussée après chaque modification (`synchroniserAgendasApres` via `next/server` `after`) + cron quotidien `/api/cron/google-agenda` (4 h 30). Identifiants d'événements **déterministes** (`idGoogle`) ⇒ pas de doublon en cas de synchronisations concurrentes.

#### Points d'attention (lot E)
- **Rien de confidentiel dans un agenda externe** : titres, dates, type, commission, élu référent, lieu, lien — jamais commentaires ni notes internes. Au lot F, le flag « confidentiel » devra aussi filtrer `evenementsPourProfil` (flux iCal + Google).
- Dates murales (composantes UTC) : afficher avec `timeZone: "UTC"`, publier en `TZID=Europe/Paris`. Minuit UTC = journée entière.
- Toute nouvelle route qui modifie une date visible au calendrier doit appeler `synchroniserAgendasApres(communeId)` avant sa réponse.
- URI de redirection à déclarer dans la console Google : `https://<domaine>/api/google-calendar/callback`.

#### Itération (2026-09-29) — panneau « Ajouter à mon agenda » en 2 étapes
- Maquette Claude Design « Ajout Agenda », **variante 1b** retenue : ① Quels événements ? (toute la commune / ce qui me concerne) ② Dans quel agenda ? (Google Agenda recommandé | autre agenda : lien d'abonnement, iPhone/Mac en `webcal://`, Outlook via `outlook.office.com/…/addfromweb`).
- **Un seul périmètre** appliqué au lien iCal ET à Google (PATCH des deux). Pastille d'état dans l'en-tête (Non configuré / Lien créé / Google Agenda connecté) : l'état est chargé dès le montage.
- Couleurs de la maquette ramenées aux tokens (`--accent`, `--accent-light`, `--success(-light)`, `--destructive`, `--border`, `--fg-muted`) ; aucun nouveau token.
- Sans identifiants Google, la carte Google disparaît et « Mon agenda » occupe toute la largeur.
- Adresse de retour OAuth réelle : `https://www.gociviq.fr/api/google-calendar/callback` (le site est servi sur `www`). En mode Test, Google expire les autorisations au bout de 7 jours : publier l'application.


### Lot F — pilotage : confidentialité, statistiques, reporting, fiche A4 (branche `claude/projets-lot-f`)
- **044** (appliquée en prod, additive) : `projects.confidentiel` (+ motif, par, le) ; `user_voit_projet(uuid)` (SECURITY DEFINER) ; policies `projects_select|update` et `user_can_edit_project()` l'appliquent → les tables filles héritent de la restriction.
- **Règle** (`lib/projects/confidentialite.ts`, miroir 1:1 du SQL) : projet confidentiel visible du **bureau municipal (admin, super_admin)** et des personnes qui le portent (élu référent, agent, contributeurs). Seul le bureau peut (dé)marquer, avec un motif (`PATCH /api/projects/:id`, `ConfidentielControl`).
- Appliquée côté serveur (service role) dans : `listProjects`, `getProject`, `getCommission`, `requireProjectAccess` (toutes les routes `/api/projects/[id]/**` → 404), PATCH/advance, calendrier + flux iCal + Google (`chargerCalendrierBrut(…, viewer)`), notifications (`getProjectSubscribers`), alerte de campagne (bandeau filtré par spectateur ; envois groupés : confidentiels exclus), sélecteur de projets des commissions.
- **Page `/admin/projects` à onglets** (`?onglet=`) : Projets (badges d'alerte retard / sans accusé de réception / part communale < 20 % / délégation dépassée / confidentiel, filtre statut en cours·terminé, pagination par 30), **Statistiques** (avancement général et par commission, budget HT prévu / engagé / payé par commission, subventions sollicitées / accordées / encaissées ; recharts différé, sans animation ; tableau de chiffres équivalent), **Reporting** (puces • / ◦ / ▪, étapes `remonter_au_reporting`, niveau 3 = lignes du commentaire, jamais de note interne ; filtres commission / type / statut ; export PDF et Word ; copier le texte).
- **Fiche projet A4** `GET /api/projects/:id/fiche?format=pdf|docx&variante=complete|communicable` (menu « Exporter la fiche » sur l'écran de vie) : communicable = sans commentaires ni pièces « note interne » ; événement = budget de fonctionnement + rétroplanning, jamais de plan de financement ; bandeau « PROJET CONFIDENTIEL ».
- Logique pure : `pilotage.ts` (statut, alertes, statistiques, reporting), `fiche.ts` ; rendu `pdf-pilotage.tsx` (react-pdf, puces dessinées : Inter n'a pas ◦ ▪ ◆) et `docx-pilotage.ts` (bibliothèque **`docx`**, vraie liste numérotée à 3 niveaux, logos en image) ; chargement `portefeuille-server.ts`, `fiche-server.ts`.

#### Points d'attention (lot F)
- **Toute nouvelle lecture de `projects` en service role doit filtrer la confidentialité** (`filtrerProjetsVisibles` / `peutVoirProjet`), sinon fuite : la RLS ne protège que les lectures avec la clé utilisateur.
- Statut « terminé » = au moins une étape et toutes terminées (pas de colonne dédiée).
- Couleurs recharts : classes `.pj-stats-serie-*` (l'attribut SVG `fill` ne lit pas les variables CSS).
- Vitest : `esbuild.jsx = "automatic"` pour tester les modules `.tsx` serveur.
- **Code mort à valider nominativement au lot G** : `ProjectsStatsDrawer.tsx`, `DonutChart.tsx` (remplacés par l'onglet Statistiques), ancienne fiche par phases `/api/projects/[id]/pdf` + `pdf-document.tsx` + `/admin/projects/[id]/fiche`.

## Session 18 — Menus sans voile, vues du portefeuille, agenda en bouton, corbeille des projets (2026-09-29)

### Prompt de départ
> « Dans admin/projects le bouton outline affiche un menu grisé (filtre noir transparent), ce n'est pas pratique. Vérifie tous les onglets. Dans le calendrier, le CTA "Retrouver ce calendrier dans mon agenda" doit être un bouton fond bleu à droite (Claude Design). Permets la suppression des projets : 30 jours dans le back-office du super-administrateur, qui peut les supprimer à tout moment. Prévois une sauvegarde JSON. »

### Livrés
- **Menus sans voile** : « Plus » → « Autres vues » (liste déroulante, `PortfolioActionsDrawer`) ; « Filtres » s'ouvre dans la page. `RightDrawer` n'est plus utilisé (code mort à valider au lot G).
- **Vues du portefeuille remises sur le nouveau modèle** (plus aucune phase) :
  - **PPI** (`lib/projects/ppi.ts`, page + PDF) : investissements uniquement, année = échéance souhaitée (à défaut création), montant = budget HT prévu (à défaut ancienne estimation, signalée *).
  - **Comparatif des coûts** : investissements, budget HT + coûts d'exploitation de la RPC `project_global_cost`.
  - **Revue mensuelle** : par commission, avancement, étapes en retard, deux prochaines échéances, alertes.
  - **Cartographie** : ⚠ **fuite corrigée** — affichait les projets confidentiels ; filtre `filtrerProjetsVisibles` + parties prenantes rattachées aux étapes.
- **Calendrier** : bouton bleu « Ajouter à mon agenda » à droite du titre + menu (maquette 1a) : Afficher (toute la commune / mes projets) puis Google (recommandé) / Apple / Outlook / Autre. Le lien d'abonnement est créé au premier choix d'agenda.
- **Corbeille des projets** (migration **045**, appliquée en prod après dry run avec purge réelle annulée) :
  - Mise à la corbeille (`DELETE /api/projects/:id`, motif obligatoire) par le bureau, l'élu référent ou l'agent ; **sauvegarde JSON écrite avant** (sinon refus).
  - `/super-admin/corbeille` : restaurer, télécharger la sauvegarde JSON, supprimer définitivement.
  - Cron quotidien `/api/cron/purge-projets` (2 h 15) : purge au-delà de 30 jours.
  - Purge = `project_snapshot()` (JSON de toutes les lignes, format `gociviq.projet.v1`) + copie des pièces jointes et de la photo dans le bucket privé **`project-archives`**, puis `purge_project()` (refuse un projet hors corbeille), puis retrait des fichiers d'origine. Tickets et décisions liés conservés (`ON DELETE SET NULL`).

### Points d'attention
- **Exception à la règle « aucune suppression physique »** décidée par l'utilisateur pour les projets, encadrée par la corbeille de 30 jours et les archives. Toute nouvelle table fille de `projects` doit être ajoutée à `project_snapshot()` **et** à `purge_project()`.
- Les archives (`project-archives`) sont conservées sans limite : définir une durée de conservation avec les Archives départementales.
- Recommandé en plus : sauvegardes quotidiennes Supabase (plan Pro, restauration à un instant donné).

## Session 19 — Émargement : tous les membres, présent / excusé / absent (2026-09-29)

### Prompt de départ
> « J'ai créé une séance sans convoquer les membres (invitation déjà envoyée par mail) : aucun membre n'est renseigné. Quoi qu'il arrive, tous les membres (présent, excusé ou absent) doivent figurer pour l'émargement et pour le compte rendu. »

### Causes
- Seuls les **administrateurs** pouvaient pointer les présences : les éditeurs (quasi tous les élus) voyaient « — » partout.
- Le **compte rendu PDF** ne listait que les membres déjà pointés → aucun membre si personne n'a pointé.
- Pas de statut **« excusé »** (booléen présent/absent seulement) ; un membre retiré de la commission disparaissait de l'historique de ses séances.

### Livrés
- **Migration 046** (appliquée en prod après dry run) : `session_attendance.statut` (`present|excuse|absent`, NULL = non renseigné) synchronisé par trigger avec l'ancien `present` ; `ensure_session_attendance(session)` crée une ligne par membre actif — appelée à la création de la séance et à chaque ouverture tant que le compte rendu n'est pas validé ; rattrapage des séances ouvertes (la séance du 29/09 retrouve ses 6 membres).
- `lib/projects/emargement.ts` (pur, testé) : `listeEmargement` (membres actifs ∪ inscrits à la séance, anciens membres conservés), `repartition`, `peutPointer`.
- Écran de séance : trois boutons Présent / Excusé / Absent, résumé chiffré ; pointage par admin, éditeur, super-admin **ou secrétaire de séance**, et par chaque élu pour lui-même ; signature d'un élu = lui seul, d'un externe = recueillie par un gestionnaire.
- Feuille d'émargement PDF : tous les membres avec statut (« Non renseigné » sinon). Compte rendu PDF : Présents, Excusés, Absents, Présence non renseignée.

### Point d'attention
- Une séance dont le compte rendu est **validé** garde sa liste figée (pas de complément automatique).

### Correctif (même session) — membres de commission invisibles
- **Cause** : la migration 036 (lot A) a ajouté `commission_members.deleted_by → profiles`. L'embed PostgREST `profile:profiles(...)` devenait **ambigu** (deux FK vers `profiles`) → réponse **HTTP 300 / PGRST201**, données `null` **sans erreur visible** → liste des membres vide sur la page commission, l'écran de séance, les destinataires de convocation (depuis le 25/09) et la page publique de réponse. Prouvé dans les logs `edge_logs` Supabase.
- **Correctif** : embeds désambiguïsés `profiles!commission_members_user_id_fkey` (5 requêtes), journalisation des erreurs de lecture des membres, éditeurs membres / projets de commission resynchronisés sur les données serveur.
- **Point d'attention** : toute table qui reçoit une nouvelle FK vers `profiles` (ex. `deleted_by`, `created_by`) rend ambigus les embeds `profiles(...)` existants : **toujours nommer la FK** (`profiles!<table>_<colonne>_fkey`). Tables concernées aujourd'hui : commission_members, commission_sessions, commissions, contacts, financeurs_locaux, milestones, profile_module_overrides, project_budget_lines, project_documents, project_quotes, projects, session_documents, ticket_assignees, tickets.

## Session 20 — PDF : ordre du jour mal mis en forme, feuille d'émargement allégée (2026-09-29)

### Prompt de départ
> « La feuille d'émargement inclut l'ordre du jour, mais entre la mise en forme dans le logiciel et le PDF il y a des problèmes. » → puis « sinon on ne l'intègre pas, l'émargement c'est surtout faire signer les membres présents ».

### Causes
- Texte collé d'un courriel : l'éditeur fait **une ligne = un `<li>`**, avec les numéros saisis à la main. Le PDF ajoutait sa propre numérotation (« 1. 1. Validation… », « 2. municipal… ») ; l'écran, lui, n'affichait aucun marqueur.
- **Italique invisible** : les polices standard Helvetica-Oblique de react-pdf disparaissaient dans les documents complets.
- **Interligne doublé** : dans react-pdf avec Inter, toute valeur de `lineHeight` double l'espacement dès qu'un texte passe à la ligne.
- `<br>` hors liste restait dans le même paragraphe (italique + saut de ligne + titre gras dans un seul `Text`).

### Livrés
- **Feuille d'émargement sans ordre du jour** (il reste dans la convocation et le compte rendu).
- `rich-text.ts` : `MARQUEUR_MANUEL` + marqueur calculé par liste (aucun automatique si un élément commence par « 1. », « a) », « - », « + », « • »…), `<br>` hors liste = nouveau paragraphe ; `marquerListesManuelles()` appliqué par `toRichHtml` → classe `pj-rich-manuel` à l'écran (listes ordinaires : numéros / puces, listes manuelles : aucun marqueur).
- **Police Inter italique embarquée** (`public/fonts/Inter-Italic.woff`, `Inter-BoldItalic.woff`, OFL, `@fontsource/inter` sous-ensemble latin — licence `OFL-Inter.txt`) dans les 4 modules PDF ; `outputFileTracingIncludes` élargi à `public/fonts/**/*`.
- Suppression de tous les `lineHeight` des PDF (commission, pilotage, fiche, en-tête).

### Points d'attention
- **Ne pas remettre de `lineHeight` dans un style react-pdf** (interligne doublé).
- Le sous-ensemble latin couvre le français (accents, œ, €, ’) ; un caractère hors latin en italique retomberait sur la police par défaut.

## Session 21 — Fiche projet : toutes les étapes, chargement animé, fin de la « vue détaillée » (2026-10-02)

### Prompt de départ
> « J'ai ajouté des étapes dans mon projet, j'ai exporté la fiche : les nouvelles étapes ne s'affichent pas. Vérifie que la génération se met à jour à chaque export. La génération de PDF doit avoir une petite animation de chargement. Supprime Vue détaillée (ancienne). »

### Cause
Pas un cache (routes `force-dynamic`, `Cache-Control: no-store`) : `construireFiche` n'affichait **que les jalons** dès qu'un projet en comptait (3 jalons, 11 étapes ajoutées non-jalons → invisibles), triés par date (étapes sans date rejetées en fin).

### Livrés
- Fiche (PDF + Word) : **toutes les étapes**, dans l'ordre de l'écran du projet (`sortEtapes`), jalons repérés (losange dessiné + légende) ; événement : rétroplanning chronologique ; jusqu'à 30 étapes puis « + N autres étapes ».
- Exports fiche (PDF / Word, complète / communicable) et reporting via l'écran de chargement animé `/projects-pdf` (`kind=fiche|reporting`, `format`, `variante`) : `fetch` `no-store` + paramètre horodaté → document régénéré à chaque clic ; Word téléchargé puis message « Document Word prêt ». `kind=project` pointe désormais vers la nouvelle fiche.
- Lien « Vue détaillée (ancienne) » retiré de l'écran de vie (les routes `/phase/...` restent, suppression nominative au lot G).

## Session 22 — Téléchargement des PDF en échec (2026-10-03)

### Symptôme
Téléchargements nommés par un UUID, en échec « Vérifiez votre connexion Internet ».

### Cause
`/projects-pdf` faisait `window.location.replace(blobUrl)` : un lien `blob:` appartient à la page qui l'a créé. Quand le navigateur **télécharge** le PDF au lieu de l'afficher (réglage Chrome « Télécharger les PDF »), la page de chargement est déjà quittée, le blob détruit → échec, et le nom du fichier est l'identifiant du blob.

### Correctif
`PdfLoader` reste sur la page : téléchargement nommé (`Content-Disposition` → `<a download>`) puis écran « PDF prêt » avec **Ouvrir le PDF** (nouvel onglet), **Télécharger à nouveau**, **Fermer l'onglet**. Plus de révocation du blob au démontage. Couvre fiche, reporting, émargement et compte rendu.

### Point d'attention
- Ne jamais naviguer la page vers son propre `blob:` ni le révoquer tant qu'un bouton y renvoie.

## Session 23 — Aides : « Voir la démarche » en 404 (2026-10-03)

### Cause
L'API Aides-territoires renvoie `url` en **relatif** (`/aides/<slug>/`). Stocké tel quel dans `aides_cache.url`, le lien s'ouvrait sur `www.gociviq.fr/aides/…` → 404.

### Correctif
- `urlAbsolue()` (`lib/aides/aides.ts`) : résolution sur `https://aides-territoires.beta.gouv.fr`, http(s) uniquement. Appliquée à `url` et `url_candidature` dans `normaliserAide` (prochaines synchronisations) **et** dans `suggererAides` (répare à l'affichage le cache déjà écrit, sans migration).
- Tests : 3 nouveaux (`lot-d.test.ts`) → 261 ✓.

### Point d'attention
- Ne jamais afficher un lien venant d'une API externe sans le passer par `urlAbsolue` (lien relatif = 404, schéma `javascript:` = XSS).

## Session 24 — Lot G : passerelle signalement → projet, fuite des vues publiques (2026-10-03)

### Fuite corrigée (migration 048, appliquée en prod)
Les vues `tickets_reporting_v`, `commune_stats`, `surveys_trash` étaient accordées à `anon` et `authenticated` sans `security_invoker` : une vue s'exécute avec les droits de son propriétaire et **ignore la RLS**. Avec la seule clé publique, l'API REST renvoyait les 66 signalements (titres, statuts) et les statistiques des communes. → `security_invoker = true`, accès retiré aux rôles clients (l'application ne les lit qu'en service role). Vérifié : `anon` n'a plus aucun accès.

### Passerelle signalement → projet
- **047** (appliquée en prod, sans effet sur l'ancien code) : valeur d'enum `ticket_statut.converti_en_projet` (séparée : Postgres interdit d'utiliser une valeur d'enum dans la transaction qui l'ajoute).
- **049** (⚠ à appliquer AU MOMENT du merge : l'ancien code ne connaît pas ce statut) : `create_project_from_wizard` passe le signalement en `converti_en_projet` (`clos_at`, `clos_by`), refuse un signalement déjà rattaché (« Ce signalement est déjà rattaché à un projet » → 409), journalise ; `tickets_reporting_v` : un converti n'est jamais « en retard ». Essai à blanc avec conversion réelle annulée.
- **Lien unique** : `tickets.project_id` fait foi (lu par `getProject`) ; `projects.source_ticket_id` n'est plus lu.
- « Transformer en projet » ouvre l'assistant (`/admin/projects/nouveau?from_ticket=`, choix du type) ; un signalement déjà rattaché redirige vers son projet. Dernier écran : case « Prévenir le demandeur par email » (présente si un email a été saisi, cochée par défaut).
- Email au demandeur (`lib/emails/signalement-converti.ts`) : **aucun détail du projet** (titre, budget, élus), le projet pouvant devenir confidentiel ; `reply_to` = email de la mairie ; entrée dans le journal du signalement si envoyé. Push à l'auteur du signalement. Envois attendus avant la réponse.
- Écran du signalement : bloc « Projet » (`EtatPasserelle` : convertible / lié / lié confidentiel — ni titre ni lien / projet supprimé → réouverture et reconversion possibles). Tant que le projet existe : ni changement de statut ni réouverture (`mutations.ts`, boutons masqués). « Converti en projet » ne se pose jamais à la main, même super-admin.
- Écran du projet : « Issu du signalement n° X » (lien si le module Signalements est actif).
- Listes en dur remplacées par `groupOf` / `CLOTURE_STATUTS` (carte, tableau de bord) : un converti sort de la file active.
- Correctif au passage : l'écran unique du « suivi simple » n'affichait pas les erreurs de création.
- Tests : `lot-g.test.ts` (10) → 271 ✓ ; `next build` OK.

### Points d'attention
- **Toute nouvelle vue `public`** : `with (security_invoker = true)` et aucun `grant` à `anon` sans besoin explicite.
- Logique pure `lib/projects/passerelle.ts`, accès serveur `passerelle-server.ts` (confidentialité appliquée via `peutVoirProjet`).

### Suppression du code mort (validée nominativement le 2026-10-03)
- **A** composants orphelins : `ProjectsStatsDrawer`, `DonutChart`, `RightDrawer`, `ProjectPhaseAdvanceDialog`, `CollapsibleSection`, `DeleteProjectButton`, `ProjectListView`, `SubscribersEditor`, `lib/projects/state-machine.ts` + son test (33 tests).
- **B** ancienne vue par phases : `/admin/projects/[id]/phase/**`, ancienne fiche `/admin/projects/[id]/fiche`, `/api/projects/[id]/pdf`, `pdf-document.tsx`, `DeliverablePage`, `DeliverableNewSections`, `PhaseFreeAdditions`, `PhaseNaKebab`, `ProjectStepper`, `QuotesComparator`, `progress.ts`, `/api/projects/from-ticket`, routes `advance`, `subscribers`, `deliberations`, `authorizations`, `communications`. **Aucune donnée supprimée** : 3 autorisations et 1 communication saisies restent en base et dans les sauvegardes JSON, sans écran pour les afficher.
- **C** registre `src/modules/**` (jamais importé).
- **D** dépendances `date-fns`, `clsx`, `tailwind-merge`.
- Vérifié par le graphe des imports depuis les pages et routes : plus aucun fichier du module n'est orphelin. Restent hors module, non proposés : `TicketAssignDialog`, `ui/PendingLink`, `lib/logger`.
- Non traités (à valider séparément) : exports inutilisés de `lib/projects/types.ts` (guide des phases), règles CSS des écrans supprimés, colonnes/tables liées aux phases (`phase_progress`, `project_lifecycle_costs`…).
- `npm test` → 238 ✓ (271 − 33 du test de la machine à états) ; `next build` OK.

## Session 25 — Ménage restant du code (2026-10-19)

### Livrés
- **Fichiers orphelins** (graphe des imports depuis pages et routes) : `components/tickets/TicketAssignDialog.tsx`, `components/ui/PendingLink.tsx` (+ ses règles `.civiq-pending-*`), `lib/logger.ts`.
- **CSS des écrans supprimés** : classes absentes de tout le code (préfixes dynamiques `xxx-${…}` pris en compte ; `recharts-*`, `leaflet-*`, `legend-item-*` conservées car posées par les bibliothèques) → 548 règles retirées de `projects.css`, animations et commentaires orphelins compris. `flow.css` supprimé : sa seule règle vivante (`.pj-deliv-segment`, parties prenantes) est reprise dans `projects.css`.
- **Exports morts** retirés itérativement (aucune référence nulle part) : guide des phases, livrables, icônes et libellés de phases, métadonnées de gabarits, libellés autorisations / communications / budget / devis de l'ancienne interface (`types.ts` 1 106 → 482 lignes), `formatPercent`, `BudgetSection`, `notifyProjectPhaseChanged`, `notifyMilestoneDue`.
- `npm test` → 238 ✓ ; `next build` OK. Environ 4 600 lignes retirées.

### Non fait, volontairement : colonnes et tables de l'ère des phases
`projects.phase` est encore exigée par `create_project_from_wizard` ; `project_lifecycle_costs` alimente `project_global_cost` (comparatif) ; `project_subscribers` sert aux notifications ; `commune_settings` porte la délégation et le FCTVA ; `project_snapshot()` / `purge_project()` lisent toutes ces tables ; `phase_progress` (31 projets), 3 autorisations, 1 communication et 7 lignes d'historique de phases sont des données réelles. Les retirer demande un lot dédié (archivage préalable, réécriture des fonctions, migration réversible).

## Session 26 — Projets : clôture, retour selon le parcours, filtres mémorisés, envoi d'étape, glisser-déposer (2026-10-19)

### Prompt de départ (lot 1 sur 3 ; ensuite Financeurs, puis Commissions & calendrier)
> « Quand un dossier est terminé il est possible de le clôturer. Le bouton "Tous les projets" doit renvoyer vers la page d'où l'on vient. La page projet enregistre les préférences de filtres de chaque utilisateur. Chaque étape doit pouvoir être envoyée par email (PJ, message prérédigé, 1 clic). Déplacer les tâches par clic long et glisser-déposer. Remplacer l'icône bulle par un engrenage. »

### Livrés
- **Migration 050** (appliquée en prod après essai à blanc avec purge réelle annulée, additive) : `projects.clos_at|clos_par|clos_bilan`, `profiles.preferences` (jsonb), table `milestone_envois` (service role seul), `project_snapshot()` / `purge_project()` étendues à `milestone_envois`.
- **Clôture** : `POST /api/projects/:id/cloture` (`clore` + bilan facultatif / `rouvrir`) ; `ClotureControl` (avertit si des étapes ne sont pas terminées). Un projet clôturé est en **lecture seule** : `requireProjectEdit` renvoie 409 (option `autoriserClos` pour la clôture et la corbeille). Statut `cloture` dans `pilotage.ts` (prime sur l'avancement, coupe les alertes) ; exclu de l'agenda / iCal / Google, de l'alerte de campagne, de la cartographie et du sélecteur de projets des commissions ; filtre « Clôturé » au reporting ; badge dans la liste.
- **Filtres mémorisés par utilisateur** : `lib/projects/preferences.ts` (statut `ouverts` par défaut — en cours + terminés non clôturés —, types, commissions) ; `PUT /api/preferences` (clés en liste blanche, profil de l'utilisateur connecté uniquement) ; sauvegarde 600 ms après le dernier changement. La recherche texte n'est pas mémorisée.
- **Retour selon le parcours** : `NavigationTracker` (AdminShell) mémorise page courante et précédente en `sessionStorage` (la navigation Next.js ne met pas à jour `document.referrer`) ; `RetourContextuel` sur l'écran de vie et l'assistant de création : séance, commission, calendrier, signalement, liste filtrée, vues du portefeuille, tableau de bord ; conservé tant qu'on navigue dans le projet (onglets, édition).
- **Envoi d'une étape par email** : icône enveloppe → `EnvoiEtape` ; `GET|POST /api/projects/:id/milestones/:mid/envoi`. Message prérédigé (`lib/projects/envoi-etape.ts` : projet, commission, échéance, statut, précisions, contacts utiles, pièces, signature), destinataires suggérés (parties prenantes de l'étape présélectionnées, derniers destinataires, élu référent / agent, adresse de la mairie) + adresse libre, pièces jointes de l'étape cochées (20 Mo max), copie à l'expéditeur, `reply_to` = expéditeur. **Jamais de note interne** (commentaire ni pièce). Historique (`milestone_envois`, échecs compris). `sendEmail` accepte plusieurs destinataires et `cc`.
- **Glisser-déposer** : `useReordonnerEtapes` — appui long 400 ms n'importe où sur la ligne (souris ou doigt ; > 8 px avant le délai = défilement, annulé) ou poignée immédiate ; indicateur d'insertion ; nouvel ordre complet en une requête `POST …/milestones/reorder` (10, 20, 30…). Flèches haut/bas conservées (clavier).
- Icône « réglages de l'étape » : engrenage (`Settings`) au lieu de la bulle.
- Tests : `cloture-etapes.test.ts` (15) → 253 ✓ ; `next build` OK. Glisser-déposer (poignée, appui long, annulation au défilement), panneau d'envoi et affichage mobile vérifiés dans le navigateur sur une page de test temporaire (données factices, non commitée).

### Points d'attention
- **Toute nouvelle route d'écriture sur un projet passe par `requireProjectEdit`** (verrou des dossiers clôturés).
- **Toute nouvelle lecture de projets pour l'agenda, les alertes ou les sélecteurs** filtre `clos_at` (et `archived_at`).
- `profiles.preferences` : n'ajouter une clé qu'avec son lecteur normalisateur dans `/api/preferences`.

## Session 27 — Financeurs : recherche par mots-clés, onglet pour les suivis simples (2026-10-19)

### Prompt de départ (lot 2 sur 3)
> « Dans Financeurs, pouvoir rechercher un financement par mots-clés dans Aides-territoires : beaucoup de financeurs proposés ne correspondent pas. Les projets simples peuvent aussi avoir l'onglet Financeurs. »

### Livrés
- **Recherche à la demande** : `GET /api/aides/recherche?q=` → API Aides-territoires **côté serveur** (clé jamais exposée), paramètre **`keyword`** (API v1.8 ; `text` est l'ancien nom), périmètre = code INSEE des paramètres, `organization_type_slugs=commune`, 2 pages au plus. Aides closes écartées, doublons retirés, ordre de pertinence de l'API conservé, 30 résultats max, liens absolus, ni montant ni taux. Messages clairs si la clé ou le code INSEE manquent, ou si l'API ne répond pas.
- Jeton Bearer gardé en mémoire de l'instance (20 h) ; nouvel essai avec un jeton neuf sur 401/403 (`jetonEnCache`, `oublierJeton` dans `lib/aides/sync.ts`).
- `RechercheAides` dans l'onglet Financeurs, au-dessus des suggestions automatiques ; les résultats réutilisent `PistesFinancement` (props `titre`, `deja`) : « Voir la démarche », « Préparer une demande », aides déjà ajoutées signalées.
- **Suivi simple** : onglet Financeurs (demandes de subvention, recherche, suggestions, fiches locales cochées « Suivi simple »).
- Logique pure : `normaliserMotsCles`, `filtrerResultats` (`lib/aides/aides.ts`). Tests : `financeurs-recherche.test.ts` (3) → 256 ✓ ; `next build` OK.

### Points d'attention
- La recherche appelle l'API à la demande de l'utilisateur : ce n'est pas un appel « pendant le rendu » (règle du lot D), qui reste réservée au cache.
- Non testable en local (clé seulement sur Vercel) : vérifier en production qu'une recherche ramène des résultats pertinents ; si l'API ignorait `keyword`, la liste serait celle du périmètre entier.

## Session 28 — Commissions & agenda : secrétariat en copie, titulaires / suppléants, compte rendu en pièce jointe, agenda nommé et filtré (2026-10-19)

### Prompt de départ (lot 3 sur 3)
> « Permettre au secrétariat et/ou aux agents de la mairie (plusieurs, à configurer) d'être en copie des convocations, comptes rendus et mails échangés via la plateforme. Signaler si un membre est titulaire ou suppléant, pour choisir l'envoi de la convocation selon le statut. Joindre le compte rendu en PJ (PDF ou Word) au lieu de le rédiger. Le partage iCal doit afficher un nom propre, et l'utilisateur choisit les commissions à ajouter. »
> Choix de l'utilisateur : liste commune + ajustable par commission ; suppléants convoqués selon un réglage par commission.

### Livrés
- **Migration 051** (appliquée en prod après essai à blanc, additive) : `commune_settings.copie_emails`, `commissions.copie_emails` (NULL = liste de la commune) et `convoquer_suppleants`, `commission_members.statut_membre` (`titulaire|suppleant`, CHECK), `commission_sessions.cr_fichier_*`, `calendar_feeds.commissions` et `google_calendar_links.commissions` (NULL = toutes).
- **Secrétariat en copie** (`lib/projects/copie.ts`, `copie-server.ts`) : liste dans les paramètres du module (admin), remplaçable par commission (dialogue « Modifier la commission »).
  - Convocations : un email **séparé** au secrétariat, sans lien personnel de réponse (`buildConvocationEmail({ copieDe })`), pour les envois groupés seulement (pas pour le renvoi à un membre).
  - Comptes rendus : un email avec la pièce jointe, envois groupés seulement.
  - Étapes de projet envoyées par email : case « Mettre le secrétariat en copie » (liste de la commission pilote, sinon de la commune), en `cc`.
- **Titulaires / suppléants** : choix à l'ajout, bascule d'un clic sur le badge (`PATCH /api/commissions/:id/members/:mid`, rôle et statut) ; réglage « Convoquer aussi les suppléants par défaut ». `convoqueParDefaut` (`emargement.ts`, module sans dépendance serveur) : présélection à la création de séance (+ bouton « Ajouter les suppléants ») et envoi groupé du panneau Convocations ; un suppléant reste convocable ligne par ligne.
- **Compte rendu en fichier** : onglets « Rédiger / Joindre un fichier » ; `POST|DELETE …/minutes/fichier` (PDF, DOC, DOCX, ODT ; 20 Mo ; secrétaire de séance ou admin ; verrouillé une fois validé) ; bucket privé `project-documents`, ancien fichier conservé. `documentCompteRendu()` : le fichier déposé prime pour le téléchargement et l'envoi par email, sinon PDF généré. Nom de fichier ASCII + `filename*` UTF-8.
- **Agenda** : nom lisible `nomAgenda()` (« GoCiviq — Châteauneuf · Voirie · mes projets ») dans `X-WR-CALNAME` ; adresse lisible `…/api/agenda/<jeton>/<nom>.ics` (nouvelle route, l'ancienne forme reste valable ; handler commun `lib/calendar/flux.ts`) ; nom transmis à Outlook ; panneau : nom mis en avant, « Copier le lien d'abonnement », lien brut replié. Choix des commissions (cases à cocher, enregistré aussitôt) appliqué au flux iCal **et** à Google (`restreindreAuxCommissions`).
- Correctifs au passage : `PATCH …/minutes` vérifie que la séance appartient à la commission de l'URL ; les notifications de validation ignorent les membres retirés.
- Tests : `commissions-agenda.test.ts` (10) → 265 ✓ ; `next build` OK ; agenda (filtre, vue Apple), dépôt du compte rendu et badges vérifiés dans le navigateur (page de test temporaire, données factices, non commitée).

### Points d'attention
- Une copie au secrétariat n'est **jamais** l'email personnel d'un membre (liens de réponse = jeton personnel).
- Le dernier segment de l'adresse du flux est décoratif : seul le jeton compte. Changer de commissions change l'adresse affichée, pas le jeton (les abonnements existants continuent).
- Certaines applications (iOS notamment) nomment un abonnement d'après l'adresse : l'aide du panneau invite à le renommer.

### Correctifs (même session, retours de l'utilisateur)
- **Projet clôturé** : retiré des « Projets suivis » des commissions (`getCommission` filtre `clos_at` et `archived_at`).
- **Suppression d'un compte en échec** (« Database error deleting user ») : 14 clés étrangères « auteur » en NO ACTION bloquaient dès qu'il y avait de l'historique (signalements clôturés, rapports…). À l'inverse, `commission_members.user_id` et `session_attendance.conseiller_user_id` étaient en CASCADE : supprimer un élu aurait effacé ses appartenances et ses émargements. **Migration 052** (appliquée en prod après essai à blanc : compte bloquant supprimé, 3 signalements conservés ; élu de test : 5 émargements et nom conservés) : toutes en `ON DELETE SET NULL` ; déclencheur `trg_profiles_conserver_historique` (avant suppression du profil) qui transforme ses appartenances en membres nommés et rattache ses émargements anciens ; rattrapage des 17 émargements anciens sans membre. Message d'erreur en français côté route.
- **Envoi d'une étape** : liste « Ajouter un utilisateur (services, élus)… » des comptes de la commune, groupés par fonction (référentiel partagé `lib/profils/fonctions.ts`, repris par la page super-admin).
- **Filtres de la liste non conservés** : la sauvegarde serveur fonctionnait, mais un rendu en cache (retour arrière, cache du routeur) remontait le composant avec les préférences d'un rendu précédent. Copie locale horodatée (`localStorage`, 12 h, par utilisateur) appliquée au montage et renvoyée au serveur si celui-ci est en retard. Vérifié dans le navigateur (démontage / remontage avec préférences périmées).

#### Point d'attention
- **Toute nouvelle clé étrangère vers `profiles` ou `auth.users`** : `on delete set null` pour un auteur ou un historique, jamais NO ACTION (bloque la suppression du compte) ni CASCADE sur des archives.

## Session 29 — Financeurs : refonte visuelle et animation « Préparer une demande » (2026-10-19)

### Prompt de départ
> « Améliorer le design de Financeurs pour plus de clarté (2 maquettes fournies). Quand je clique sur "+ Préparer une demande", petite animation qui montre la demande se déplacer dans Financeurs, sans alourdir. »

### Livrés
- **Pistes** (`PistesFinancement`, maquette 1) : carte = financeur (marine) + titre, échéance en pastille (« Avant le 31 déc. 2026 » ; à moins de 3 mois, carte et pastille en `--warning`), « Au fil de l'eau » sinon ; thématiques en étiquettes courtes colorées par famille (dernier segment de « Thème / Sous-thème ») ; « Voir la démarche » + « Préparer une demande » (contour accent). En-tête « N pistes pour « … » », mention « À vérifier : l'éligibilité… », tri affiché (date limite pour la recherche, pertinence pour les suggestions). 4 pistes puis « N autres pistes · Afficher la suite ». Recherche : carte, loupe dans le champ.
- **Demandes** (`SubventionsEditor`, maquette 2) : regroupées par état (À relancer, À déposer, En attente d'AR, En cours d'étude, Accordé, Soldé, Refusé) avec pastilles ; carte = financeur + sigle (DETR, DSIL…, `sigleDispositif`), libellé du dispositif, frise déposé → accusé de réception → décision (`friseSubvention` ; « Sans accusé de réception depuis N sem. » en rouge), montant demandé ou accordé « sur » le montant demandé ; bouton « Saisir l'AR » (rouge) / « Renseigner le dépôt » / « Mettre à jour ».
- **Animation** (`lib/ui/envol.ts`, Web Animations API, sans dépendance) : la nouvelle demande est ajoutée aussitôt à la liste (événement `civiq:subvention-ajoutee`), une copie de la carte s'envole jusqu'à elle (arrêt au bord de l'écran si elle est hors champ), la page défile jusqu'à la demande, qui s'illumine brièvement. Rien si « réduire les animations » ; garde-fou si l'onglet ne dessine pas.
- **Correctif** : une demande préparée depuis une piste n'apparaissait dans la liste qu'après rechargement (état local jamais resynchronisé) ; la liste suit désormais les données du serveur.
- Couleurs : uniquement les tokens existants (`--marine`, `--accent(-light|-hover)`, `--success(-light)`, `--warning(-light)`, `--type-event(-light)`, `--destructive` via `color-mix`).
- Logique pure : `lib/aides/presentation.ts`, `lib/projects/subventions-vue.ts`. Tests : `financeurs-design.test.ts` (6) → 271 ✓ ; `next build` OK ; rendu et animation vérifiés dans le navigateur (page de test temporaire, données des maquettes).

### Itération (même session) — l'aide d'origine reste attachée à la demande
> « Quand j'ajoute un financeur depuis l'API Aides-territoires, il faut garder le lien externe vers la démarche et toutes informations utiles. »
- **Migration 053** (appliquée en prod après essai à blanc, additive) : `financings.aide_url`, `aide_url_candidature`, `aide_date_limite`, `aide_infos` (description, thématiques, nature, porteurs, périmètre, récurrence, appel à projets). Rattrapage depuis `aides_cache` des demandes existantes (9, dont 7 actives).
- À la création depuis une piste (suggestion **ou recherche**, hors cache) : `infosAideDepuis()` copie ces champs ; fiche locale : son lien. Côté serveur (`parseFinancing`) : liens rendus absolus, http(s) seulement (`urlAbsolue`), informations bornées (`lireInfosAide`). La recherche renvoie désormais la description (1 200 caractères).
- Carte de la demande : « Voir la démarche », « Déposer chez le financeur », date limite (orange si proche et pas encore déposée), « Informations sur l'aide » dépliable avec mention de la source.
- Tests : 274 ✓ ; `next build` OK ; carte vérifiée dans le navigateur.

## Session 30 — Gros fichiers (dépôt direct), étapes d'un événement déplaçables, onglets par type (2026-11-07)

### Prompt de départ
> « Dans un projet de type événement on ne peut pas déplacer les étapes comme dans un projet simple ou investissement. Vérifie que l'ensemble des fonctionnalités améliorées soit bien déployé partout ! Message d'erreur en voulant joindre un fichier de 8 000 Ko : « Unexpected token 'R', "Request En"... is not valid JSON ». » — puis « peut-on trouver un moyen de stockage externe ? »

### Cause
Vercel refuse toute requête de plus de **4,5 Mo** et répond en texte (« Request Entity Too Large ») : le navigateur tentait de le lire comme du JSON. Le stockage était déjà externe (Supabase Storage) ; c'est le **trajet** du fichier, via nos fonctions, qui bloquait. La limite affichée de 20 Mo n'était donc jamais atteignable.

### Livrés
- **Dépôt direct** : `lib/storage/depot-direct.ts` (serveur) et `lib/storage/televerser.ts` (navigateur). ① `{ etape: "preparer" }` : droits vérifiés, chemin choisi par le serveur, lien de dépôt signé (`createSignedUploadUrl`) ; ② le navigateur envoie à Supabase (`uploadToSignedUrl`, clé publique) ; ③ `{ etape: "enregistrer", path }` : droits revérifiés, chemin sous le préfixe attendu, fichier présent, **taille relue côté stockage** (retiré si trop lourd). Format et taille également imposés par le bucket.
- Appliqué à : documents de projet (`DocumentsEditor`), pièces jointes d'étape (`EtapesEditor`), devis (`DevisComparator`), documents de séance, feuille d'émargement signée, compte rendu déposé en fichier. Les routes n'acceptent plus le multipart.
- `lireReponse()` : toute réponse non JSON devient un message clair (« Fichier trop volumineux. ») — aussi pour photo de projet, logo, bannière (≤ 5 Mo, encore en multipart).
- **Migration 054** (appliquée en prod après essai à blanc) : `.odt` accepté par le bucket `project-documents` (le compte rendu le promettait, le bucket le refusait).
- **Événement** : étapes déplaçables (poignée, appui long, flèches) comme les autres types ; la liste suit l'ordre manuel (une étape en retard reste signalée sur sa ligne mais ne remonte plus en tête). Une nouvelle étape se range à sa date (`ordrePourDate`).
- **Onglets** : Financeurs pour l'événement (les fiches locales cochées « Événementiel » n'avaient aucun écran), Documents pour le suivi simple.
- Vérifié sur le stockage de production : 8 Mo déposé via lien signé et relu, 21 Mo refusé par le bucket, fichiers de test supprimés. Tests : `televersement-evenement.test.ts` (7) → 281 ✓ ; `next build` OK ; rétroplanning (poignée, glisser) vérifié dans le navigateur (page de test temporaire, non commitée).

### Points d'attention
- **Tout nouveau dépôt de fichier passe par `televerser()` + `depot-direct`**, jamais par un corps multipart (> 4,5 Mo = refus de Vercel).
- Le chemin est **toujours** choisi par le serveur ; à l'enregistrement, contrôler le préfixe (commune, projet ou séance) et, si besoin, le motif du nom.
- Pièces jointes de clôture des signalements (`/api/tickets/upload-document`) : bucket « tickets » inexistant et route trop permissive — traité à part.

## Session 31 — Pièces jointes de clôture des signalements (2026-11-07)

### Cause
`/api/tickets/upload-document` écrivait dans un bucket « tickets » **qui n'a jamais existé** : toutes les pièces jointes du rapport de clôture échouaient (0 sur 70 rapports en prod). La route n'exigeait que d'être connecté (chemin fourni par le client : n'importe quel compte pouvait écrire sous `tickets/<autre commune>/…`), prenait le type MIME du navigateur et faisait transiter le fichier par Vercel (4,5 Mo max pour 10 Mo promis). `closeTicketWithReport` enregistrait tel quel les chemins envoyés par le client. Les pièces n'étaient relues nulle part.

### Livrés
- **Migration 055** (appliquée en prod après essai à blanc, additive) : bucket **privé** `tickets-documents` (20 Mo ; PDF, Word, Excel, ODT, ODS, texte), aucune policy (service role + liens signés). Retour arrière : refuse un bucket non vide ; `storage.protect_delete()` impose `set_config('storage.allow_delete_query','true', true)` pour un DELETE direct sur les tables Storage.
- `lib/tickets/documents-rapport.ts` (pur, testé) : type MIME déduit de l'extension, chemin `tickets/<commune>/rapports/<uuid>_<nom-ascii>.<ext>` choisi par le serveur (le nom d'origine simplifié reste lisible), `estCheminRapportValide`, `nomAffichable`.
- Route en **dépôt direct** (`depot-direct` / `televerser`) : `ticket_id` obligatoire, rôle admin / éditeur / super-admin, signalement de la commune de l'utilisateur, taille relue côté stockage.
- `closeTicketWithReport` : chaque chemin doit être sous le préfixe de la commune du signalement **et** présent dans le bucket ; une nouvelle clôture (après réouverture) conserve les pièces de la précédente.
- Écran du signalement : liste des pièces jointes dans « Rapport d'intervention » (liens signés 1 h, téléchargement sous le nom lisible).
- Tests : `tests/unit/tickets/documents-rapport.test.ts` (5) → 286 ✓ ; `tsc` 0 ; `next build` OK. Dépôt réel non exercé localement (session Supabase requise).

### Points d'attention
- Un agent **assigné** qui ne serait ni admin ni éditeur peut ouvrir l'assistant de clôture mais pas déposer de document (photo ou « sans pièce jointe » restent possibles).
- `tickets-photos` était lisible et inscriptible par tout compte connecté (policies de la migration 010) : resserré en Session 32 (migration 056).

## Session 32 — Photos de signalement : accès Storage limité à la commune (2026-11-07)

### Constat
Les policies Storage du bucket privé `tickets-photos` (migration 010) autorisaient **tout compte connecté**, administré sans commune compris, à lire et déposer des photos de **toutes les communes**. La lecture applicative passe déjà par le service role (`getPhotoSignedUrl`) ; le dépôt, lui, est fait par le navigateur avec la clé utilisateur (`TicketPhotoUpload`, chemin `<commune_id>/<uuid>.jpg`), d'où le choix de **restreindre** les policies plutôt que de les supprimer. Le serveur, qui écrit `ticket_photos` en service role, acceptait n'importe quel `storage_path` reçu.

### Livrés
- **Migration 056** (essai à blanc en prod avec `DRYRUN_OK`, non appliquée) : `tickets_photos_read|upload` = super-admin, ou admin/éditeur dont le premier dossier du chemin est `my_commune_id()` ; `tickets_photos_delete` = super-admin, ou dans sa commune l'auteur du fichier ou un admin. Policies réservées au rôle `authenticated`. Retour arrière : `supabase/rollback/056_tickets_photos_policies_down.sql`.
  - Essai : éditeur → voit les photos de sa commune, dépôt dans sa commune accepté, dans une autre refusé (42501) ; compte sans profil → ne voit rien, dépôt refusé ; super-admin → tout.
- `src/lib/tickets/photos.ts` : `cheminPhotoValide` / `verifierCheminsPhotos` (`<commune_id>/<uuid>.<jpg|png|webp|heic>`, pas de sous-dossier ni `..`) appelés par `createTicket`, `updateTicket` et `closeTicketWithReport` avant toute écriture de `ticket_photos`. Les 57 lignes existantes en prod respectent ce format.
- Tests : `tests/unit/tickets/photos.test.ts` (6).

### Points d'attention
- Appliquer 056 en même temps que le déploiement (elle ne casse pas l'ancien code : il dépose déjà sous le dossier de la commune).
- Un super-admin sans commune ne peut pas créer de signalement (`createTicket`) : le contrôle de chemin n'ajoute pas de restriction pour lui.
- 12 fichiers orphelins (déposés puis jamais rattachés à un signalement) restent dans le bucket.

## Session 33 — Tickets d'intervention : audit, maquettes, lot 6 pièces jointes (2026-11-07)

### Prompt de départ
> Faire évoluer le module Tickets sur 6 axes (droits de consultation, catégories, PWA par profil, tableau de bord direction, périscolaire, bug des pièces jointes). Phase 1 audit + architecture, phase 2 maquettes Claude Design, phase 3 lots 6 → 1 → 2 → 3 → 4 → 5.

### Phases 1 et 2
- Livrable : `docs/audit-module-tickets.md` (audit, matrice, UX, schéma cible, reprise des 103 tickets, plan, conservation RGPD / archives publiques).
- Décisions : **matrice fonction × action par commune, réglée par le super-admin** ; super-admin voit tout ; accès au module = activation par utilisateur ; fonctions `dst`, `accueil`, `responsable_service` à ajouter ; services = liste propre à chaque mairie ; données « enfant » : prénom + initiale, aucune donnée de santé, effacement après l'année scolaire suivant la clôture (à valider par le DPO).
- Maquettes (canevas Claude Design, privé) : retenues **1A** (liste par urgence), **2A** (une question par écran, + consigne gaz, + hors ligne), **3A** (onglets Détails / Pièces jointes / Journal), **4B** (direction : alertes d'abord) et **4A en page publique** pour les habitants (option par commune, chiffres agrégés).

### Lot 6 — pièces jointes
- **Cause** (vérifiée en production sur #111) : les photos s'affichaient en `<img>` sans lien ni visionneuse (le clic ne faisait rien) ; liens signés d'1 h fabriqués au rendu, morts dans une PWA restée ouverte ; chaque vignette chargeait la photo entière (≈ 1 Mo) ; liste tronquée à 100 (103 tickets).
- **Adresses stables** : `GET /api/tickets/:id/photos/:photoId[?taille=miniature][&telecharger=1]` et `GET /api/tickets/:id/documents/:nom[?telecharger=1]` — droits vérifiés à chaque ouverture (`lib/tickets/acces-server.ts`, point d'entrée unique que le lot 1 complétera), puis redirection vers un lien signé de 10 min, réutilisable 5 min par le navigateur (`private`).
- `PhotoGallery` : vignettes = miniatures, visionneuse plein écran (Échap, ← →, balayage, « Ouvrir en grand », « Télécharger »). PDF ouverts dans un onglet, Word / Excel téléchargés.
- **Miniatures** (480 px) déposées par `TicketPhotoUpload` sous `<commune>/miniatures/` ; sans miniature (photos antérieures), la route sert la photo entière. Offre Supabase gratuite : pas de transformation d'image à la volée.
- `listTickets` : plus de limite implicite de 100, photos lues pour les seuls signalements listés (avant : toutes les photos de la plateforme), requête morte supprimée.
- **Migration 057** (appliquée en prod le 2026-11-07 après essai à blanc, avec le déploiement de la PR 27) : lecture directe du bucket `tickets-photos` limitée à ses propres fichiers (nécessaire à `remove`) ; super-admin inchangé.
- Tests : `tests/unit/tickets/pieces.test.ts` (7) → 299 ✓ ; `next build` OK ; visionneuse vérifiée dans le navigateur (bureau + mobile, page de test temporaire non commitée) ; routes : 401 sans session.

### Points d'attention
- **Ne jamais remettre de lien signé dans une page** : utiliser `urlPhoto` / `urlDocument` (`lib/tickets/pieces.ts`). Exception : la génération PDF côté serveur (`/api/tickets/pdf`).
- Toute nouvelle route qui sert un contenu de signalement passe par `accesTicketEnLecture`.
- 057 appliquée : la lecture directe du bucket `tickets-photos` est limitée à ses propres fichiers.

### Lot 1 — droits de consultation (même session)
- **Migration 058** (appliquée en prod le 2026-11-07 après essai à blanc, avant le déploiement de la PR 28) : fonctions `dst`, `accueil`, `responsable_service` ; `ticket_fonction()` ; tables `services`, `service_membres`, `ticket_matrice` (par commune : `voit` rien/siens/service/commune, `voit_restreints`, `actions` jsonb oui/non/si_assigne), `ticket_destinataires` ; `tickets.service_id`, `tickets.confidentialite` ; `user_voit_ticket()` (RLS de tickets et tables filles → temps réel) ; matrice « compatibilité » posée sur les communes où le module est actif (tout le monde voit les tickets standard, comme avant), matrice par défaut ailleurs et sur toute nouvelle commune (trigger).
- `lib/tickets/droits.ts` (pur, **miroir 1:1 de user_voit_ticket**) : `peutVoirTicket`, `peutAgir`, `peutCreer`, `assignationAutorisee` (« si assigné » = s'ajouter soi-même), `MATRICE_DEFAUT` / `MATRICE_COMPAT` ; test qui compare la matrice par défaut au SQL.
- `lib/tickets/droits-server.ts` : `chargerSpectateur` (cache par requête), `filtrerVisibles`, `chargerTicketVisible`, `destinatairesVisibles` (notifications), journal `audit_log` (`ticket.consultation` une fois par jour, `ticket.modification`), `journalDesAcces`.
- Appliqué à : liste, compteurs, carte, statistiques (+ vue reporting filtrée), impression et PDF (droit « exporter »), fiche, modifier, clôturer, dépôt de documents, routes de pièces jointes, tableau de bord, notifications urgentes, module Projets (pré-remplissage, titre du signalement d'origine).
- Actions (`mutations.ts`) : toutes vérifiées par la matrice ; nouvelles `changerServiceTicket`, `modifierVisibiliteTicket`.
- Écrans : matrice dans `/super-admin/communes/[id]` (section « Tickets — droits par fonction ») ; `/admin/tickets/parametres` (services et membres, admin de la commune ou super-admin) ; carte « Service et visibilité » + « Journal des accès » sur la fiche ; étape « Service et visibilité » à la création ; badges Restreint / Confidentiel.
- Tests : `droits.test.ts` (17) → 316 ✓ ; `next build` OK ; composants vérifiés dans le navigateur (page de test temporaire, API simulée, non commitée).

#### Points d'attention (lot 1)
- **Appliquer 058 AVANT de déployer le code** : sans `ticket_matrice`, le nouveau code ne montre aucun ticket (aucune ligne de matrice = « rien »). L'ancien code supporte 058 (matrice de compatibilité).
- **Toute nouvelle lecture de tickets en service role** passe par `filtrerVisibles` / `chargerTicketVisible` / `getTicket(…, spectateur)` ; `listTickets` exige le spectateur.
- **Toute évolution de la règle se fait des deux côtés** : `user_voit_ticket()` (SQL) et `peutVoirTicket()` (TS).
- `ticket_destinataires` et `services` ont deux FK vers `profiles` : nommer la FK dans les embeds.
- Le super-admin voit tout, confidentiels compris (décision du 2026-11-07).

### Lot 2 — catégories, urgence, délai cible, transmission (même session)
- **Migration 059** (appliquée en prod le 2026-11-07 après essai à blanc, avant le déploiement) : `ticket_categories` (taxonomie **par commune** : 16 catégories, 81 sous-catégories du brief, avec service par défaut, urgence et visibilité proposées, délai cible en heures, gestionnaire extérieur, consigne d'urgence — gaz, câble tombé), copiée par `ticket_categories_seed()` sur chaque commune et à la création (trigger) ; `tickets.categorie_id`, `urgence` (faible · normale · urgente · danger immédiat), `delai_cible_le`, `transmis_a|le|reference`. Reprise des 103 tickets (aucun délai inventé pour l'historique). Déclencheur `tickets_sync_categorie_urgence` : `categorie` (enum) et `priorite` restent synchronisées dans les deux sens pour l'ancien code et les écrans non migrés (stats, PDF, carte).
- `lib/tickets/categories.ts` (pur) : arbre, chemin, réglages effectifs (sous-catégorie → catégorie), urgence (miroir du déclencheur), délai cible, `suggererCategorie` (mots-clés) ; `categories-validation.ts` ; tests sur la taxonomie **lue dans la migration** (source unique).
- Création : catégorie → sous-catégorie, consigne d'urgence en tête, urgence 4 niveaux, préréglages (urgence, service, visibilité). Serveur : catégorie de la commune vérifiée, service par défaut si aucun choisi.
- Modification : catégorie (liste groupée), urgence, bloc « Transmis à ». Fiche et liste : chemin de catégorie, urgence, badge « Délai dépassé / proche », transmission.
- Paramètres : éditeur des catégories (réglages par niveau, ajout, suppression logique) ; `/admin/tickets/requalifier` (tickets « Autre » avec suggestion, application unitaire ou groupée via `updateTicket`).
- L'audit d'une modification de ticket restreint/confidentiel ne recopie plus son contenu.
- Tests : `categories.test.ts` → 338 ✓ ; `next build` OK ; formulaire et éditeur vérifiés dans le navigateur (page temporaire, données simulées).

#### Points d'attention (lot 2)
- **Appliquer 059 AVANT de déployer le code** (le nouveau code lit `ticket_categories`, `urgence`). L'ancien code supporte 059.
- **Évolution de la correspondance urgence ↔ priorité** : des deux côtés (déclencheur SQL et `categories.ts`).
- Les statistiques, la carte et le PDF lisent encore `categorie` / `priorite` (synchronisées) : à migrer au lot 4.
- Une catégorie supprimée n'est plus proposée ; ses tickets gardent `categorie_id` mais s'affichent « Sans catégorie ».

### Lot 3 — application mobile par profil, mode hors ligne (même session)
> À partir de ce lot, l'utilisateur a demandé d'enchaîner les lots sans test en production intermédiaire : recette globale à la fin.
- **Page d'arrivée** `/admin/accueil` (lancement PWA, connexion, `/admin`) : agent → « À moi », responsable → « Mon service », adjoint → « Ma délégation », accueil / conseiller → « Mes demandes », maire / direction / super-admin → tableau de bord ; sans module Tickets → tableau de bord. Raccourci PWA « Mes interventions ».
- **Liste « Interventions »** (maquette 1A) : onglets selon la matrice (`vuesDisponibles`), Ouverts / Clôturés, recherche (titre, adresse, n°), sections par urgence triées par délai cible puis ancienneté, ligne avec barre d'urgence, puces (statut, « Non pris en charge · 42 min », délai, transmis, restreint) et **action rapide** (Prendre, Clôturer, Photo) ; bouton flottant « Nouveau ticket » sur mobile. Anciens liens `?filter=` acceptés.
- `listTickets` renvoie `assignee_ids` / `destinataire_ids` (une seule lecture des liens).
- **Hors ligne** : `lib/tickets/hors-ligne.ts` (IndexedDB `gociviq-hors-ligne`), photos compressées gardées par `TicketPhotoUpload` (`onEnAttente`), envoi par `envoyerFile` (photos une par une, progression enregistrée) à l'ouverture, au retour du réseau, au premier plan et sur Background Sync (Android) ; écran « gardé sur le téléphone » (maquette 2A) ; `BandeauHorsLigne` dans le shell (refus serveur affiché, « Abandonner »). `depot-photo.ts` partagé.
- Correctif : la classe de la galerie (lot 6) entrait en conflit avec l'outil de dépôt → `tk-galerie-vignette`.
- Tests : `interventions.test.ts` → 346 ✓ ; `next build` OK ; liste mobile, fenêtre photo et file IndexedDB vérifiées dans le navigateur (page temporaire).

#### Points d'attention (lot 3)
- **Doublon possible** si la connexion tombe entre la création et la confirmation d'un ticket envoyé depuis la file (pas d'identifiant d'idempotence).
- iOS n'a pas de Background Sync : la file part à l'ouverture de l'application ou au retour du réseau.
- Aucune migration dans ce lot.

### Lot 4 — pilotage direction (même session)
- `/admin/tickets/pilotage` (maquette 4B, menu « Pilotage ») : période (7 j, 30 j, trimestre, année), filtres service / catégorie / urgence ; **À traiter maintenant** (danger immédiat non pris en charge, sans réponse > 7 jours, au-delà du délai cible) ; chiffres clés (ouverts, clôturés et tendance, délai moyen, % pris en charge sous 24 h) ; **tableau par service** dépliable par catégorie (`<details>` + `:has`) ; catégories les plus signalées avec tendance ; carte des tickets ouverts (`TicketsMap` avec `hauteur`).
- Exports : `GET /api/tickets/pilotage/export?type=services|tickets` (CSV « ; » + BOM pour Excel, droit « exporter ») ; version imprimable `?imprimer=1` (impression automatique, sous-lignes dépliées, filtres et carte masqués).
- Confidentialité : `chargerPilotage` exclut les confidentiels ; un restreint que la personne ne peut pas ouvrir mais qui serait dans sa portée est **compté sans détail** (`masque` : ni titre, ni adresse, jamais listé). Accès : portée « son service » ou plus (sinon retour à la liste).
- Logique pure `pilotage.ts` (indicateurs, alertes, tableau, tendance, CSV) ; tests `pilotage.test.ts` → 352 ✓ ; `next build` OK. Non vérifié dans le navigateur (données réelles nécessaires) : recette finale.
- Le seuil « sans réponse » est fixé à 7 jours dans la page (paramètre communal à prévoir si besoin).

### Lot 4 bis — page publique pour les habitants (même session)
- **Migration 060** (appliquée en prod le 2026-11-07 après essai à blanc) : `commune_settings.tickets_public_actif` (défaut : non) et `tickets_public_categories` (racines publiées ; NULL = toutes sauf périscolaire, sécurité, administratif, informatique, « Autre »).
- `/interventions/<slug>` (public, sans connexion ; 404 si désactivée ou module absent) : interventions terminées (30 jours / 12 mois), délai moyen, % pris en charge sous 48 h, en cours, par thème, histogramme mensuel, contact mairie ; CSV `/interventions/<slug>/donnees`. Données mises en cache 1 h (`unstable_cache`, tag `tickets-public-<slug>` invalidé à l'enregistrement du réglage).
- **Aucune donnée individuelle** : seules les colonnes de dates, statut et catégorie sont lues ; tickets « standard » des thèmes publiés uniquement.
- Réglage dans `/admin/tickets/parametres` (activation, thèmes, lien), `PUT /api/tickets/page-publique`.
- Totaux par quartier de la maquette : **non faits** (il faudrait dessiner des zones) ; la page s'en passe.
- Middleware : un utilisateur connecté qui ouvre une page d'authentification arrive sur `/admin/accueil`.
- Tests : `public.test.ts` → 356 ✓ ; `next build` OK.

### Lot 5 — ouverture au périscolaire (même session)
- **Migration 061** (appliquée en prod le 2026-11-07 après essai à blanc) : `sites` (écoles, accueils de loisirs, restaurants scolaires… par commune), `ticket_periscolaire` (site, créneau, enfant facultatif ≤ 80 caractères, famille informée + date ; RLS `user_voit_ticket`, écriture service role), `ticket_categories.notifier_fonctions` (« Incident enfant » → maire, DGS, secrétaire générale, aussi pour les nouvelles communes), service « Périscolaire » créé et proposé par défaut sur la catégorie, `commune_settings.tickets_effacement_enfant_mois`, `date_effacement_enfant()` et `purger_donnees_enfants()` (service role).
- **Création** : étape « Précisions périscolaire » (visible si la catégorie est sous « Périscolaire & scolaire ») : lieu, moment, enfant (prénom + initiale, avertissement « aucune information de santé »), famille informée. **Remontée automatique** : les personnes dont la fonction est cochée sur la catégorie (ou sa parente) sont nommées destinataires (donc voient le ticket restreint) et reçoivent une notification ; présélectionnées dans le formulaire, ajoutées côté serveur dans tous les cas.
- **Fiche** : carte « Périscolaire » (lieu, moment, enfant ou « Effacé le … », famille, date d'effacement prévue).
- **Paramètres** : lieux (ajout, renommage, retrait logique), délai d'effacement (fin d'année scolaire par défaut, ou 3 / 6 / 12 mois), « Prévenir automatiquement » sur chaque catégorie.
- **Effacement** : cron quotidien `/api/cron/purge-periscolaire` (2 h 45) → `purger_donnees_enfants()` + journal ; par défaut le 31 août qui suit la clôture (Europe/Paris). Logique pure miroir `dateEffacementEnfant` (`lib/tickets/periscolaire.ts`).
- Tests : `periscolaire.test.ts` (5) → 361 ✓ ; `next build` OK.

#### Points d'attention (lot 5)
- **Appliquer 060 puis 061 AVANT de déployer le code** (le nouveau code lit `sites`, `ticket_periscolaire`, `notifier_fonctions`). L'ancien code supporte les deux.
- **Évolution de la règle d'effacement** : des deux côtés (`date_effacement_enfant` SQL et `dateEffacementEnfant` TS).
- Seul le champ « enfant » est effacé : un prénom écrit dans le titre, la description ou un commentaire ne l'est pas (consigne affichée à la saisie).
- Durée de conservation à faire valider par le DPO de la commune.

### Recette en production (même session)
- Vérifié sur www.gociviq.fr (compte super-admin) : liste Interventions (vues, sections par urgence, actions rapides, vignettes), pilotage et exports CSV, paramètres (catégories, « Prévenir automatiquement », lieux, délai d'effacement), étape « Précisions périscolaire » et visibilité pré-réglée (restreint, service Périscolaire).
- **Prise en charge** : le statut « Pris en charge » n'est jamais utilisé à Châteauneuf (0 ticket sur 103 ; les agents passent d'« Assigné » à « En cours »). Le taux « pris en charge sous 24 h / 48 h » (pilotage, page publique, export) compte désormais la première date entre `pris_en_charge_at` et `assigne_at` (`priseEnChargeLe`). L'alerte « sans réponse » devient « pas encore démarrés » (statut nouveau ou assigné).
- Tendance des catégories : « ++12 » → « +12 ».
- **Remontée** : le maire de Châteauneuf a un compte super-admin. Il est désormais prévenu (notification) sans être nommé destinataire (il voit déjà tout). Aucun DGS enregistré à Châteauneuf.
- Slug réel de la commune : `chateauneuf-85`.
- **Essais avec écriture** (après déploiement des correctifs) : lieu de test, ticket « Incident enfant » #136 (restreint, service Périscolaire, délai cible 24 h, SG nommée destinataire, fiche périscolaire complète), page publique activée puis désactivée (cache invalidé aussitôt). Données de test supprimées ensuite (le compteur des numéros est passé à 137).
- Double ligne « a consulté » après la création d'un ticket restreint : `router.refresh()` après `router.push` provoquait deux rendus de la fiche → retiré.
- Non testé par Claude : le mode hors ligne (à faire sur téléphone en mode avion), la réception effective des notifications, la version imprimable du pilotage.

### Retours du 2026-11-10
- **« Sans service » dans le pilotage** : les services de Châteauneuf et les services par défaut des catégories ont été créés le 10/11, après les 107 tickets. Le service par défaut ne s'applique qu'à la création. Nouveau : bandeau « N tickets sans service — Rattacher » dans `/admin/tickets/parametres` (`POST /api/tickets/services/rattacher`, `rattachementsParCategorie`) : rattache au service par défaut de la catégorie (ou de sa parente), jamais un ticket qui a déjà un service, jamais à un service supprimé ; journal `tickets.rattachement_services`.
- **Pilotage** : tableau par service extrait dans `TableauServices` ; chaque catégorie se déplie sur la liste de ses tickets (ouverts les plus urgents puis les plus anciens, puis clôturés de la période ; `ticketsDeLigne`), chaque ligne ouvre la fiche. 40 tickets au plus par catégorie. Jamais de ticket masqué.
- **Défilement sous la barre latérale** : les libellés `.tk-sr-only` (position absolue) n'avaient pas d'ancêtre positionné et sortaient de `.civiq-content` (zone qui défile) → la page entière devenait plus haute que la fenêtre (1 854 px pour 800). `.civiq-content { position: relative }`.

### Tickets de rappel programmé (2026-11-10)
> « Créer un ticket de rappel qui s'ouvre et envoie une notification à une date (ex. résilier une location de téléphones en août 2028), avec les documents joints. » — Décisions : l'Administration générale voit les rappels par défaut ; la répétition annuelle est une case à cocher.
- **Migration 062** (appliquée en prod le 2026-11-10 après essai à blanc) : `tickets.rappel_le` (date ; NULL = pas un rappel), `rappel_avance_jours` (0, 7, 30, 60, 90), `rappel_repetition` (`aucune|annuelle`), `rappel_envoye_at`, `rappel_origine_id`, `document_paths` (pièces jointes du ticket hors rapport, bucket `tickets-documents`) ; déclencheur `trg_tickets_zz_rappel` : délai cible = fin du jour d'échéance (Paris), pas celui de la catégorie.
- **Création** `/admin/tickets/rappel/nouveau` (bouton « Programmer un rappel ») : objet, échéance, « me prévenir », case « Répéter chaque année », note, personnes à prévenir, pièces jointes. `creerRappel` : catégorie « Administratif / demande interne », service par défaut de cette catégorie sinon « Administration… » ; **restreint** : auteur + membres du service + personnes choisies (+ direction) ; statut `en_attente`, assigné à l'auteur.
- **Déclenchement** : cron quotidien `/api/cron/rappels-tickets` (6 h UTC) → `declencherRappelsDus` : statut `assigne`, journal, notification et email (charte commune, liste des pièces jointes) à l'auteur, aux assignés et aux destinataires. Un jour manqué est rattrapé le lendemain.
- **Répétition** : `reprogrammerSiAnnuel` à la clôture (rapport ou changement de statut résolu / clos) : rappel de l'année suivante (même jour, 29/02 → 28/02), mêmes personnes et pièces jointes ; une seule fois par rappel.
- **Affichage** : onglet « Rappels · N » dans la liste (programmés, triés par échéance) ; ils ne comptent pas dans « Ouverts » tant qu'ils ne sont pas partis. Carte « Rappel » en tête de la fiche : échéance, anticipation, répétition, « Modifier la date » tant qu'il n'est pas parti (`modifierRappel`), pièces jointes (ajout via `upload-document` avec `cible: "ticket"`, droit « modifier »).
- **Exclus des statistiques** : pilotage, page publique, statistiques et tableau de bord (`rappel_le is null`).
- Logique pure `lib/tickets/rappels.ts` ; serveur `rappels-server.ts`. Tests : `rappels.test.ts` (6) → 370 ✓ ; `next build` OK ; formulaire et carte vérifiés dans le navigateur (page de test temporaire).

#### Points d'attention (rappels)
- **Appliquer 062 AVANT de déployer** : le pilotage, la page publique et les fiches lisent les nouvelles colonnes.
- Pièces jointes : PDF, Word, Excel, OpenDocument, texte (formats du bucket) ; pas d'images.
- Sans membre dans le service et avec un auteur super-admin, le rappel est « standard » (visibilité restreinte impossible sans destinataire).

## Session 34 — Commissions : modifier une séance et un membre, émargement en double, réponse en un clic (2026-11-16)

### Prompt de départ
> « On ne peut pas modifier le lieu d'une séance oublié, ni l'email d'un conseiller oublié. Une adjointe a supprimé puis recréé ses membres : 12 lignes d'émargement au lieu de 7 (séance du 30/11/2026, « ne fait plus partie de la commission »). Dans l'email de convocation, « Je serai présent » doit enregistrer la réponse directement, sans second clic. »

### Constat (base de production, séance du 30/11/2026 19 h 30, commission « Affaires sanitaires, sociales et à la jeunesse »)
- 5 membres externes sans email supprimés le 16/11 puis recréés (3 avec compte, 2 externes avec email). `ensure_session_attendance` leur avait créé une ligne d'émargement vide ; la ligne bloquait la suppression réelle (FK) → suppression logique → affichés « ancien membre ». Lieu enregistré : « Salle du ».
- La route `PATCH …/sessions/:sid` acceptait déjà date, lieu et ordre du jour : aucun écran ne l'appelait.

### Livrés (aucune migration)
- **Modifier la séance** : `SessionInfosEditor` sous le titre de la séance (date, lieu, ordre du jour), tant que le compte rendu n'est pas validé. Si la convocation est partie : case « Prévenir les membres déjà convoqués » → **convocation modifiée** (`isUpdate` : objet « Modification — Convocation : … », titre « Convocation modifiée », push « Séance modifiée ») ; les réponses déjà données sont conservées (même jeton).
- **Modifier un membre** : crayon sur chaque membre ; nom, email, téléphone pour un membre sans compte (`PATCH …/members/:mid`, fiche `contacts` mise à jour), rôle pour tous. Un membre avec compte : email = celui du compte (refus explicite). Repère « Pas d'email : ne recevra pas les convocations · Ajouter l'email ». La confirmation de suppression oriente vers le crayon.
- **Émargement** : un ancien membre n'apparaît que si sa présence a été renseignée (statut ou signature) — `ligneRenseignee` ; un élu supprimé puis rajouté garde sa fiche active. À la suppression d'un membre, ses lignes vides des séances ouvertes sont retirées (`retirerLignesVides`), ce qui permet la suppression réelle. La séance du 30/11 affiche 7 membres sans retouche des données.
- **Réponse en un clic** : depuis l'email, la page `/convocation/<jeton>?reponse=…` enregistre la réponse **dans le navigateur** au chargement, puis affiche « Merci, nous vous confirmons votre présence. » ou « Nous avons bien pris en compte votre absence. » en tête, avec message facultatif et changement d'avis ; `?reponse=` retiré de l'adresse. Le serveur n'enregistre toujours rien à l'ouverture du lien (les antivirus de messagerie pré-ouvrent les liens sans exécuter la page). `POST /api/convocations/:token` ne modifie le message que si `comment` est envoyé. Lien « Itinéraire » à côté du lieu.
- Tests : `emargement.test.ts` (+3), `commissions-agenda.test.ts` (+1) → 374 ✓ ; `tsc` 0 ; `next build` OK ; parcours de réponse vérifié dans le navigateur (page de test temporaire, requêtes simulées, non commitée).

### Points d'attention
- Un antivirus qui exécute le JavaScript des pages (rare : bac à sable de certaines passerelles) pourrait enregistrer une réponse ; l'élu peut la corriger depuis la même page.
- Le lieu « Salle du » de la séance du 30/11 reste à corriger par la mairie (nouvel écran), avec envoi de la convocation modifiée.
- Non traité : un annuaire du conseil municipal défini en amont des commissions (proposé à part).

## Session 35 — Tickets : services de Châteauneuf, matrice des agents, « Voir comme » (2026-12-01)

### Prompt de départ
> « Le service technique de Châteauneuf a accès à tous les tickets ; depuis la mise à jour, tous les tickets sont sans service. » → puis « en tant que super-admin et maire, voir ce que peut voir tel compte (ex. Aurélien Fortin) ».

### Données corrigées en production (sans code, validé par l'utilisateur)
- **Cause** : Châteauneuf avait la matrice « compatibilité » posée par la migration 058 (toutes les fonctions voient toute la commune) et 121 tickets sur 128 sans service (services créés le 10/11, après les tickets ; beaucoup de catégories sans service par défaut).
- Rattachement par sujet : 90 → Services Techniques, 31 → Administration générale (rendez-vous, demandes administratives, salles, voisinage, fibre). N° 82 passé en **confidentiel**. Service par défaut posé sur 9 catégories racines (techniques → Services Techniques ; Sécurité, Autre → Administration générale).
- Membres : Aurélien Fortin → Services Techniques, Claire Bougie → Périscolaire.
- Matrice de Châteauneuf : **agent → « Son service »** (créer, commenter ; modifier / assigner / clôturer si assigné) ; **autre → « Rien »**. Adjoints, conseillers, accueil, responsable de service laissés sur « Toute la commune » (choix de l'utilisateur).
- Journal : `tickets.rattachement_services`, `tickets.matrice`.

### « Voir comme » (aperçu en lecture seule)
- Périmètre choisi : **signalements + menu** ; le reste de l'application reste celui du compte réel (le bandeau le dit). Accès : super-admin (tout compte admin/éditeur) et **administrateurs de commune** (comptes de leur commune) ; jamais un super-admin, un lecteur ou soi-même (`lib/voir-comme-regle.ts`, testé).
- Entrées : « Voir les tickets comme… » dans `/admin/tickets/parametres` ; bouton « Voir comme » par compte dans `/super-admin/communes/[id]`. `POST|DELETE /api/voir-comme` (cookie httpOnly `civiq_voir_comme` = id du compte, 2 h, revalidé à chaque requête ; début journalisé `voir_comme.debut`).
- `lib/voir-comme.ts` : `lireApercu`, `getAuthContextVu`, `requireCommuneVu`, `isModuleActiveVu`, `modulesDe`. Toutes les pages `/admin/tickets/**`, `/admin/accueil`, `/api/tickets/pdf(-options)` et `chargerSpectateur` les utilisent. Le layout admin affiche le menu du compte regardé et `BandeauVoirComme` (Quitter l'aperçu).
- **Lecture seule à deux niveaux** : `Spectateur.apercu` → aucune action (`peutAgir`, `peutCreer`, `peutPrendreEnCharge`, `assignationAutorisee`) ; le middleware refuse toute requête non GET (API et actions serveur) tant que le cookie est présent, sauf `/api/voir-comme`. Un aperçu ne crée pas de ligne « a consulté » au nom de la personne regardée.

### ⚠ Middleware jamais exécuté jusqu'ici
`middleware.ts` était à la racine alors que l'application est dans `src/` : Next.js l'ignorait (manifeste vide, aucune compilation). Déplacé en **`src/middleware.ts`** : la gestion des cookies Supabase, `x-pathname`, la redirection des non-connectés de `/admin` et des non-super-admins de `/super-admin`, et le renvoi des connectés depuis les pages d'authentification s'appliquent désormais réellement. Le matcher couvre aussi `/api/:path*` (contrôle de l'aperçu seulement : retour immédiat sans appel Supabase pour les autres API).

### Points d'attention
- Toute nouvelle page ou lecture du module Tickets passe par `requireCommuneVu` / `chargerSpectateur` (sinon l'aperçu montre les données du compte réel).
- Le middleware est désormais actif : toute modification doit être vérifiée (boucle `/admin/onboarding`, cookies de session).
- Tests : `tests/unit/voir-comme.test.ts` (6) → 380 ✓ ; `tsc` 0 ; `next build` OK ; blocage des écritures vérifié en local (403 avec cookie, 401 sans).

### Itération (même session) — vue des agents, carte
- **Arrivée des agents sur « Mon service »** (avant : « À moi », 2 tickets seulement pour un agent) ; « Mon service » inclut aussi les tickets qui lui sont assignés hors de son service. Agent sans service : repli sur « À moi ».
- **Carte** : pas de fuite — un agent n'y voit que les tickets visibles (Services Techniques : 96 = 17 ouverts + 79 clôturés, sur 128 à la mairie). Filtre « Tous » renommé « Ouverts et clôturés » ; compteur « N géolocalisés sur M que vous pouvez voir ».

## Session 36 — Module « Tâches » : la to-do list partagée de la mairie (2026-12-01)

### Prompt de départ
> « La secrétaire générale voudrait mettre sa to-do list en ligne : très simple, ajout facile (objet, commentaires, deadline), case à cocher qui raye, partagée avec le maire, et transformable en ticket d'intervention attribué à une personne ou un service. »

### Décision
**Module à part (`taches`), pas un onglet Tickets** : un ticket est une intervention (matrice de droits, service, délai cible, pilotage, page publique) ; des tâches de bureau fausseraient ces chiffres et alourdiraient la saisie. Passerelle tâche → ticket, sur le modèle signalement → projet. Choix validés : une seule liste partagée par commune ; notification à la personne « pour » ; la tâche convertie reste ouverte et se coche à la clôture du ticket ; pas de rappel du matin.

### Livrés
- **Migration 063** (**appliquée en prod le 2026-12-01**, avec le script d'activation, avant le merge — sans effet sur l'ancien code ; essai à blanc préalable : ticket résolu → tâche cochée, rouvert → décochée ; éditeur sans module / avec override : 0 ligne ; écriture client et anon refusées) : module `taches` au catalogue (sans activation), `user_a_module(text)` (SECURITY DEFINER, overrides compris), tables `taches` (objet ≤ 300, échéance, `pour_id`, `fait_at/fait_par/fait_auto`, `ticket_id`, suppression logique) et `tache_commentaires` ; FK vers `profiles` en SET NULL et **nommées** ; RLS en lecture seule (commune + module) pour le temps réel, écritures en service role ; publication `supabase_realtime` ; déclencheur `trg_tickets_taches` : ticket résolu/clos → tâche cochée (`fait_auto`), rouvert → décochée. Retour arrière : `supabase/rollback/063_taches_down.sql`.
- `supabase/data/taches_activation_chateauneuf.sql` : active le module à Châteauneuf et le désactive (override) pour tous les comptes sauf `maire`, `dgs` et `secretaire` (choix du 2026-12-01 : Aurelien ARNAUD, CHAZETTE, compte « Mairie de Châteauneuf »).
- `lib/taches/taches.ts` (pur, testé) : validation, raccourcis de date, sections (En retard, Aujourd'hui, 7 prochains jours, Plus tard, Sans date), filtre « Pour moi », libellés, description du ticket. `lib/taches/server.ts` : `accesTaches`, `personnesAvecModule`, `chargerTaches` (faites : 90 derniers jours).
- API : `GET|POST /api/taches`, `PATCH|DELETE /api/taches/:id`, `POST /api/taches/:id/commentaires`, `DELETE …/commentaires/:cid` (auteur seul), `GET|POST /api/taches/:id/ticket` (`createTicket` : matrice, service par défaut, notifications ; catégorie proposée « Administratif » ; module Tickets requis).
- Écran `/admin/taches` (menu : « Tâches » sous le tableau de bord) : saisie en une ligne + Entrée, puces de date, « Pour… » ; case ronde qui raye (fondu) puis descend dans « Terminées » ; détail dépliable (objet, échéance, pour, commentaires, Faire un ticket, supprimer) ; mise à jour en direct (postgres_changes → rechargement) et au retour sur l'onglet.
- Tests : `tests/unit/taches.test.ts` (10) → 390 ✓ ; `tsc` 0 ; `next build` OK ; écran vérifié dans le navigateur (bureau + mobile 375 px, page de test temporaire, API simulée, non commitée).

### Points d'attention
- ⚠ Constat : la publication `supabase_realtime` de la production ne contenait **aucune table** avant 063 — le rafraîchissement en direct des tickets (`useTicketsRealtime`) ne fonctionne donc pas.
- Activer le module pour une commune le donne à **tous** ses comptes équipe : restreindre par `profile_module_overrides` (comme le script).
- Une tâche est visible de toutes les personnes qui ont le module dans la commune : pas de tâche privée.
- Toute évolution de la règle « ticket fini » se fait dans `taches_suivre_ticket()` (SQL) et dans l'affichage (`resolu`, `clos`).

### Itération (même session) — une liste par compte, partageable
> « Les tâches sont propres à chaque compte : un agent qui a le module a sa propre liste et ne voit pas celle de la SGM, et inversement. Il peut choisir de la partager à qui il le souhaite. » — Choix : partage de **toute la liste** ; les personnes avec qui elle est partagée peuvent **ajouter, cocher, commenter, faire un ticket** ; seul le propriétaire supprime une tâche et gère le partage.
- **Migration 064** (**appliquée en prod le 2026-12-01**, avant le merge ; essai à blanc préalable : propriétaire voit sa tâche ; maire super-admin et DGS non partagés → 0 ; maire après partage → 1 ; une seule liste par compte) : `tache_listes` (une par compte, créée à la première ouverture), `tache_liste_partages`, `taches.liste_id` obligatoire, `user_voit_liste(uuid)` ; RLS réécrites. **Le super-admin n'a pas d'exception** : une liste reste privée.
- Serveur : `accesListe` / `accesTache` (miroir de `user_voit_liste`), `maListe`, `chargerTaches(acces, listeId)`. `PUT /api/taches/partage` (sa liste seulement ; candidats = comptes de la commune qui ont le module ; nouvelles personnes prévenues ; journal `taches.partage`). « Pour » limité aux membres de la liste. Suppression : propriétaire seul (403 sinon).
- Écran : choix de la liste (« Ma liste », « Liste de Claire B. ») dans `?liste=`, bandeau « Liste privée : vous seul la voyez » / « Partagée avec … » / « … partagée avec vous », bouton « Partager » (`PartageListe`). Filtre « Pour moi » et champ « Pour » seulement si la liste est partagée. Partage retiré pendant la consultation → retour sur sa liste.
- Tests : 393 ✓ ; `next build` OK ; écran et partage vérifiés dans le navigateur (page temporaire, API simulée).

#### Point d'attention
- Toute évolution de la règle d'accès se fait des deux côtés : `user_voit_liste()` (SQL) et `accesListe()` (TS).

## Session 37 — Tâches : thématiques, mention « urgent », listes côte à côte (2026-12-04)

### Prompt de départ
> « Laetitia Chazette a créé sa première liste et l'a partagée à monsieur le maire. Classer par thématique RH, finance, etc. ; une option urgent qui fait passer la tâche en rouge ; voir plusieurs listes sur une même page en version desktop, comme un Kanban. »

### Livrés
- **Migration 065** (**appliquée en prod le 2026-12-04**, avant le merge, après essai à blanc `DRYRUN_OK themes=7 urgentes=1` ; le nouveau code lit `tache_thematiques`, `taches.thematique_id`, `taches.urgent` ; l'ancien code la supporte) : table `tache_thematiques` (par commune, nom unique sans casse, couleur parmi une palette de 7, ordre, suppression logique, FK nommées SET NULL), `tache_thematiques_seed()` (7 thématiques par défaut à la première ouverture : RH, Finances, Conseil municipal, Urbanisme & travaux, Écoles & jeunesse, Associations & vie locale, Administration générale ; service role seul), `taches.thematique_id` (SET NULL), `taches.urgent` ; RLS lecture commune + module, temps réel. Retour arrière : `supabase/rollback/065_taches_thematiques_urgent_down.sql`.
- **Thématiques** : communes à toutes les listes de la commune ; « + Nouvelle thématique… » sur place (saisie rapide et détail), toute personne qui a le module (`POST /api/taches/thematiques`, renvoie l'existante si même nom). Étiquette colorée sur chaque tâche, filtre par thématique (puces), **classement « Par échéance » / « Par thématique »** (sections par thématique, « Sans thématique » à la fin), mémorisé sur l'appareil (`localStorage`).
- **Urgent** : bouton « Urgent » à la saisie, interrupteur dans le détail ; tâche en rouge (filet + fond + badge), en tête de sa section ; compteur « N urgentes » en tête de colonne ; notification « Tâche urgente pour vous ».
- **Listes côte à côte** : `TableauTaches` charge toutes les listes accessibles (`chargerTableau`) ; ≥ 1024 px une colonne par liste (fond gris, défilement horizontal au-delà de l'écran) ; mobile : onglets, une liste à la fois (`?liste=`). Chaque colonne (`ListeTaches`) garde son temps réel ; les filtres et le classement sont communs.
- Logique pure : `organiser(taches, jour, { filtre, moi, thematique, classement, thematiques })`, `filtrer`, `couleurSuivante`, `validerNomThematique`, `memeNom`. Tests : `taches.test.ts` (17) → 397 ✓ ; `next build` OK ; écran vérifié dans le navigateur (bureau 1440 px + mobile 375 px, page de test temporaire, API simulée, non commitée).

### Points d'attention
- Pas d'écran pour renommer ou retirer une thématique (colonne `deleted_at` prête) : à ajouter si des doublons apparaissent.
- Les couleurs des thématiques sont des clés (`marine`, `bleu`, `sarcelle`, `vert`, `ambre`, `prune`, `gris`) traduites en tokens dans `taches.css` (`.td-theme-*`) ; le rouge est réservé à « urgent ».

### Itération (2026-12-06) — sections et listes repliables
> « Classer par thématique que l'on peut dérouler en cliquant ou laisser ouvert. Laisser le choix de dérouler les listes de droite vers la gauche : ma liste est vide, elle n'a pas besoin de prendre tout l'écran. »
- **Par thématique** devient le classement par défaut.
- Chaque section (thématique ou échéance) se replie d'un clic sur son titre ; repliée, elle garde son compte et signale ses urgentes.
- Grand écran : chaque colonne se replie en **barre verticale** (nom, nombre à faire, urgentes) via le bouton « « » de son en-tête ; un clic sur la barre la rouvre. Une liste **sans tâche à faire démarre repliée** tant que la personne n'a pas choisi. Mobile : inchangé (onglets).
- Choix mémorisés sur l'appareil (`civiq:taches:affichage` : `sections` « classement:code », `listes` id → replié). Aucune migration.

### Itération (2026-12-06) — urgentes en tête, thématique par défaut pour tous
- Classement par thématique : les tâches **urgentes** forment une section « Urgent » tout en haut (avec l'étiquette de leur thématique), puis les thématiques.
- Préférences d'affichage passées sous la clé `civiq:taches:affichage:v2` : l'ancienne clé enregistrait « par échéance » même sans choix explicite ; seuls les filtres en sont repris, si bien que tout le monde arrive « par thématique ». Le choix « Par échéance » reste disponible et mémorisé.
- Production : thématique « Élections & état civil » (ambre) créée à Châteauneuf ; cartes d'électeurs et registres 2027 de Laetitia y sont rangés.

### Itération (2026-12-07) — tâches ajoutées par le maire
> « Les tâches que j'ajoute dans la liste de Laetitia doivent être différenciées par une couleur avec une référence "maire". »
- `auteurExterne()` (`lib/taches/taches.ts`) : une tâche créée par quelqu'un d'autre que le propriétaire de la liste reçoit un repère. Auteur de fonction `maire` (`profiles.job_title`) : pastille pleine « Maire » (icône mairie) + filet et fond légers en `--type-event` ; autre personne : « De Claire B. ». L'urgence garde la priorité visuelle (filet rouge).
- Aucune migration ; vérifié dans le navigateur (page de test temporaire, données fictives).

## Session 38 — Plantage « Rendered more hooks » après « Connexion » (2026-12-07)

### Cause (Sentry JAVASCRIPT-NEXTJS-S, replay)
Depuis l'accueil public, un compte **déjà connecté** clique « Connexion » (`<Link>`, navigation client). Deux redirections s'enchaînent dans la même navigation : middleware (`/auth/login` → `/admin/accueil`) puis `redirect()` de la page d'arrivée (→ `/admin/dashboard`). Next.js 15.5 affiche le tableau de bord mais garde l'adresse `/admin/accueil` ; le clic suivant dans le menu plante le routeur (« Rendered more hooks than during the previous render »). Chemin ouvert depuis l'activation réelle du middleware (Session 35).

### Correctif
- Accueil public : liens vers `/auth/login` et `/auth/register` en `<a>` (chargement complet : le navigateur suit les redirections HTTP).
- Page de connexion : après mot de passe ou code, `window.location.assign(...)` au lieu de `router.push` (la destination `/admin/accueil` est une page de redirection).

### Point d'attention
- **Ne jamais pointer un `<Link>` / `router.push` vers une page qui redirige** (`/admin`, `/admin/accueil`, pages d'authentification pour un connecté) : utiliser `<a>` ou `window.location`, ou viser directement la destination finale.

## Session 39 — Réforme du FCTVA (loi de finances 2027) (2026-12-27)

### Prompt de départ
> « Met à jour le module incluant le FCTVA, vérifie bien dans tout le code et met à jour avec cette évolution réglementaire. » (article Maire-info du 18/12/2026 joint)

### Règle retenue (article)
- Taux de droit commun : **16,404 % → 11,404 %** (TTC des dépenses d'investissement).
- Taux bonifié **16,404 %** maintenu pour les dépenses prioritaires : voirie, rénovation de bâtiments scolaires, modernisation des Sdis, dépenses « vertes ».
- Rétroactif : dépenses engagées en 2025 et 2026 ; FCTVA versé dès 2027.
- ⚠ L'article dit aussi que le FCTVA est « amputé de 25 % », chiffre qui ne correspond pas à 16,404 → 11,404 (−30 %). Le module suit le taux explicite ; **à confirmer au texte officiel** avant mise en production.

### Livrés
- **Migration 069** (non appliquée en production) : `commune_settings.taux_fctva` défaut 11,404 (les lignes encore à 16,404 sont alignées) ; `commune_settings.taux_fctva_prioritaire` (16,404) ; `project_budget_lines.fctva_prioritaire` (boolean, faux par défaut) ; `project_financement()` calcule le FCTVA **ligne par ligne** (courant + bonifié). Retour arrière : `supabase/rollback/069_fctva_reforme_2027_down.sql`.
- Miroir TS `financement.ts` (`calculerPlan`) : même arrondi par ligne ; constantes `TAUX_FCTVA_COURANT`, `TAUX_FCTVA_PRIORITAIRE`, `FCTVA_PRIORITAIRE_EXEMPLES`.
- Budget : case « Dépense prioritaire (FCTVA bonifié) » pour les dépenses d'investissement (ajout et ligne existante) ; API et analyse de saisie (`parseBudgetLine`).
- Plan de financement : détail du FCTVA au taux bonifié, aide repliée mise à jour.
- Paramètres de la commune : taux de droit commun et taux bonifié, textes d'aide corrigés.
- Appelants serveur (fiche, PDF, Word, portefeuille, PPI, pilotage) : nouveau taux transmis et colonne lue.
- Tests : `tests/unit/projects/fctva-reforme.test.ts` (8) → 438 ✓ ; `tsc` 0.

### Points d'attention
- **Toute évolution du calcul FCTVA se fait des deux côtés** : `project_financement()` (SQL) et `calculerPlan()` (TS).
- Un événement n'a jamais de FCTVA (inchangé).
- Rétroactivité : pas de logique par date d'engagement ; toutes les dépenses du module (2026 et après) sont traitées au taux réduit sauf case cochée.
- Non vérifié en base : la migration 069 n'a pas été rejouée (pas de Postgres local) ; à essayer à blanc avant application.
