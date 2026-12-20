// ═══════════════════════════════════════════════════════════════
// Rappels automatiques avant une séance de commission (Lot 3)
//
// Deux rappels, déclenchés par un cron quotidien :
//   • PRÉPARATION (J-10 par défaut) → à l'élu responsable de la
//     commission : « votre séance approche, préparez l'ordre du jour
//     et lancez la convocation ».
//   • MEMBRES (J-2 par défaut) → rappel de convocation aux membres,
//     mais SEULEMENT si la convocation a déjà été envoyée (on ne
//     convoque jamais automatiquement à la place du responsable).
//
// Chaque rappel ne part qu'une fois (colonnes *_rappel_sent_at). Les
// délais sont réglables par commune (commune_settings), avec un défaut.
//
// Module pur : aucune dépendance serveur, testable isolément.
// ═══════════════════════════════════════════════════════════════

export const PREPA_JOURS_DEFAUT = 10;
export const MEMBRES_JOURS_DEFAUT = 2;
/** Horizon du balayage quotidien (jours). Borne la requête du cron. */
export const HORIZON_JOURS = 62;

const JOUR_MS = 24 * 60 * 60 * 1000;

export interface SessionRappel {
  id: string;
  date_seance: string;
  commune_id: string;
  responsable_user_id: string | null;
  convocation_sent_at: string | null;
  prepa_rappel_sent_at: string | null;
  membres_rappel_sent_at: string | null;
}

export interface DelaisCommune {
  prepaJours: number;
  membresJours: number;
}

/** Applique les défauts à des délais partiels (NULL en base = défaut). */
export function delaisAvecDefaut(s?: Partial<DelaisCommune> | null): DelaisCommune {
  const prepa = s?.prepaJours;
  const membres = s?.membresJours;
  return {
    prepaJours: typeof prepa === "number" && prepa > 0 ? prepa : PREPA_JOURS_DEFAUT,
    membresJours: typeof membres === "number" && membres > 0 ? membres : MEMBRES_JOURS_DEFAUT,
  };
}

/** La séance est-elle à venir et au plus à `jours` jours de `now` ? */
function dansLaFenetre(dateIso: string, now: Date, jours: number): boolean {
  const date = new Date(dateIso).getTime();
  if (Number.isNaN(date)) return false;
  const maintenant = now.getTime();
  return date >= maintenant && date <= maintenant + jours * JOUR_MS;
}

/** Faut-il envoyer le rappel de préparation au responsable ? */
export function rappelPrepaDu(s: SessionRappel, now: Date, d: DelaisCommune): boolean {
  if (s.prepa_rappel_sent_at) return false;
  if (!s.responsable_user_id) return false;
  return dansLaFenetre(s.date_seance, now, d.prepaJours);
}

/** Faut-il envoyer le rappel aux membres (convocation déjà partie) ? */
export function rappelMembresDu(s: SessionRappel, now: Date, d: DelaisCommune): boolean {
  if (s.membres_rappel_sent_at) return false;
  if (!s.convocation_sent_at) return false;
  return dansLaFenetre(s.date_seance, now, d.membresJours);
}

export interface PlanRappels {
  prepa: SessionRappel[];
  membres: SessionRappel[];
}

/**
 * Trie les séances à rappeler, par type de rappel, en appliquant les
 * délais de chaque commune (défaut si absente de la map).
 */
export function planifierRappels(
  sessions: SessionRappel[],
  now: Date,
  delaisParCommune: Map<string, DelaisCommune>,
): PlanRappels {
  const plan: PlanRappels = { prepa: [], membres: [] };
  for (const s of sessions) {
    const d = delaisParCommune.get(s.commune_id) ?? delaisAvecDefaut();
    if (rappelPrepaDu(s, now, d)) plan.prepa.push(s);
    if (rappelMembresDu(s, now, d)) plan.membres.push(s);
  }
  return plan;
}
