import { NextResponse } from "next/server";
import { requireModule, isModuleActive } from "@/lib/module-guard";
import { createServiceClient } from "@/lib/supabase-server";
import {
  memeNom, nomListe, trierListes,
  type CommentaireTache, type DonneesTaches, type ListeTaches, type PersonneTache, type Tache, type Thematique, type TicketLie,
} from "./taches";

// ═══════════════════════════════════════════════════════════════
// Module « Tâches » — accès serveur (service role).
// Chaque compte a sa liste, privée ; son propriétaire peut la partager
// en entier. Une personne voit une liste si elle a le module et si
// c'est la sienne ou qu'elle lui est partagée (miroir de la fonction
// SQL user_voit_liste, migration 064). Le super-admin n'a pas
// d'exception : une liste reste privée.
// ═══════════════════════════════════════════════════════════════

export type Service = Awaited<ReturnType<typeof createServiceClient>>;

export const COLONNES_TACHE =
  "id, liste_id, objet, echeance, pour_id, fait_at, fait_par, fait_auto, ticket_id, thematique_id, urgent, created_by, created_at";

export interface Acces { communeId: string; userId: string; service: Service }

export async function accesTaches(): Promise<({ ok: true } & Acces) | { ok: false; response: NextResponse }> {
  const garde = await requireModule("taches");
  if (!garde.ok) return garde;
  if (!garde.communeId) {
    return { ok: false, response: NextResponse.json({ error: "Votre compte n'est rattaché à aucune commune" }, { status: 403 }) };
  }
  return { ok: true, communeId: garde.communeId, userId: garde.userId, service: await createServiceClient() };
}

export function erreur(e: unknown, status = 400) {
  return NextResponse.json({ error: e instanceof Error ? e.message : "Erreur" }, { status });
}

export function introuvable(quoi = "Tâche introuvable") {
  return NextResponse.json({ error: quoi }, { status: 404 });
}

/** Comptes équipe de la commune (noms) ; `avecModule` = ceux qui ont le module. */
async function equipe(service: Service, communeId: string): Promise<Array<PersonneTache & { avecModule: boolean }>> {
  const [{ data: profils }, { data: cm }, { data: off }] = await Promise.all([
    service.from("profiles").select("id, full_name, job_title, role")
      .eq("commune_id", communeId).in("role", ["admin", "editor", "super_admin"]).order("full_name"),
    service.from("commune_modules").select("module_id").eq("commune_id", communeId).eq("module_id", "taches").maybeSingle(),
    service.from("profile_module_overrides").select("profile_id").eq("module_id", "taches").eq("enabled", false),
  ]);
  const exclus = new Set((off ?? []).map((o) => o.profile_id as string));
  return (profils ?? []).map((p) => ({
    id: p.id as string,
    nom: (p.full_name as string | null) ?? "Sans nom",
    fonction: p.job_title as string | null,
    avecModule: p.role === "super_admin" || (!!cm && !exclus.has(p.id as string)),
  }));
}

/** La liste de l'utilisateur (créée à la première ouverture). */
export async function maListe(service: Service, communeId: string, userId: string): Promise<{ id: string }> {
  const lire = () => service.from("tache_listes").select("id, commune_id").eq("proprietaire_id", userId).maybeSingle();
  let { data } = await lire();
  if (!data) {
    // La création renvoie directement la liste (relire juste après peut revenir vide).
    const cree = await service.from("tache_listes")
      .insert({ commune_id: communeId, proprietaire_id: userId })
      .select("id, commune_id").single();
    data = cree.data;
    // Deux ouvertures simultanées : l'index unique garde une seule liste, on relit la gagnante.
    for (let essai = 0; !data && essai < 3; essai++) {
      if (essai > 0) await new Promise((r) => setTimeout(r, 200 * essai));
      ({ data } = await lire());
    }
    if (!data) {
      console.error("[taches] création de la liste impossible", cree.error);
      throw new Error("Liste introuvable");
    }
  }
  if (data.commune_id !== communeId) {
    // Compte rattaché à une autre commune depuis : la liste le suit, ses partages tombent.
    await service.from("tache_listes").update({ commune_id: communeId }).eq("id", data.id);
    await service.from("tache_liste_partages").delete().eq("liste_id", data.id);
  }
  return { id: data.id as string };
}

interface ListeBrute { id: string; proprietaire_id: string | null }

/** Listes accessibles : la mienne, puis celles partagées avec moi (même commune). */
async function listesAccessibles(service: Service, communeId: string, userId: string): Promise<ListeBrute[]> {
  const mienne = await maListe(service, communeId, userId);
  const { data: partagees } = await service.from("tache_liste_partages")
    .select("liste:tache_listes!inner ( id, proprietaire_id, commune_id )").eq("profile_id", userId);
  const autres = (partagees ?? [])
    .map((p) => p.liste as unknown as ListeBrute & { commune_id: string })
    .filter((l) => l && l.commune_id === communeId);
  return [{ id: mienne.id, proprietaire_id: userId }, ...autres.map(({ id, proprietaire_id }) => ({ id, proprietaire_id }))];
}

/** La liste est accessible à l'utilisateur ; `aMoi` = il en est propriétaire. */
export async function accesListe(
  a: Acces, listeId: string,
): Promise<{ id: string; proprietaire_id: string | null; aMoi: boolean } | null> {
  const { data: l } = await a.service.from("tache_listes").select("id, proprietaire_id, commune_id")
    .eq("id", listeId).maybeSingle();
  if (!l || l.commune_id !== a.communeId) return null;
  if (l.proprietaire_id === a.userId) return { id: l.id as string, proprietaire_id: a.userId, aMoi: true };
  const { data: p } = await a.service.from("tache_liste_partages").select("profile_id")
    .eq("liste_id", listeId).eq("profile_id", a.userId).maybeSingle();
  return p ? { id: l.id as string, proprietaire_id: l.proprietaire_id as string | null, aMoi: false } : null;
}

/** La tâche existe, n'est pas supprimée et sa liste est accessible. */
export async function accesTache(a: Acces, id: string): Promise<
  { tache: Tache; liste: { id: string; proprietaire_id: string | null; aMoi: boolean } } | null
> {
  const { data } = await a.service.from("taches").select(COLONNES_TACHE)
    .eq("id", id).eq("commune_id", a.communeId).is("deleted_at", null).maybeSingle();
  if (!data) return null;
  const liste = await accesListe(a, (data as Tache).liste_id);
  return liste ? { tache: data as Tache, liste } : null;
}

/** Propriétaire + personnes avec qui la liste est partagée. */
export async function membresListe(service: Service, liste: { id: string; proprietaire_id: string | null }): Promise<string[]> {
  const { data } = await service.from("tache_liste_partages").select("profile_id").eq("liste_id", liste.id);
  return [...new Set([...(liste.proprietaire_id ? [liste.proprietaire_id] : []), ...(data ?? []).map((p) => p.profile_id as string)])];
}

/** « Pour » : un membre de la liste (ou null). */
export async function verifierPour(service: Service, liste: { id: string; proprietaire_id: string | null }, v: unknown): Promise<string | null> {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string" || !(await membresListe(service, liste)).includes(v)) {
    throw new Error("Cette personne n'a pas accès à la liste");
  }
  return v;
}

/** Personnes avec qui le propriétaire peut partager : comptes de la commune qui ont le module. */
export async function candidatsPartage(service: Service, communeId: string, proprietaire: string): Promise<PersonneTache[]> {
  return (await equipe(service, communeId))
    .filter((p) => p.avecModule && p.id !== proprietaire)
    .map(({ id, nom, fonction }) => ({ id, nom, fonction }));
}

// ─── Thématiques ───

/** Thématiques de la commune (proposées par défaut à la première ouverture). */
export async function thematiquesDe(service: Service, communeId: string): Promise<Thematique[]> {
  const lire = () => service.from("tache_thematiques").select("id, nom, couleur, ordre")
    .eq("commune_id", communeId).is("deleted_at", null).order("ordre").order("nom");
  let { data } = await lire();
  if (!data || data.length === 0) {
    const { error } = await service.rpc("tache_thematiques_seed", { p_commune: communeId });
    if (error) console.error("[taches] thématiques par défaut:", error);
    ({ data } = await lire());
  }
  return (data ?? []) as Thematique[];
}

/** Thématique : null, ou une thématique active de la commune. */
export async function verifierThematique(service: Service, communeId: string, v: unknown): Promise<string | null> {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string") throw new Error("Thématique invalide");
  const { data } = await service.from("tache_thematiques").select("id")
    .eq("id", v).eq("commune_id", communeId).is("deleted_at", null).maybeSingle();
  if (!data) throw new Error("Thématique inconnue");
  return v;
}

/** Thématique du même nom (casse et espaces ignorés), s'il y en a une. */
export function thematiqueDuMemeNom(thematiques: Thematique[], nom: string): Thematique | undefined {
  return thematiques.find((t) => memeNom(t.nom, nom));
}

// ─── Chargement de l'écran ───

interface Contexte {
  listes: ListeTaches[];
  personnes: PersonneTache[];
  thematiques: Thematique[];
  ticketsActif: boolean;
  candidats: PersonneTache[];
}

async function contexte(a: Acces): Promise<Contexte> {
  const { service, communeId, userId } = a;
  const [brutes, equipeCommune, ticketsActif, thematiques] = await Promise.all([
    listesAccessibles(service, communeId, userId),
    equipe(service, communeId),
    isModuleActive("tickets"),
    thematiquesDe(service, communeId),
  ]);
  const nomDe = (id: string | null) => equipeCommune.find((p) => p.id === id)?.nom ?? null;
  const listes: ListeTaches[] = trierListes(brutes.map((l) => ({
    id: l.id, proprietaire_id: l.proprietaire_id, a_moi: l.proprietaire_id === userId,
    nom: nomListe(l.proprietaire_id, userId, nomDe(l.proprietaire_id)),
  })));
  return {
    listes,
    personnes: equipeCommune.map(({ id, nom, fonction }) => ({ id, nom, fonction })),
    thematiques,
    ticketsActif,
    candidats: equipeCommune.filter((p) => p.avecModule && p.id !== userId).map(({ id, nom, fonction }) => ({ id, nom, fonction })),
  };
}

async function donneesListe(a: Acces, ctx: Contexte, liste: ListeTaches): Promise<DonneesTaches> {
  const { service, userId } = a;
  // Tâches faites : les 90 derniers jours suffisent à l'écran.
  const depuis = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const [{ data: ouvertes }, { data: faites }, membres] = await Promise.all([
    service.from("taches").select(COLONNES_TACHE).eq("liste_id", liste.id).is("deleted_at", null).is("fait_at", null),
    service.from("taches").select(COLONNES_TACHE).eq("liste_id", liste.id).is("deleted_at", null)
      .gte("fait_at", depuis).order("fait_at", { ascending: false }).limit(200),
    membresListe(service, liste),
  ]);
  const taches = [...(ouvertes ?? []), ...(faites ?? [])] as Tache[];
  const ids = taches.map((t) => t.id);
  const ticketIds = [...new Set(taches.map((t) => t.ticket_id).filter((x): x is string => !!x))];
  const [{ data: commentaires }, { data: tickets }] = await Promise.all([
    ids.length > 0
      ? service.from("tache_commentaires").select("id, tache_id, auteur_id, contenu, created_at")
        .in("tache_id", ids).is("deleted_at", null).order("created_at")
      : Promise.resolve({ data: [] }),
    ticketIds.length > 0
      ? service.from("tickets").select("id, numero, statut").in("id", ticketIds)
      : Promise.resolve({ data: [] }),
  ]);
  return {
    liste,
    listes: ctx.listes,
    taches,
    commentaires: (commentaires ?? []) as CommentaireTache[],
    personnes: ctx.personnes,
    membres,
    partages: membres.filter((id) => id !== liste.proprietaire_id),
    candidatsPartage: liste.a_moi ? ctx.candidats : [],
    tickets: (tickets ?? []) as TicketLie[],
    thematiques: ctx.thematiques,
    moi: userId,
    ticketsActif: ctx.ticketsActif,
  };
}

/**
 * Données de l'écran pour une liste (par défaut la sienne). null si la
 * liste demandée n'est pas accessible.
 */
export async function chargerTaches(a: Acces, listeId?: string | null): Promise<DonneesTaches | null> {
  const ctx = await contexte(a);
  const liste = listeId ? ctx.listes.find((l) => l.id === listeId) : ctx.listes[0];
  return liste ? donneesListe(a, ctx, liste) : null;
}

/** Toutes les listes accessibles (la sienne d'abord), pour l'affichage en colonnes. */
export async function chargerTableau(a: Acces): Promise<DonneesTaches[]> {
  const ctx = await contexte(a);
  return Promise.all(ctx.listes.map((l) => donneesListe(a, ctx, l)));
}
