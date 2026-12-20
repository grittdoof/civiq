import { NextRequest, NextResponse } from "next/server";
import { requireModule } from "@/lib/module-guard";
import { createServiceClient } from "@/lib/supabase-server";
import { writeAudit } from "@/lib/audit";
import { estDateSeanceValide } from "@/lib/projects/planning";
import { synchroniserAgendasApres } from "@/lib/calendar/after-change";

// POST /api/commissions/:id/sessions/batch
// Crée plusieurs séances « planifiée » d'un coup (calendrier prévisionnel
// annuel), SANS ordre du jour ni convocation — l'ODJ et la convocation
// restent à faire séance par séance. Les dates déjà présentes pour la
// commission sont ignorées (pas de doublon si on recolle le planning).
//
// Body : { dates: string[] /* "YYYY-MM-DDTHH:MM" */, lieu?: string|null }

export const maxDuration = 60;

interface RouteParams { params: Promise<{ id: string }>; }

interface BatchBody {
  dates?: unknown;
  lieu?: string | null;
}

const MAX_DATES = 60; // marge large : ~1 à 12 séances/an en pratique

export async function POST(req: NextRequest, { params }: RouteParams) {
  const guard = await requireModule("projects");
  if (!guard.ok) return guard.response;
  if (!guard.communeId) return NextResponse.json({ error: "Aucune commune" }, { status: 403 });
  if (!["admin", "editor", "super_admin"].includes(guard.role)) {
    return NextResponse.json({ error: "Permissions insuffisantes" }, { status: 403 });
  }

  const { id } = await params;
  let body: BatchBody = {};
  try { body = await req.json(); } catch { return NextResponse.json({ error: "JSON invalide" }, { status: 400 }); }

  if (!Array.isArray(body.dates)) {
    return NextResponse.json({ error: "Liste de dates attendue" }, { status: 400 });
  }
  // Nettoyage : chaînes datetime-local valides, dédoublonnées, bornées.
  const dates = Array.from(
    new Set(
      body.dates
        .filter((d): d is string => typeof d === "string")
        .map((d) => d.trim())
        .filter(estDateSeanceValide),
    ),
  );
  if (dates.length === 0) {
    return NextResponse.json({ error: "Aucune date valide" }, { status: 400 });
  }
  if (dates.length > MAX_DATES) {
    return NextResponse.json({ error: `${MAX_DATES} dates au maximum par envoi.` }, { status: 400 });
  }

  const lieu = typeof body.lieu === "string" && body.lieu.trim() ? body.lieu.trim() : null;

  const service = await createServiceClient();
  // Vérif appartenance de la commission à la commune.
  const { data: commission } = await service
    .from("commissions")
    .select("id, nom, commune_id")
    .is("deleted_at", null)
    .eq("id", id)
    .maybeSingle();
  if (!commission || commission.commune_id !== guard.communeId) {
    return NextResponse.json({ error: "Commission introuvable" }, { status: 404 });
  }

  // Dates déjà programmées (on ignore les doublons). Les composantes
  // murales sont stockées en UTC : « 2027-02-03T18:30 » → « 2027-02-03T18:30:00+00:00 ».
  const { data: existing } = await service
    .from("commission_sessions")
    .select("date_seance")
    .is("deleted_at", null)
    .eq("commission_id", id);
  const dejaPresentes = new Set(
    ((existing ?? []) as { date_seance: string }[]).map((s) => s.date_seance.slice(0, 16)),
  );

  const aCreer = dates.filter((d) => !dejaPresentes.has(d.slice(0, 16)));
  const skipped = dates.length - aCreer.length;

  if (aCreer.length === 0) {
    return NextResponse.json({ created: 0, skipped, sessions: [] });
  }

  const { data: inserted, error } = await service
    .from("commission_sessions")
    .insert(aCreer.map((d) => ({ commission_id: id, date_seance: d, lieu })))
    .select("id, date_seance, lieu");
  if (error || !inserted) {
    return NextResponse.json({ error: error?.message ?? "Erreur" }, { status: 500 });
  }

  // Tous les membres figurent à l'émargement dès la création (comme une
  // séance unique) — best-effort, n'empêche pas la création.
  await Promise.all(
    inserted.map((s) =>
      service.rpc("ensure_session_attendance", { p_session_id: s.id }).then(
        ({ error: e }) => { if (e) console.error("[séances groupées] ensure_session_attendance:", e.message); },
      ),
    ),
  );

  await writeAudit({
    action: "commission.sessions_batch",
    targetType: "commission",
    targetId: id,
    communeId: guard.communeId,
    metadata: { created: inserted.length, skipped, commission: commission.nom },
  });

  // Les séances apparaissent au calendrier / flux iCal / Google.
  synchroniserAgendasApres(guard.communeId);

  return NextResponse.json({ created: inserted.length, skipped, sessions: inserted });
}
