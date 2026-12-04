import { NextRequest, NextResponse } from "next/server";
import { accesListe, accesTaches, chargerTaches, erreur, introuvable, maListe, verifierPour, verifierThematique, COLONNES_TACHE } from "@/lib/taches/server";
import { validerEcheance, validerObjet } from "@/lib/taches/taches";
import { sendTicketNotification } from "@/lib/tickets/push";

// ═══════════════════════════════════════════════════════════════
// GET  /api/taches[?liste=ID] — une liste (par défaut la sienne)
// POST /api/taches — { liste_id?, objet, echeance?, pour_id?, thematique_id?, urgent? }
// ═══════════════════════════════════════════════════════════════

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  const acces = await accesTaches();
  if (!acces.ok) return acces.response;
  const donnees = await chargerTaches(acces, req.nextUrl.searchParams.get("liste"));
  if (!donnees) return introuvable("Liste introuvable");
  return NextResponse.json(donnees, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const acces = await accesTaches();
  if (!acces.ok) return acces.response;
  const { service, communeId, userId } = acces;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;

  const listeId = typeof body.liste_id === "string" && body.liste_id
    ? body.liste_id : (await maListe(service, communeId, userId)).id;
  const liste = await accesListe(acces, listeId);
  if (!liste) return introuvable("Liste introuvable");

  let saisie: { objet: string; echeance: string | null; pour_id: string | null; thematique_id: string | null; urgent: boolean };
  try {
    saisie = {
      objet: validerObjet(body.objet),
      echeance: validerEcheance(body.echeance),
      pour_id: await verifierPour(service, liste, body.pour_id),
      thematique_id: await verifierThematique(service, communeId, body.thematique_id),
      urgent: body.urgent === true,
    };
  } catch (e) {
    return erreur(e);
  }

  const { data, error } = await service.from("taches")
    .insert({ commune_id: communeId, liste_id: liste.id, created_by: userId, ...saisie })
    .select(COLONNES_TACHE).single();
  if (error || !data) {
    console.error("[taches] POST:", error);
    return NextResponse.json({ error: "Tâche non enregistrée" }, { status: 500 });
  }

  if (saisie.pour_id && saisie.pour_id !== userId) {
    await sendTicketNotification({
      profileIds: [saisie.pour_id], title: saisie.urgent ? "Tâche urgente pour vous" : "Nouvelle tâche pour vous", body: saisie.objet,
      url: `/admin/taches?liste=${liste.id}`, tag: `tache-${data.id}`, category: "assignment",
    }).catch((e) => console.error("[taches] push:", e));
  }
  return NextResponse.json({ tache: data });
}
