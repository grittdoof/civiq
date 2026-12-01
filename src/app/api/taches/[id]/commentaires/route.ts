import { NextRequest, NextResponse } from "next/server";
import { accesTaches, chargerTache, erreur } from "@/lib/taches/server";
import { validerCommentaire } from "@/lib/taches/taches";

// POST /api/taches/:id/commentaires — { contenu }

export const dynamic = "force-dynamic";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const acces = await accesTaches();
  if (!acces.ok) return acces.response;
  const { service, communeId, userId } = acces;
  if (!(await chargerTache(service, communeId, id))) {
    return NextResponse.json({ error: "Tâche introuvable" }, { status: 404 });
  }
  const body = (await req.json().catch(() => ({}))) as { contenu?: unknown };
  let contenu: string;
  try {
    contenu = validerCommentaire(body.contenu);
  } catch (e) {
    return erreur(e);
  }
  const { data, error } = await service.from("tache_commentaires")
    .insert({ tache_id: id, auteur_id: userId, contenu })
    .select("id, tache_id, auteur_id, contenu, created_at").single();
  if (error || !data) {
    console.error("[taches] commentaire:", error);
    return NextResponse.json({ error: "Commentaire non enregistré" }, { status: 500 });
  }
  // Touche la tâche : les autres écrans se mettent à jour.
  await service.from("taches").update({ updated_at: new Date().toISOString() }).eq("id", id);
  return NextResponse.json({ commentaire: data });
}
