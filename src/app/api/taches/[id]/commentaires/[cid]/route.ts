import { NextRequest, NextResponse } from "next/server";
import { accesTache, accesTaches, introuvable } from "@/lib/taches/server";

// DELETE /api/taches/:id/commentaires/:cid — son propre commentaire (suppression logique)

export const dynamic = "force-dynamic";

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string; cid: string }> }) {
  const { id, cid } = await params;
  const acces = await accesTaches();
  if (!acces.ok) return acces.response;
  if (!(await accesTache(acces, id))) return introuvable();
  const { service, userId } = acces;
  const { data: c } = await service.from("tache_commentaires").select("id, auteur_id")
    .eq("id", cid).eq("tache_id", id).is("deleted_at", null).maybeSingle();
  if (!c) return introuvable("Commentaire introuvable");
  if (c.auteur_id !== userId) return NextResponse.json({ error: "Seul son auteur peut retirer ce commentaire" }, { status: 403 });
  await service.from("tache_commentaires").update({ deleted_at: new Date().toISOString() }).eq("id", cid);
  await service.from("taches").update({ updated_at: new Date().toISOString() }).eq("id", id);
  return NextResponse.json({ ok: true });
}
