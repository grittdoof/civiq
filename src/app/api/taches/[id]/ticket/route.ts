import { NextRequest, NextResponse } from "next/server";
import { isModuleActive } from "@/lib/module-guard";
import { accesTache, accesTaches, erreur, introuvable } from "@/lib/taches/server";
import { descriptionTicket, nomCourt, type CommentaireTache } from "@/lib/taches/taches";
import { createTicket } from "@/lib/tickets/mutations";
import { listerCategories } from "@/lib/tickets/categories-server";
import { cheminCategorie, estUrgence } from "@/lib/tickets/categories";
import { listerEquipe, listerServices } from "@/lib/tickets/services-server";
import { reglagesParDefautRappel } from "@/lib/tickets/rappels-server";

// ═══════════════════════════════════════════════════════════════
// Passerelle tâche → ticket d'intervention
// GET  /api/taches/:id/ticket — choix possibles (services, personnes,
//      catégories, catégorie proposée « Administratif »)
// POST /api/taches/:id/ticket — { service_id?, assignee_id?, urgence?, categorie_id? }
// Le ticket est créé par createTicket (droits de la matrice, service
// par défaut, notifications) ; la tâche garde le lien et se cochera
// toute seule quand le ticket sera résolu ou clos (migration 063).
// ═══════════════════════════════════════════════════════════════

export const dynamic = "force-dynamic";

async function garde(id: string) {
  const acces = await accesTaches();
  if (!acces.ok) return acces;
  if (!(await isModuleActive("tickets"))) {
    return { ok: false as const, response: NextResponse.json({ error: "Le module Tickets n'est pas actif pour votre compte" }, { status: 403 }) };
  }
  const trouve = await accesTache(acces, id);
  if (!trouve) return { ok: false as const, response: introuvable() };
  return { ...acces, tache: trouve.tache };
}

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await garde(id);
  if (!g.ok) return g.response;
  const { service, communeId } = g;
  const [services, equipe, categories, defaut] = await Promise.all([
    listerServices(service, communeId),
    listerEquipe(service, communeId),
    listerCategories(service, communeId, { actifsSeulement: true }),
    reglagesParDefautRappel(service, communeId),
  ]);
  return NextResponse.json({
    services: services.map((s) => ({ id: s.id, nom: s.nom })),
    personnes: equipe.map((p) => ({ id: p.id, nom: p.full_name ?? "Sans nom" })),
    categories: categories
      .map((c) => ({ id: c.id, libelle: cheminCategorie(c.id, categories).libelle }))
      .sort((a, b) => a.libelle.localeCompare(b.libelle, "fr")),
    categorie_defaut: defaut.categorieId,
  });
}

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await garde(id);
  if (!g.ok) return g.response;
  const { service, communeId, tache } = g;
  if (tache.ticket_id) {
    return NextResponse.json({ error: "Cette tâche est déjà confiée par un ticket" }, { status: 409 });
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const serviceId = typeof body.service_id === "string" && body.service_id ? body.service_id : null;
  const assigneeId = typeof body.assignee_id === "string" && body.assignee_id ? body.assignee_id : null;
  if (!serviceId && !assigneeId) return erreur(new Error("Choisissez un service ou une personne"));
  const urgence = body.urgence ?? "normale";
  if (!estUrgence(urgence)) return erreur(new Error("Urgence inconnue"));
  const categorieId = typeof body.categorie_id === "string" && body.categorie_id
    ? body.categorie_id
    : (await reglagesParDefautRappel(service, communeId)).categorieId;

  const { data: commentaires } = await service.from("tache_commentaires")
    .select("id, tache_id, auteur_id, contenu, created_at").eq("tache_id", id).is("deleted_at", null);
  const auteurs = [...new Set((commentaires ?? []).map((c) => c.auteur_id as string | null).filter((x): x is string => !!x))];
  const { data: profils } = auteurs.length > 0
    ? await service.from("profiles").select("id, full_name").in("id", auteurs)
    : { data: [] as Array<{ id: string; full_name: string | null }> };
  const noms = new Map((profils ?? []).map((p) => [p.id as string, nomCourt(p.full_name as string | null)]));

  let cree: { id: string; numero: number };
  try {
    cree = await createTicket({
      canal: "agent_interne",
      titre: tache.objet,
      description: descriptionTicket((commentaires ?? []) as CommentaireTache[], (pid) => (pid && noms.get(pid)) || "?"),
      categorie_id: categorieId,
      urgence,
      echeance: tache.echeance,
      // Sans service choisi : celui de la catégorie s'applique.
      ...(serviceId ? { service_id: serviceId } : {}),
      ...(assigneeId ? { assignee_ids: [assigneeId] } : {}),
    });
  } catch (e) {
    return erreur(e);
  }

  // Lien posé seulement si la tâche n'en avait pas (deux clics simultanés).
  const { data: lie } = await service.from("taches").update({ ticket_id: cree.id })
    .eq("id", id).is("ticket_id", null).select("id").maybeSingle();
  if (!lie) console.warn("[taches] ticket créé mais tâche déjà liée:", id, cree.id);
  return NextResponse.json({ ticket: cree });
}
