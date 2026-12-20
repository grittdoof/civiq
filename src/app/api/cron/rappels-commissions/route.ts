import { NextRequest, NextResponse } from "next/server";
import { cronAutorise } from "@/lib/aides/sync";
import { declencherRappelsCommissions } from "@/lib/projects/rappels-commission-server";

// Cron quotidien (vercel.json, 5 h UTC) — envoie les rappels avant
// séance : préparation au responsable (~J-10) et rappel de convocation
// aux membres (~J-2, si la convocation est déjà partie). Chaque rappel
// ne part qu'une fois ; un jour manqué est rattrapé le lendemain.

export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(request: NextRequest) {
  const auth = cronAutorise(request.headers.get("authorization"));
  if (!auth.ok) return NextResponse.json({ error: auth.error }, { status: auth.status });
  return NextResponse.json(await declencherRappelsCommissions());
}
