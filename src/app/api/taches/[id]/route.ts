import { NextRequest, NextResponse } from "next/server";
import { accesTaches, chargerTache, erreur, verifierPour, COLONNES_TACHE } from "@/lib/taches/server";
import { validerEcheance, validerObjet } from "@/lib/taches/taches";
import { sendTicketNotification } from "@/lib/tickets/push";

// ═══════════════════════════════════════════════════════════════
// PATCH  /api/taches/:id — { objet?, echeance?, pour_id?, fait? }
// DELETE /api/taches/:id — suppression logique
// ═══════════════════════════════════════════════════════════════

export const dynamic = "force-dynamic";

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const acces = await accesTaches();
  if (!acces.ok) return acces.response;
  const { service, communeId, userId } = acces;
  const tache = await chargerTache(service, communeId, id);
  if (!tache) return NextResponse.json({ error: "Tâche introuvable" }, { status: 404 });

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const maj: Record<string, unknown> = {};
  try {
    if ("objet" in body) maj.objet = validerObjet(body.objet);
    if ("echeance" in body) maj.echeance = validerEcheance(body.echeance);
    if ("pour_id" in body) maj.pour_id = await verifierPour(service, communeId, body.pour_id);
    if ("fait" in body) {
      if (typeof body.fait !== "boolean") throw new Error("Valeur invalide");
      maj.fait_at = body.fait ? (tache.fait_at ?? new Date().toISOString()) : null;
      maj.fait_par = body.fait ? userId : null;
      maj.fait_auto = false;
    }
  } catch (e) {
    return erreur(e);
  }
  if (Object.keys(maj).length === 0) return NextResponse.json({ tache });

  const { data, error } = await service.from("taches").update(maj).eq("id", id).select(COLONNES_TACHE).single();
  if (error || !data) {
    console.error("[taches] PATCH:", error);
    return NextResponse.json({ error: "Modification non enregistrée" }, { status: 500 });
  }

  const nouveauPour = maj.pour_id as string | null | undefined;
  if (nouveauPour && nouveauPour !== tache.pour_id && nouveauPour !== userId) {
    await sendTicketNotification({
      profileIds: [nouveauPour], title: "Une tâche vous est confiée", body: data.objet as string,
      url: "/admin/taches", tag: `tache-${id}`, category: "assignment",
    }).catch((e) => console.error("[taches] push:", e));
  }
  return NextResponse.json({ tache: data });
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const acces = await accesTaches();
  if (!acces.ok) return acces.response;
  const { service, communeId, userId } = acces;
  const tache = await chargerTache(service, communeId, id);
  if (!tache) return NextResponse.json({ error: "Tâche introuvable" }, { status: 404 });
  const { error } = await service.from("taches")
    .update({ deleted_at: new Date().toISOString(), deleted_by: userId }).eq("id", id);
  if (error) {
    console.error("[taches] DELETE:", error);
    return NextResponse.json({ error: "Suppression impossible" }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
