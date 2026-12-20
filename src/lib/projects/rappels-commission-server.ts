// ═══════════════════════════════════════════════════════════════
// Rappels de commission — exécution (service role, appelé par le cron)
//
// Balaye les séances à venir, envoie le rappel de préparation au
// responsable (~J-10) et le rappel de convocation aux membres (~J-2,
// seulement si la convocation est déjà partie), puis marque chaque
// rappel pour qu'il ne reparte pas.
// ═══════════════════════════════════════════════════════════════

import { createServiceClient } from "@/lib/supabase-server";
import { getBaseUrl } from "@/lib/base-url";
import { sendEmail } from "@/lib/email";
import { buildPrepaEmail } from "@/lib/emails/commission-prepa";
import { formatSessionDate } from "./convocation";
import { sendSessionConvocations } from "./convocation-send";
import { sendProjectNotification } from "./push";
import {
  planifierRappels,
  delaisAvecDefaut,
  HORIZON_JOURS,
  type SessionRappel,
  type DelaisCommune,
} from "./rappels-commission";
import type { EmailCommune } from "@/lib/emails/commune-shell";

const JOUR_MS = 24 * 60 * 60 * 1000;

interface CommissionEmbed {
  id: string;
  nom: string;
  commune_id: string;
  responsable_user_id: string | null;
  deleted_at: string | null;
}

export interface RappelsResult {
  prepa_envoyes: number;
  prepa_echecs: number;
  membres_envoyes: number;
  membres_echecs: number;
}

export async function declencherRappelsCommissions(now: Date = new Date()): Promise<RappelsResult> {
  const service = await createServiceClient();
  const result: RappelsResult = { prepa_envoyes: 0, prepa_echecs: 0, membres_envoyes: 0, membres_echecs: 0 };

  const horizon = new Date(now.getTime() + HORIZON_JOURS * JOUR_MS);
  const { data } = await service
    .from("commission_sessions")
    .select(
      "id, date_seance, lieu, convocation_sent_at, prepa_rappel_sent_at, membres_rappel_sent_at, commission:commissions ( id, nom, commune_id, responsable_user_id, deleted_at )",
    )
    .is("deleted_at", null)
    .gte("date_seance", now.toISOString())
    .lte("date_seance", horizon.toISOString());

  type Row = {
    id: string;
    date_seance: string;
    lieu: string | null;
    convocation_sent_at: string | null;
    prepa_rappel_sent_at: string | null;
    membres_rappel_sent_at: string | null;
    commission: CommissionEmbed | null;
  };
  const rows = ((data ?? []) as unknown as Row[]).filter((r) => r.commission && !r.commission.deleted_at);
  if (rows.length === 0) return result;

  // Délais par commune
  const communeIds = [...new Set(rows.map((r) => r.commission!.commune_id))];
  const { data: settings } = await service
    .from("commune_settings")
    .select("commune_id, commission_rappel_prepa_jours, commission_rappel_membres_jours")
    .in("commune_id", communeIds);
  const delaisParCommune = new Map<string, DelaisCommune>();
  for (const s of (settings ?? []) as {
    commune_id: string;
    commission_rappel_prepa_jours: number | null;
    commission_rappel_membres_jours: number | null;
  }[]) {
    delaisParCommune.set(
      s.commune_id,
      delaisAvecDefaut({ prepaJours: s.commission_rappel_prepa_jours ?? undefined, membresJours: s.commission_rappel_membres_jours ?? undefined }),
    );
  }

  const sessions: SessionRappel[] = rows.map((r) => ({
    id: r.id,
    date_seance: r.date_seance,
    commune_id: r.commission!.commune_id,
    responsable_user_id: r.commission!.responsable_user_id,
    convocation_sent_at: r.convocation_sent_at,
    prepa_rappel_sent_at: r.prepa_rappel_sent_at,
    membres_rappel_sent_at: r.membres_rappel_sent_at,
  }));
  const plan = planifierRappels(sessions, now, delaisParCommune);
  if (plan.prepa.length === 0 && plan.membres.length === 0) return result;

  const rowById = new Map(rows.map((r) => [r.id, r]));
  const base = getBaseUrl();

  // Communes (coordonnées pour l'enveloppe email)
  const { data: communes } = await service
    .from("communes")
    .select("id, name, logo_url, address, code_postal, phone, contact_email, website_url")
    .in("id", communeIds);
  const communeById = new Map((communes ?? []).map((c) => [c.id as string, c as unknown as EmailCommune & { id: string }]));

  // ── Rappels de préparation (au responsable) ──
  for (const s of plan.prepa) {
    const row = rowById.get(s.id)!;
    const commission = row.commission!;
    const commune = communeById.get(commission.commune_id) ?? { name: "votre commune" };
    try {
      const { data: userRes } = await service.auth.admin.getUserById(commission.responsable_user_id!);
      const email = userRes?.user?.email ?? null;
      const { data: prof } = await service
        .from("profiles")
        .select("full_name")
        .eq("id", commission.responsable_user_id!)
        .maybeSingle();
      const joursAvant = Math.max(0, Math.ceil((new Date(s.date_seance).getTime() - now.getTime()) / JOUR_MS));

      if (email) {
        const built = buildPrepaEmail({
          siteUrl: base,
          commune,
          commissionName: commission.nom,
          responsableName: prof?.full_name ?? null,
          dateLabel: formatSessionDate(s.date_seance),
          lieu: row.lieu,
          joursAvant,
          convocationEnvoyee: Boolean(s.convocation_sent_at),
          sessionUrl: `${base}/admin/commissions/${commission.id}/sessions/${s.id}`,
        });
        const { sent } = await sendEmail({
          to: email,
          subject: built.subject,
          html: built.html,
          text: built.text,
          replyTo: (commune as EmailCommune).contact_email ?? undefined,
        });
        if (sent) result.prepa_envoyes++;
        else result.prepa_echecs++;
      }

      await sendProjectNotification({
        profileIds: [commission.responsable_user_id!],
        title: `🗓️ Préparez : ${commission.nom}`,
        body: `Séance ${joursAvant <= 1 ? (joursAvant === 1 ? "demain" : "aujourd'hui") : `dans ${joursAvant} jours`} — ordre du jour à préparer`,
        url: `/admin/commissions/${commission.id}/sessions/${s.id}`,
        tag: `commission-prepa-${s.id}`,
        category: "commission",
      }).catch(() => {});

      await service.from("commission_sessions").update({ prepa_rappel_sent_at: now.toISOString() }).eq("id", s.id);
    } catch (e) {
      result.prepa_echecs++;
      console.error("[rappels-commission] prepa", s.id, e);
    }
  }

  // ── Rappels aux membres (convocation déjà envoyée) ──
  for (const s of plan.membres) {
    try {
      await sendSessionConvocations({ service, sessionId: s.id, isReminder: true });
      await service.from("commission_sessions").update({ membres_rappel_sent_at: now.toISOString() }).eq("id", s.id);
      result.membres_envoyes++;
    } catch (e) {
      result.membres_echecs++;
      console.error("[rappels-commission] membres", s.id, e);
    }
  }

  return result;
}
