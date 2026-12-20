// ═══════════════════════════════════════════════════════════════
// Saisie groupée des dates de séance — analyse (pur, testé)
//
// Permet de « coller » un calendrier prévisionnel annuel (une date par
// ligne, format français) et d'en tirer des valeurs `date_seance`
// prêtes à insérer.
//
// CONVENTION DE DATE (cf. convocation.ts) : `date_seance` est l'heure
// MURALE de la commune, saisie comme une valeur `datetime-local`
// « YYYY-MM-DDTHH:MM » (sans fuseau). On produit donc exactement cette
// chaîne — identique à ce que le formulaire d'une séance envoie — et le
// serveur l'insère telle quelle (session Postgres en UTC sur Vercel).
//
// Formats reconnus (ceux des plannings de mairie) :
//   « 3 février à 18h30 », « 1er février à 18h30 », « 04 février 18h00 »,
//   « 17 février à 20h00 », « 9 mars 18:30 », « 6 décembre ».
// Sans heure dans la ligne → l'heure par défaut est appliquée.
// ═══════════════════════════════════════════════════════════════

/** Mois français (sans accent, minuscule) → numéro 1–12, abréviations incluses. */
const MOIS: Record<string, number> = {
  janvier: 1, janv: 1, jan: 1,
  fevrier: 2, fevr: 2, fev: 2,
  mars: 3,
  avril: 4, avr: 4,
  mai: 5,
  juin: 6,
  juillet: 7, juil: 7, juill: 7,
  aout: 8,
  septembre: 9, sept: 9, sep: 9,
  octobre: 10, oct: 10,
  novembre: 11, nov: 11,
  decembre: 12, dec: 12,
};

export interface DatePlanning {
  /** « YYYY-MM-DDTHH:MM » — prêt pour date_seance */
  iso: string;
  /** Libellé lisible « Mercredi 3 février 2027 à 18h30 » */
  label: string;
  /** Ligne d'origine (pour l'affichage) */
  source: string;
}

export interface LignePlanningErreur {
  source: string;
  raison: string;
}

export interface ResultatPlanning {
  dates: DatePlanning[];
  erreurs: LignePlanningErreur[];
}

/** Retire les accents et met en minuscules (pour comparer les mois). */
function sansAccent(s: string): string {
  return s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

function pad(n: number): string {
  return String(n).padStart(2, "0");
}

/** Jours du mois (gère les années bissextiles). */
function joursDansMois(mois: number, annee: number): number {
  return new Date(Date.UTC(annee, mois, 0)).getUTCDate();
}

/**
 * Normalise une heure saisie en « HH:MM ».
 * Accepte « 18h30 », « 18h », « 18:30 », « 18 », « 8h5 ».
 * Renvoie null si invalide.
 */
export function normaliserHeure(valeur: string | null | undefined): string | null {
  if (!valeur) return null;
  const v = valeur.trim().toLowerCase().replace(/\s+/g, "");
  const m = v.match(/^(\d{1,2})(?:[h:](\d{0,2}))?$/);
  if (!m) return null;
  const h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  if (h > 23 || min > 59) return null;
  return `${pad(h)}:${pad(min)}`;
}

/** Libellé lisible à partir d'un ISO « YYYY-MM-DDTHH:MM ». */
export function formatDatePlanning(iso: string): string {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return iso;
  const [, y, mo, d, h, mi] = m;
  // Composantes murales lues en UTC (cf. convention de date).
  const date = new Date(Date.UTC(Number(y), Number(mo) - 1, Number(d), Number(h), Number(mi)));
  const jour = date.toLocaleDateString("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC",
  });
  const label = `${jour} à ${h}h${mi}`;
  return label.charAt(0).toUpperCase() + label.slice(1);
}

/**
 * Analyse une ligne : « 3 février à 18h30 », « 1er février », « 04 février 18h00 ».
 * `annee` fournit l'année (absente des plannings mensuels).
 * `heureDefaut` (HH:MM) s'applique si la ligne n'indique pas d'heure.
 */
export function parseLignePlanning(
  ligne: string,
  annee: number,
  heureDefaut: string,
): DatePlanning | LignePlanningErreur {
  const source = ligne.trim();
  if (!source) return { source, raison: "Ligne vide" };

  // jour (+ « er ») ; mois (lettres) ; heure optionnelle (« à » facultatif).
  const m = source.match(
    /^(\d{1,2})\s*(?:er)?\s+([A-Za-zÀ-ÿ]+)\.?\s*(?:à\s*)?(\d{1,2}\s*[h:]\s*\d{0,2}|\d{1,2}\s*h)?\.?\s*$/,
  );
  if (!m) return { source, raison: "Format non reconnu" };

  const jour = Number(m[1]);
  const moisNum = MOIS[sansAccent(m[2])];
  if (!moisNum) return { source, raison: `Mois inconnu : « ${m[2]} »` };

  const heure = m[3] ? normaliserHeure(m[3]) : heureDefaut;
  if (!heure) return { source, raison: `Heure invalide : « ${m[3]} »` };

  if (jour < 1 || jour > joursDansMois(moisNum, annee)) {
    return { source, raison: `Jour hors du mois : ${jour}` };
  }

  const iso = `${annee}-${pad(moisNum)}-${pad(jour)}T${heure}`;
  return { iso, label: formatDatePlanning(iso), source };
}

/**
 * Analyse un bloc collé (une date par ligne ; « ; » accepté comme
 * séparateur). Dédoublonne par ISO, conserve l'ordre, remonte les
 * lignes non reconnues en erreurs.
 */
export function parsePlanning(
  texte: string,
  annee: number,
  heureDefaut = "18:30",
): ResultatPlanning {
  const heure = normaliserHeure(heureDefaut) ?? "18:30";
  const dates: DatePlanning[] = [];
  const erreurs: LignePlanningErreur[] = [];
  const vus = new Set<string>();

  const lignes = texte
    .split(/[\n;]+/)
    .map((l) => l.trim())
    .filter(Boolean);

  for (const ligne of lignes) {
    const r = parseLignePlanning(ligne, annee, heure);
    if ("iso" in r) {
      if (vus.has(r.iso)) continue;
      vus.add(r.iso);
      dates.push(r);
    } else {
      erreurs.push(r);
    }
  }
  return { dates, erreurs };
}

/** Valide une chaîne « YYYY-MM-DDTHH:MM » (bornes réelles comprises). */
export function estDateSeanceValide(iso: string): boolean {
  const m = iso.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) return false;
  const [, y, mo, d, h, mi] = m.map(Number);
  if (mo < 1 || mo > 12) return false;
  if (d < 1 || d > joursDansMois(mo, y)) return false;
  if (h > 23 || mi > 59) return false;
  return true;
}
