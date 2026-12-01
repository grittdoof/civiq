import { NextRequest, NextResponse } from "next/server";
import { accesTaches, chargerTache } from "@/lib/taches/server";

// DELETE /api/taches/:id/commentaires/:cid — son propre commentaire (suppression logique)

export const dynamic = "force-dynamic";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; cid: string }> }) {
  const { id, cid } = await params;
  const acces = await accesTaches();
  if (!acces.ok) return acces.response;
  const { service, communeId, userId } = acces;
  if (!(await chargerTache(service, communeId, id))) {
    return NextResponse.json({ error: "Tâche introuvable" }, { status: 404 });
  }
  const { data: c } = await service.from("tache_commentaires").select("id, auteur_id")
    .eq("id", cid).eq("tache_id", id).is("deleted_at", null).maybeSingle();
  if (!c) return NextResponse.json({ error: "Commentaire introuvable" }, { status: 404 });
  if (c.auteur_id !== userId) return NextResponse.json({ error: "Seul son auteur peut retirer ce commentaire" }, { status: 403 });
  await service.from("tache_commentaires").update({ deleted_at: new Date().toISOString() }).eq("id", cid);
  await service.from("taches").update({ updated_at: new Date().toISOString() }).eq("id", id);
  return NextResponse.json({ ok: true });
}
