// ═══════════════════════════════════════════════════════════════
// Module « Tâches » — logique pure (sans accès serveur), testée.
// Dates « AAAA-MM-JJ » interprétées à l'heure de Paris.
// ═══════════════════════════════════════════════════════════════

export interface Tache {
  id: string;
  liste_id: string;
  objet: string;
  echeance: string | null;
  pour_id: string | null;
  fait_at: string | null;
  fait_par: string | null;
  fait_auto: boolean;
  ticket_id: string | null;
  created_by: string | null;
  created_at: string;
}

export interface CommentaireTache {
  id: string;
  tache_id: string;
  auteur_id: string | null;
  contenu: string;
  created_at: string;
}

export interface PersonneTache {
  id: string;
  nom: string;
  fonction: string | null;
}

export interface TicketLie {
  id: string;
  numero: number;
  statut: string;
}

/** Une liste accessible : la sienne, ou une liste partagée avec soi. */
export interface ListeTaches {
  id: string;
  proprietaire_id: string | null;
  /** « Ma liste » ou « Liste de Claire B. » */
  nom: string;
  a_moi: boolean;
}

/** Données de l'écran, renvoyées par GET /api/taches?liste=… */
export interface DonneesTaches {
  liste: ListeTaches;
  listes: ListeTaches[];
  taches: Tache[];
  commentaires: CommentaireTache[];
  /** Comptes de la commune (pour afficher les noms). */
  personnes: PersonneTache[];
  /** Propriétaire + personnes avec qui la liste est partagée (choix « Pour »). */
  membres: string[];
  /** Personnes avec qui la liste est partagée. */
  partages: string[];
  /** Personnes avec qui le propriétaire peut partager (vide si ce n'est pas sa liste). */
  candidatsPartage: PersonneTache[];
  tickets: TicketLie[];
  moi: string;
  /** Le module Tickets est disponible pour moi : bouton « Faire un ticket ». */
  ticketsActif: boolean;
}

export const OBJET_MAX = 300;
export const COMMENTAIRE_MAX = 4000;

export function aujourdhuiParis(maintenant = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(maintenant);
}

/** Ajoute des jours à une date « AAAA-MM-JJ » (calcul en UTC, sans fuseau). */
export function decalerJour(jour: string, jours: number): string {
  const d = new Date(`${jour}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + jours);
  return d.toISOString().slice(0, 10);
}

function ecartJours(de: string, a: string): number {
  return Math.round((Date.parse(`${a}T12:00:00Z`) - Date.parse(`${de}T12:00:00Z`)) / 86_400_000);
}

// ─── Validation ───

export function validerObjet(v: unknown): string {
  const objet = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  if (!objet) throw new Error("Écrivez l'objet de la tâche");
  if (objet.length > OBJET_MAX) throw new Error(`L'objet dépasse ${OBJET_MAX} caractères`);
  return objet;
}

/** null / "" = pas d'échéance ; sinon une vraie date AAAA-MM-JJ. */
export function validerEcheance(v: unknown): string | null {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) throw new Error("Date d'échéance invalide");
  const d = new Date(`${v}T12:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) throw new Error("Date d'échéance invalide");
  return v;
}

export function validerCommentaire(v: unknown): string {
  const texte = typeof v === "string" ? v.trim() : "";
  if (!texte) throw new Error("Le commentaire est vide");
  if (texte.length > COMMENTAIRE_MAX) throw new Error(`Le commentaire dépasse ${COMMENTAIRE_MAX} caractères`);
  return texte;
}

// ─── Raccourcis de date ───

export type Raccourci = "aujourdhui" | "demain" | "semaine";

export const RACCOURCIS: Array<{ code: Raccourci; libelle: string }> = [
  { code: "aujourdhui", libelle: "Aujourd'hui" },
  { code: "demain", libelle: "Demain" },
  { code: "semaine", libelle: "Dans 1 semaine" },
];

export function dateRaccourci(code: Raccourci, aujourdhui: string): string {
  if (code === "demain") return decalerJour(aujourdhui, 1);
  if (code === "semaine") return decalerJour(aujourdhui, 7);
  return aujourdhui;
}

// ─── Sections de la liste ───

export type SectionCode = "retard" | "aujourdhui" | "semaine" | "plus_tard" | "sans_date";

export const SECTIONS: Array<{ code: SectionCode; libelle: string }> = [
  { code: "retard", libelle: "En retard" },
  { code: "aujourdhui", libelle: "Aujourd'hui" },
  { code: "semaine", libelle: "7 prochains jours" },
  { code: "plus_tard", libelle: "Plus tard" },
  { code: "sans_date", libelle: "Sans date" },
];

export function sectionDe(echeance: string | null, aujourdhui: string): SectionCode {
  if (!echeance) return "sans_date";
  const ecart = ecartJours(aujourdhui, echeance);
  if (ecart < 0) return "retard";
  if (ecart === 0) return "aujourdhui";
  if (ecart <= 7) return "semaine";
  return "plus_tard";
}

export type Filtre = "toutes" | "pour_moi";

/**
 * Tâches à faire regroupées par section (sections vides omises),
 * triées par échéance puis ancienneté ; tâches faites à part, les plus
 * récemment cochées d'abord.
 */
export function organiser(
  taches: Tache[], aujourdhui: string, filtre: Filtre = "toutes", moi?: string,
): { sections: Array<{ code: SectionCode; libelle: string; taches: Tache[] }>; faites: Tache[] } {
  const visibles = filtre === "pour_moi" && moi ? taches.filter((t) => t.pour_id === moi) : taches;
  const aFaire = visibles.filter((t) => !t.fait_at).sort((a, b) =>
    (a.echeance ?? "9999").localeCompare(b.echeance ?? "9999") || a.created_at.localeCompare(b.created_at));
  const sections = SECTIONS
    .map((s) => ({ ...s, taches: aFaire.filter((t) => sectionDe(t.echeance, aujourdhui) === s.code) }))
    .filter((s) => s.taches.length > 0);
  const faites = visibles.filter((t) => t.fait_at).sort((a, b) => (b.fait_at ?? "").localeCompare(a.fait_at ?? ""));
  return { sections, faites };
}

// ─── Libellés ───

const JOUR_MOIS = new Intl.DateTimeFormat("fr-FR", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const JOUR_MOIS_AN = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** « Aujourd'hui », « Demain », « Hier », « En retard de 3 jours », « ven. 11 déc. ». */
export function libelleEcheance(echeance: string, aujourdhui: string): string {
  const ecart = ecartJours(aujourdhui, echeance);
  if (ecart === 0) return "Aujourd'hui";
  if (ecart === 1) return "Demain";
  if (ecart === -1) return "Hier";
  if (ecart < -1) return `En retard de ${-ecart} jours`;
  const d = new Date(`${echeance}T12:00:00Z`);
  return ecart <= 180 ? JOUR_MOIS.format(d) : JOUR_MOIS_AN.format(d);
}

/** Prénom + initiale du nom (« Claire B. »), pour les petites étiquettes. */
export function nomCourt(nom: string | null | undefined): string {
  const morceaux = (nom ?? "").trim().split(/\s+/).filter(Boolean);
  if (morceaux.length === 0) return "?";
  if (morceaux.length === 1) return morceaux[0];
  return `${morceaux[0]} ${morceaux[morceaux.length - 1][0].toUpperCase()}.`;
}

// ─── Passerelle vers les tickets ───

const DATE_HEURE = new Intl.DateTimeFormat("fr-FR", {
  day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris",
});

/** Description du ticket : origine + commentaires de la tâche, dans l'ordre. */
export function descriptionTicket(
  commentaires: CommentaireTache[], nomDe: (id: string | null) => string,
): string {
  const lignes = ["Créé depuis la liste de tâches de la mairie."];
  const tries = [...commentaires].sort((a, b) => a.created_at.localeCompare(b.created_at));
  if (tries.length > 0) {
    lignes.push("", "Commentaires :");
    for (const c of tries) {
      lignes.push(`— ${nomDe(c.auteur_id)}, ${DATE_HEURE.format(new Date(c.created_at))} : ${c.contenu}`);
    }
  }
  return lignes.join("\n");
}

// ─── Listes ───

/** « Ma liste » / « Liste de Claire B. ». */
export function nomListe(proprietaireId: string | null, moi: string, nomProprietaire: string | null): string {
  if (proprietaireId && proprietaireId === moi) return "Ma liste";
  return nomProprietaire ? `Liste de ${nomCourt(nomProprietaire)}` : "Liste d'un compte supprimé";
}

/** Ma liste d'abord, puis les listes partagées par ordre alphabétique. */
export function trierListes(listes: ListeTaches[]): ListeTaches[] {
  return [...listes].sort((a, b) => Number(b.a_moi) - Number(a.a_moi) || a.nom.localeCompare(b.nom, "fr"));
}

/** Partage demandé : identifiants uniques, parmi les candidats, sans le propriétaire. */
export function validerPartage(v: unknown, candidats: string[], proprietaire: string): string[] {
  if (!Array.isArray(v) || v.some((x) => typeof x !== "string")) throw new Error("Liste de personnes invalide");
  const ids = [...new Set(v as string[])].filter((id) => id !== proprietaire);
  const permis = new Set(candidats);
  if (ids.some((id) => !permis.has(id))) throw new Error("Personne inconnue");
  return ids;
}
