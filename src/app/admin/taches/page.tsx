import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { requireCommune } from "@/lib/auth-helpers";
import { isModuleActive } from "@/lib/module-guard";
import { createServiceClient } from "@/lib/supabase-server";
import { chargerTaches } from "@/lib/taches/server";
import ForbiddenScreen from "@/components/ForbiddenScreen";
import ListeTaches from "./ListeTaches";
import "./taches.css";

// ═══════════════════════════════════════════════════════════════
// /admin/taches[?liste=ID] — sa liste de tâches, ou une liste
// partagée avec soi.
// ═══════════════════════════════════════════════════════════════

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tâches" };

export default async function TachesPage({ searchParams }: { searchParams: Promise<{ liste?: string }> }) {
  const ctx = await requireCommune();
  if (!(await isModuleActive("taches"))) {
    return <ForbiddenScreen title="Module non activé" action="utiliser la liste de tâches" />;
  }
  if (!ctx.communeId) {
    return <ForbiddenScreen title="Aucune commune" action="utiliser la liste de tâches sans être rattaché à une commune" />;
  }
  const { liste } = await searchParams;
  const acces = { communeId: ctx.communeId, userId: ctx.userId, service: await createServiceClient() };
  const donnees = await chargerTaches(acces, liste ?? null);
  // Liste inconnue ou partage retiré : retour sur sa propre liste.
  if (!donnees) redirect("/admin/taches");
  return <ListeTaches key={donnees.liste.id} initial={donnees} />;
}
