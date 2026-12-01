// Règle d'accès du mode « Voir comme » (pure, testée).

export interface CibleApercu {
  id: string;
  role: string | null;
  commune_id: string | null;
  full_name: string | null;
  job_title: string | null;
}

/** Règle d'accès (pure). */
export function peutVoirComme(
  reel: { userId: string; role: string | null; communeId: string | null },
  cible: Pick<CibleApercu, "id" | "role" | "commune_id">,
): boolean {
  if (cible.id === reel.userId) return false;
  if (cible.role !== "admin" && cible.role !== "editor") return false;
  if (reel.role === "super_admin") return true;
  return reel.role === "admin" && !!reel.communeId && cible.commune_id === reel.communeId;
}

