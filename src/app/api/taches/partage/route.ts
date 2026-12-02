import { NextRequest, NextResponse } from "next/server";
import { accesTaches, candidatsPartage, erreur, maListe } from "@/lib/taches/server";
import { validerPartage } from "@/lib/taches/taches";
import { sendTicketNotification } from "@/lib/tickets/push";
import { writeAudit } from "@/lib/audit";

// ═══════════════════════════════════════════════════════════════
// PUT /api/taches/partage — { profile_ids: [...] }
// Partage de SA liste (jamais celle d'un autre) : remplace la liste
// des personnes. Les nouvelles personnes sont prévenues.
// ═══════════════════════════════════════════════════════════════

export const dynamic = "force-dynamic";

export async function PUT(req: NextRequest) {
  const acces = await accesTaches();
  if (!acces.ok) return acces.response;
  const { service, communeId, userId } = acces;
  const liste = await maListe(service, communeId, userId);
  const body = (await req.json().catch(() => ({}))) as { profile_ids?: unknown };

  let voulus: string[];
  try {
    const candidats = (await candidatsPartage(service, communeId, userId)).map((p) => p.id);
    voulus = validerPartage(body.profile_ids, candidats, userId);
  } catch (e) {
    return erreur(e);
  }

  const { data: actuels } = await service.from("tache_liste_partages").select("profile_id").eq("liste_id", liste.id);
  const avant = new Set((actuels ?? []).map((p) => p.profile_id as string));
  const ajouts = voulus.filter((id) => !avant.has(id));
  const retraits = [...avant].filter((id) => !voulus.includes(id));

  if (retraits.length > 0) {
    const { error } = await service.from("tache_liste_partages").delete().eq("liste_id", liste.id).in("profile_id", retraits);
    if (error) return NextResponse.json({ error: "Partage non enregistré" }, { status: 500 });
  }
  if (ajouts.length > 0) {
    const { error } = await service.from("tache_liste_partages")
      .insert(ajouts.map((profile_id) => ({ liste_id: liste.id, profile_id, ajoute_par: userId })));
    if (error) return NextResponse.json({ error: "Partage non enregistré" }, { status: 500 });
    const { data: moi } = await service.from("profiles").select("full_name").eq("id", userId).maybeSingle();
    await sendTicketNotification({
      profileIds: ajouts,
      title: "Liste de tâches partagée",
      body: `${(moi?.full_name as string | null) ?? "Un collègue"} partage sa liste de tâches avec vous.`,
      url: `/admin/taches?liste=${liste.id}`,
      tag: `tache-liste-${liste.id}`,
    }).catch((e) => console.error("[taches] push partage:", e));
  }
  if (ajouts.length > 0 || retraits.length > 0) {
    await writeAudit({
      action: "taches.partage", targetType: "tache_liste", targetId: liste.id, communeId,
      metadata: { ajouts: ajouts.length, retraits: retraits.length },
    });
  }
  return NextResponse.json({ partages: voulus });
}
