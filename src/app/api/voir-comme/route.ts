import { NextResponse } from "next/server";
import { getAuthContext } from "@/lib/auth-helpers";
import { writeAudit } from "@/lib/audit";
import { COOKIE_VOIR_COMME, DUREE_VOIR_COMME_S, chargerCible } from "@/lib/voir-comme";

// ═══════════════════════════════════════════════════════════════
// POST /api/voir-comme { profileId } — commence l'aperçu « Voir comme ».
// DELETE /api/voir-comme — le termine.
// Seule route d'écriture autorisée pendant un aperçu (middleware).
// ═══════════════════════════════════════════════════════════════

export async function POST(request: Request) {
  const reel = await getAuthContext();
  if (!reel) return NextResponse.json({ error: "Non authentifié" }, { status: 401 });
  const body = await request.json().catch(() => ({}));
  const profileId = typeof body?.profileId === "string" ? body.profileId : "";
  const cible = await chargerCible(reel, profileId);
  if (!cible) return NextResponse.json({ error: "Vous ne pouvez pas voir l'application comme ce compte." }, { status: 403 });

  await writeAudit({
    action: "voir_comme.debut", targetType: "profile", targetId: cible.id, communeId: cible.commune_id,
    metadata: { nom: cible.full_name },
  });
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_VOIR_COMME, cible.id, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax", path: "/", maxAge: DUREE_VOIR_COMME_S,
  });
  return res;
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true });
  res.cookies.set(COOKIE_VOIR_COMME, "", { path: "/", maxAge: 0 });
  return res;
}
