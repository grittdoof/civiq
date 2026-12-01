import { NextResponse } from "next/server";
import { requireModule, isModuleActive } from "@/lib/module-guard";
import { createServiceClient } from "@/lib/supabase-server";
import type { CommentaireTache, DonneesTaches, PersonneTache, Tache, TicketLie } from "./taches";

// ═══════════════════════════════════════════════════════════════
// Module « Tâches » — accès serveur (service role).
// Une seule liste par commune : toute personne qui a le module la voit
// et la modifie. L'accès au module se règle par utilisateur
// (commune_modules + profile_module_overrides).
// ═══════════════════════════════════════════════════════════════

export type Service = Awaited<ReturnType<typeof createServiceClient>>;

export const COLONNES_TACHE =
  "id, objet, echeance, pour_id, fait_at, fait_par, fait_auto, ticket_id, created_by, created_at";

export async function accesTaches(): Promise<
  { ok: true; communeId: string; userId: string; service: Service } | { ok: false; response: NextResponse }
> {
  const garde = await requireModule("taches");
  if (!garde.ok) return garde;
  if (!garde.communeId) {
    return { ok: false, response: NextResponse.json({ error: "Votre compte n'est rattaché à aucune commune" }, { status: 403 }) };
  }
  return { ok: true, communeId: garde.communeId, userId: garde.userId, service: await createServiceClient() };
}

/** Comptes de la commune qui ont le module (pour « Pour » et les noms). */
export async function personnesAvecModule(service: Service, communeId: string): Promise<PersonneTache[]> {
  const [{ data: profils }, { data: off }] = await Promise.all([
    service.from("profiles").select("id, full_name, job_title, role")
      .eq("commune_id", communeId).in("role", ["admin", "editor", "super_admin"]).order("full_name"),
    service.from("profile_module_overrides").select("profile_id").eq("module_id", "taches").eq("enabled", false),
  ]);
  const exclus = new Set((off ?? []).map((o) => o.profile_id as string));
  return (profils ?? [])
    .filter((p) => p.role === "super_admin" || !exclus.has(p.id as string))
    .map((p) => ({ id: p.id as string, nom: (p.full_name as string | null) ?? "Sans nom", fonction: p.job_title as string | null }));
}

export async function chargerTaches(service: Service, communeId: string, moi: string): Promise<DonneesTaches> {
  // Tâches faites : les 90 derniers jours suffisent à l'écran.
  const depuis = new Date(Date.now() - 90 * 86_400_000).toISOString();
  const [{ data: ouvertes }, { data: faites }, personnes, ticketsActif] = await Promise.all([
    service.from("taches").select(COLONNES_TACHE).eq("commune_id", communeId).is("deleted_at", null).is("fait_at", null),
    service.from("taches").select(COLONNES_TACHE).eq("commune_id", communeId).is("deleted_at", null)
      .gte("fait_at", depuis).order("fait_at", { ascending: false }).limit(200),
    personnesAvecModule(service, communeId),
    isModuleActive("tickets"),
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
    taches,
    commentaires: (commentaires ?? []) as CommentaireTache[],
    personnes,
    tickets: (tickets ?? []) as TicketLie[],
    moi,
    ticketsActif,
  };
}

/** La tâche existe, n'est pas supprimée et appartient à la commune. */
export async function chargerTache(service: Service, communeId: string, id: string): Promise<Tache | null> {
  const { data } = await service.from("taches").select(COLONNES_TACHE)
    .eq("id", id).eq("commune_id", communeId).is("deleted_at", null).maybeSingle();
  return (data as Tache | null) ?? null;
}

/** La personne « pour » a le module dans la commune (ou null). */
export async function verifierPour(service: Service, communeId: string, v: unknown): Promise<string | null> {
  if (v === null || v === undefined || v === "") return null;
  if (typeof v !== "string") throw new Error("Personne inconnue");
  const personnes = await personnesAvecModule(service, communeId);
  if (!personnes.some((p) => p.id === v)) throw new Error("Personne inconnue");
  return v;
}

export function erreur(e: unknown, status = 400) {
  return NextResponse.json({ error: e instanceof Error ? e.message : "Erreur" }, { status });
}
