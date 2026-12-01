import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getAuthContext, type AuthContext } from "@/lib/auth-helpers";
import { createServiceClient } from "@/lib/supabase-server";
import { peutVoirComme, type CibleApercu } from "@/lib/voir-comme-regle";

// ═══════════════════════════════════════════════════════════════
// « Voir comme » — aperçu en lecture seule des signalements et du menu
// tels qu'un autre compte les voit.
//
// • Super-admin : n'importe quel compte admin ou éditeur.
// • Administrateur de commune : les comptes admin ou éditeur de sa commune.
// Le cookie ne contient que l'identifiant du compte regardé ; il est
// revalidé à chaque requête (un cookie forgé ou périmé est ignoré).
// Pendant l'aperçu, toute écriture est refusée (middleware + droits).
// Hors signalements et menu, l'application reste celle du compte réel.
// ═══════════════════════════════════════════════════════════════

export const COOKIE_VOIR_COMME = "civiq_voir_comme";
export const DUREE_VOIR_COMME_S = 2 * 60 * 60;

export interface Apercu {
  reel: AuthContext;
  cible: AuthContext;
  nom: string | null;
  fonction: string | null;
}

/** Charge le compte à regarder s'il est autorisé pour ce compte réel. */
export async function chargerCible(reel: AuthContext, profileId: string): Promise<CibleApercu | null> {
  if (!/^[0-9a-f-]{36}$/i.test(profileId)) return null;
  const service = await createServiceClient();
  const { data } = await service
    .from("profiles").select("id, role, commune_id, full_name, job_title").eq("id", profileId).maybeSingle();
  if (!data || !peutVoirComme(reel, data)) return null;
  return data as CibleApercu;
}

/** Aperçu en cours (une lecture par requête), ou null. */
export const lireApercu = cache(async (): Promise<Apercu | null> => {
  const jar = await cookies();
  const id = jar.get(COOKIE_VOIR_COMME)?.value;
  if (!id) return null;
  const reel = await getAuthContext();
  if (!reel) return null;
  const cible = await chargerCible(reel, id);
  if (!cible) return null;
  return {
    reel,
    cible: {
      userId: cible.id,
      email: null,
      role: cible.role as AuthContext["role"],
      communeId: cible.commune_id,
    },
    nom: cible.full_name,
    fonction: cible.job_title,
  };
});

/** Contexte vu : celui du compte regardé pendant un aperçu, sinon le compte réel. */
export async function getAuthContextVu(): Promise<AuthContext | null> {
  const a = await lireApercu();
  return a ? a.cible : getAuthContext();
}

/** `requireCommune` qui tient compte de l'aperçu. */
export async function requireCommuneVu(): Promise<AuthContext> {
  const ctx = await getAuthContextVu();
  if (!ctx) redirect("/auth/login");
  if (ctx.role === "super_admin") return ctx;
  if (!ctx.communeId) redirect("/admin/onboarding");
  return ctx;
}

/** Modules effectifs d'un compte (commune moins ses exclusions). */
export async function modulesDe(ctx: Pick<AuthContext, "userId" | "role" | "communeId">): Promise<string[]> {
  const service = await createServiceClient();
  if (ctx.role === "super_admin") {
    const { data } = await service.from("modules").select("id").eq("is_available", true);
    return (data ?? []).map((m) => m.id as string);
  }
  if (ctx.role === "viewer" || !ctx.communeId) return [];
  const [{ data: cm }, { data: overrides }] = await Promise.all([
    service.from("commune_modules").select("module_id").eq("commune_id", ctx.communeId),
    service.from("profile_module_overrides").select("module_id, enabled").eq("profile_id", ctx.userId),
  ]);
  const off = new Set((overrides ?? []).filter((o) => o.enabled === false).map((o) => o.module_id));
  return (cm ?? []).map((c) => c.module_id as string).filter((id) => !off.has(id));
}

/** `isModuleActive` qui tient compte de l'aperçu. */
export async function isModuleActiveVu(moduleKey: string): Promise<boolean> {
  const ctx = await getAuthContextVu();
  if (!ctx) return false;
  return (await modulesDe(ctx)).includes(moduleKey);
}
