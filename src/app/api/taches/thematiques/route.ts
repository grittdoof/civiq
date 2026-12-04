import { NextRequest, NextResponse } from "next/server";
import { accesTaches, erreur, thematiqueDuMemeNom, thematiquesDe } from "@/lib/taches/server";
import { couleurSuivante, validerNomThematique } from "@/lib/taches/taches";

// ═══════════════════════════════════════════════════════════════
// GET  /api/taches/thematiques — thématiques de la commune
// POST /api/taches/thematiques — { nom } : ajoute une thématique (ou
//      renvoie celle qui porte déjà ce nom). Toute personne qui a le
//      module ; la liste est commune à toutes les listes de la commune.
// ═══════════════════════════════════════════════════════════════

export const dynamic = "force-dynamic";

export async function GET() {
  const acces = await accesTaches();
  if (!acces.ok) return acces.response;
  return NextResponse.json({ thematiques: await thematiquesDe(acces.service, acces.communeId) },
    { headers: { "Cache-Control": "no-store" } });
}

export async function POST(req: NextRequest) {
  const acces = await accesTaches();
  if (!acces.ok) return acces.response;
  const { service, communeId, userId } = acces;
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  let nom: string;
  try {
    nom = validerNomThematique(body.nom);
  } catch (e) {
    return erreur(e);
  }

  const existantes = await thematiquesDe(service, communeId);
  const deja = thematiqueDuMemeNom(existantes, nom);
  if (deja) return NextResponse.json({ thematique: deja });

  const ordre = existantes.reduce((m, t) => Math.max(m, t.ordre), 0) + 10;
  const { data, error } = await service.from("tache_thematiques")
    .insert({ commune_id: communeId, nom, couleur: couleurSuivante(existantes), ordre, created_by: userId })
    .select("id, nom, couleur, ordre").single();
  if (error || !data) {
    // Créée au même instant par quelqu'un d'autre : on renvoie la sienne.
    const autre = thematiqueDuMemeNom(await thematiquesDe(service, communeId), nom);
    if (autre) return NextResponse.json({ thematique: autre });
    console.error("[taches] thématique:", error);
    return NextResponse.json({ error: "Thématique non enregistrée" }, { status: 500 });
  }
  return NextResponse.json({ thematique: data });
}
