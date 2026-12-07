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
  thematique_id: string | null;
  /** Mise en avant en rouge, en tête de sa section. */
  urgent: boolean;
  created_by: string | null;
  created_at: string;
}

/** Thématique de la commune (RH, Finances…), commune à toutes les listes. */
export interface Thematique {
  id: string;
  nom: string;
  couleur: CouleurThematique;
  ordre: number;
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
  thematiques: Thematique[];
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
export type Classement = "echeance" | "thematique";

export interface OptionsOrganiser {
  filtre?: Filtre;
  moi?: string;
  /** Ne garder qu'une thématique (id), ou les tâches sans thématique ("aucune"). */
  thematique?: string | null;
  /** Sections par échéance (défaut) ou par thématique. */
  classement?: Classement;
  thematiques?: Thematique[];
}

export interface Section { code: string; libelle: string; taches: Tache[]; couleur?: CouleurThematique }

/** Urgentes d'abord, puis par échéance, puis par ancienneté. */
function comparer(a: Tache, b: Tache): number {
  return Number(b.urgent) - Number(a.urgent)
    || (a.echeance ?? "9999").localeCompare(b.echeance ?? "9999")
    || a.created_at.localeCompare(b.created_at);
}

/** Tâches visibles selon les filtres (« pour moi », thématique). */
export function filtrer(taches: Tache[], o: OptionsOrganiser = {}): Tache[] {
  return taches.filter((t) =>
    (o.filtre !== "pour_moi" || !o.moi || t.pour_id === o.moi)
    && (!o.thematique || (o.thematique === "aucune" ? !t.thematique_id : t.thematique_id === o.thematique)));
}

/**
 * Tâches à faire regroupées en sections (vides omises) — par échéance
 * ou par thématique —, urgentes en tête de chaque section ; tâches
 * faites à part, les plus récemment cochées d'abord.
 */
export function organiser(
  taches: Tache[], aujourdhui: string, o: OptionsOrganiser = {},
): { sections: Section[]; faites: Tache[] } {
  const visibles = filtrer(taches, o);
  const aFaire = visibles.filter((t) => !t.fait_at).sort(comparer);
  let sections: Section[];
  if (o.classement === "thematique") {
    const themes = [...(o.thematiques ?? [])].sort((a, b) => a.ordre - b.ordre || a.nom.localeCompare(b.nom, "fr"));
    const connus = new Set(themes.map((t) => t.id));
    // Les urgentes passent tout en haut, dans une section à part.
    const autres = aFaire.filter((t) => !t.urgent);
    sections = [
      { code: "urgent", libelle: "Urgent", taches: aFaire.filter((t) => t.urgent) },
      ...themes.map((th) => ({
        code: th.id, libelle: th.nom, couleur: th.couleur, taches: autres.filter((t) => t.thematique_id === th.id),
      })),
      { code: "sans_thematique", libelle: "Sans thématique",
        taches: autres.filter((t) => !t.thematique_id || !connus.has(t.thematique_id)) },
    ];
  } else {
    sections = SECTIONS.map((s) => ({ ...s, taches: aFaire.filter((t) => sectionDe(t.echeance, aujourdhui) === s.code) }));
  }
  const faites = visibles.filter((t) => t.fait_at).sort((a, b) => (b.fait_at ?? "").localeCompare(a.fait_at ?? ""));
  return { sections: sections.filter((s) => s.taches.length > 0), faites };
}

// ─── Thématiques ───

export const COULEURS_THEMATIQUE = ["marine", "bleu", "sarcelle", "vert", "ambre", "prune", "gris"] as const;
export type CouleurThematique = (typeof COULEURS_THEMATIQUE)[number];
export const THEMATIQUE_MAX = 40;

export function validerNomThematique(v: unknown): string {
  const nom = typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "";
  if (!nom) throw new Error("Donnez un nom à la thématique");
  if (nom.length > THEMATIQUE_MAX) throw new Error(`Le nom dépasse ${THEMATIQUE_MAX} caractères`);
  return nom;
}

/** Couleur d'une nouvelle thématique : la moins utilisée (hors gris), dans l'ordre de la palette. */
export function couleurSuivante(existantes: Thematique[]): CouleurThematique {
  const palette = COULEURS_THEMATIQUE.filter((c) => c !== "gris");
  const usage = new Map(palette.map((c) => [c, existantes.filter((t) => t.couleur === c).length]));
  return palette.reduce((min, c) => (usage.get(c)! < usage.get(min)! ? c : min), palette[0]);
}

/** Même nom à la casse et aux espaces près. */
export function memeNom(a: string, b: string): boolean {
  return a.replace(/\s+/g, " ").trim().toLocaleLowerCase("fr") === b.replace(/\s+/g, " ").trim().toLocaleLowerCase("fr");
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

/**
 * Repère d'auteur : une tâche ajoutée à la liste par quelqu'un d'autre que son
 * propriétaire. Le maire est signalé par sa fonction (« Maire »), les autres par
 * leur nom court. null pour les tâches du propriétaire (ou auteur inconnu).
 */
export function auteurExterne(
  t: Pick<Tache, "created_by">, proprietaireId: string | null, personnes: PersonneTache[],
): { maire: boolean; libelle: string } | null {
  if (!t.created_by || t.created_by === proprietaireId) return null;
  const auteur = personnes.find((p) => p.id === t.created_by);
  if (!auteur) return null;
  return auteur.fonction === "maire"
    ? { maire: true, libelle: "Maire" }
    : { maire: false, libelle: nomCourt(auteur.nom) };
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
