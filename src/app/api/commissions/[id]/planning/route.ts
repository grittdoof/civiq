import { NextRequest, NextResponse } from "next/server";
import { requireModule } from "@/lib/module-guard";
import { createServiceClient } from "@/lib/supabase-server";
import { writeAudit } from "@/lib/audit";
import { listConvocationRecipients } from "@/lib/projects/convocation-send";
import { sendPlanningConvocations, loadPlanningContext } from "@/lib/projects/planning-send";

// ═══════════════════════════════════════════════════════════════
// Convocation « dates prévisionnelles » d'une commission (Lot 2)
//
// GET  → séances à venir + membres (email résolu) + dernier envoi.
// POST → envoie à chaque membre un email listant toutes les dates,
//        avec un .ics regroupant l'année. body :
//        { member_ids?: string[], include_suppleants?: boolean }
//
// Un email par membre (pièce jointe → pas d'API batch), espacés.
// ═══════════════════════════════════════════════════════════════

export const runtime = "nodejs";
export const maxDuration = 60;

interface RouteParams { params: Promise<{ id: string }>; }

async function guardCommission(id: string) {
  const guard = await requireModule("projects");
  if (!guard.ok) return { error: guard.response } as const;
  if (!guard.communeId) return { error: NextResponse.json({ error: "Aucune commune" }, { status: 403 }) } as const;
  if (!["admin", "editor", "super_admin"].includes(guard.role)) {
    return { error: NextResponse.json({ error: "Permissions insuffisantes" }, { status: 403 }) } as const;
  }
  const service = await createServiceClient();
  const { data: commission } = await service
    .from("commissions")
    .select("id, commune_id, dates_previsionnelles_sent_at, convoquer_suppleants")
    .is("deleted_at", null)
    .eq("id", id)
    .maybeSingle();
  if (!commission || commission.commune_id !== guard.communeId) {
    return { error: NextResponse.json({ error: "Commission introuvable" }, { status: 404 }) } as const;
  }
  return { guard, service, commission } as const;
}

export async function GET(_req: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  const g = await guardCommission(id);
  if ("error" in g) return g.error;

  const [{ sessions }, recipients] = await Promise.all([
    loadPlanningContext(g.service, id).then((c) => c ?? { sessions: [] }),
    listConvocationRecipients(g.service, id),
  ]);

  return NextResponse.json({
    sessions,
    recipients: recipients.map((r) => ({
      member_id: r.member_id,
      name: r.name,
      email: r.email,
      isExternal: r.isExternal,
      suppleant: r.suppleant,
    })),
    sent_at: g.commission.dates_previsionnelles_sent_at ?? null,
    convoquer_suppleants: !!g.commission.convoquer_suppleants,
  });
}

interface PostBody {
  member_ids?: string[] | null;
  include_suppleants?: boolean;
}

export async function POST(req: NextRequest, { params }: RouteParams) {
  const { id } = await params;
  const g = await guardCommission(id);
  if ("error" in g) return g.error;

  let body: PostBody = {};
  try { body = await req.json(); } catch { return NextResponse.json({ error: "JSON invalide" }, { status: 400 }); }

  try {
    const result = await sendPlanningConvocations({
      service: g.service,
      commissionId: id,
      memberIds: body.member_ids ?? null,
      includeSuppleants: body.include_suppleants,
    });
    if (!result) return NextResponse.json({ error: "Commission introuvable" }, { status: 404 });

    await writeAudit({
      action: "commission.planning.sent",
      targetType: "commission",
      targetId: id,
      communeId: g.guard.communeId,
      metadata: { sessions: result.sessionsCount, sent: result.sent.length, failed: result.failed.length },
    });

    return NextResponse.json({ result });
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Erreur d'envoi" }, { status: 500 });
  }
}
