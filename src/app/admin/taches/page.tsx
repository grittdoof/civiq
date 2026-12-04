import type { Metadata } from "next";
import { requireCommune } from "@/lib/auth-helpers";
import { isModuleActive } from "@/lib/module-guard";
import { createServiceClient } from "@/lib/supabase-server";
import { chargerTableau } from "@/lib/taches/server";
import ForbiddenScreen from "@/components/ForbiddenScreen";
import TableauTaches from "./TableauTaches";
import "./taches.css";

// ═══════════════════════════════════════════════════════════════
// /admin/taches[?liste=ID] — sa liste de tâches et celles partagées
// avec soi : côte à côte sur grand écran, une à la fois sur mobile
// (?liste= choisit celle affichée).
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
  const colonnes = await chargerTableau(acces);
  return <TableauTaches colonnes={colonnes} listeActive={liste ?? null} />;
}
