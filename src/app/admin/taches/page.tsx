import type { Metadata } from "next";
import { requireCommune } from "@/lib/auth-helpers";
import { isModuleActive } from "@/lib/module-guard";
import { createServiceClient } from "@/lib/supabase-server";
import { chargerTaches } from "@/lib/taches/server";
import ForbiddenScreen from "@/components/ForbiddenScreen";
import ListeTaches from "./ListeTaches";
import "./taches.css";

// ═══════════════════════════════════════════════════════════════
// /admin/taches — la liste de tâches partagée de la mairie
// ═══════════════════════════════════════════════════════════════

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Tâches" };

export default async function TachesPage() {
  const ctx = await requireCommune();
  if (!(await isModuleActive("taches"))) {
    return <ForbiddenScreen title="Module non activé" action="utiliser la liste de tâches" />;
  }
  if (!ctx.communeId) {
    return <ForbiddenScreen title="Aucune commune" action="utiliser la liste de tâches sans être rattaché à une commune" />;
  }
  const service = await createServiceClient();
  const donnees = await chargerTaches(service, ctx.communeId, ctx.userId);
  return <ListeTaches initial={donnees} communeId={ctx.communeId} />;
}
