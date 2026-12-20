// ═══════════════════════════════════════════════════════════════
// Convocation « dates prévisionnelles » — envoi (service role)
//
// Un email par membre listant toutes les séances à venir de la
// commission, avec un fichier .ics unique regroupant toutes les dates
// (pièce jointe → pas d'API batch Resend, envois espacés comme le
// compte rendu). Copie au secrétariat en un email. Aucune réponse
// présent/absent : c'est un « save the date » prévisionnel.
// ═══════════════════════════════════════════════════════════════

import type { SupabaseClient } from "@supabase/supabase-js";
import { sendEmail } from "@/lib/email";
import { getBaseUrl } from "@/lib/base-url";
import { copieSans } from "./copie";
import { copiePour } from "./copie-server";
import { formatSessionDate } from "./convocation";
import { listConvocationRecipients } from "./convocation-send";
import { buildPlanningIcs, planningIcsFilename } from "./planning-ics";
import { buildPlanningEmail } from "@/lib/emails/commission-planning";
import type { PlanningCommune } from "@/lib/emails/commission-planning";

const MAX_RECIPIENTS = 60;
const SEND_SPACING_MS = 550;

export interface PlanningSendResult {
  sent: { name: string; email: string }[];
  failed: { name: string; email: string }[];
  skipped: { name: string; reason: "no_email" }[];
  sessionsCount: number;
  emailConfigured: boolean;
  copie?: { emails: string[]; sent: boolean };
}

interface CommissionRow {
  id: string;
  nom: string;
  commune_id: string;
  convoquer_suppleants: boolean | null;
  commune: PlanningCommune | null;
}

/** Commission + commune + séances à venir (non supprimées). */
export async function loadPlanningContext(service: SupabaseClient, commissionId: string) {
  const { data } = await service
    .from("commissions")
    .select(
      "id, nom, commune_id, convoquer_suppleants, commune:communes ( name, logo_url, address, code_postal, phone, contact_email, website_url )",
    )
    .is("deleted_at", null)
    .eq("id", commissionId)
    .maybeSingle();
  if (!data) return null;
  const commission = data as unknown as CommissionRow;

  const { data: sessionsData } = await service
    .from("commission_sessions")
    .select("id, date_seance, lieu")
    .is("deleted_at", null)
    .eq("commission_id", commissionId)
    .gte("date_seance", new Date().toISOString())
    .order("date_seance");

  return { commission, sessions: (sessionsData ?? []) as { id: string; date_seance: string; lieu: string | null }[] };
}

/**
 * Envoie les dates prévisionnelles aux membres choisis.
 * `memberIds` absent = tous les membres (suppléants selon le réglage de
 * la commission, sauf `includeSuppleants` fourni).
 */
export async function sendPlanningConvocations(opts: {
  service: SupabaseClient;
  commissionId: string;
  memberIds?: string[] | null;
  includeSuppleants?: boolean;
}): Promise<PlanningSendResult | null> {
  const { service, commissionId } = opts;
  const ctx = await loadPlanningContext(service, commissionId);
  if (!ctx) return null;
  const { commission, sessions } = ctx;
  const commune: PlanningCommune = commission.commune ?? { name: "votre commune" };

  const result: PlanningSendResult = {
    sent: [], failed: [], skipped: [],
    sessionsCount: sessions.length,
    emailConfigured: Boolean(process.env.RESEND_API_KEY && process.env.EMAIL_FROM),
  };
  if (sessions.length === 0) return result;

  // Destinataires
  let recipients = await listConvocationRecipients(service, commissionId);
  if (opts.memberIds && opts.memberIds.length > 0) {
    const wanted = new Set(opts.memberIds);
    recipients = recipients.filter((r) => wanted.has(r.member_id));
  } else {
    // Sans sélection explicite : suppléants selon le réglage (ou l'option).
    const suppleants = opts.includeSuppleants ?? commission.convoquer_suppleants ?? false;
    if (!suppleants) recipients = recipients.filter((r) => !r.suppleant);
  }

  const withEmail = recipients.filter((r) => {
    if (r.email) return true;
    result.skipped.push({ name: r.name, reason: "no_email" });
    return false;
  });
  if (withEmail.length === 0 || withEmail.length > MAX_RECIPIENTS) {
    if (withEmail.length > MAX_RECIPIENTS) throw new Error(`${MAX_RECIPIENTS} destinataires au maximum.`);
    return result;
  }

  // Fichier agenda unique (toutes les dates)
  const annee = new Date(sessions[0].date_seance).getUTCFullYear() || undefined;
  const ics = buildPlanningIcs(sessions, { commissionName: commission.nom, communeName: commune.name });
  const filename = planningIcsFilename(commission.nom, annee);
  const attachments = ics ? [{ filename, content: Buffer.from(ics, "utf-8") }] : undefined;

  const base = getBaseUrl();
  const dates = sessions.map((s) => ({ label: formatSessionDate(s.date_seance), lieu: s.lieu }));

  for (const [i, r] of withEmail.entries()) {
    if (i > 0) await new Promise((res) => setTimeout(res, SEND_SPACING_MS));
    const built = buildPlanningEmail({
      siteUrl: base,
      commune,
      commissionName: commission.nom,
      recipientName: r.name,
      annee: annee ?? null,
      dates,
      icsFilename: filename,
    });
    const { sent } = await sendEmail({
      to: r.email!,
      subject: built.subject,
      html: built.html,
      text: built.text,
      replyTo: commune.contact_email ?? undefined,
      attachments,
    });
    (sent ? result.sent : result.failed).push({ name: r.name, email: r.email! });
  }

  // Copie au secrétariat : un seul email, sauf renvoi à un seul membre.
  if (result.sent.length > 0 && !(opts.memberIds && opts.memberIds.length === 1)) {
    const emails = copieSans(
      await copiePour(service, commission.commune_id, commission.id),
      withEmail.map((r) => r.email!),
    );
    if (emails.length > 0) {
      const built = buildPlanningEmail({
        siteUrl: base,
        commune,
        commissionName: commission.nom,
        annee: annee ?? null,
        dates,
        icsFilename: filename,
        copieDe: result.sent.map((x) => x.name),
      });
      const r = await sendEmail({
        to: emails,
        subject: built.subject,
        html: built.html,
        text: built.text,
        replyTo: commune.contact_email ?? undefined,
        attachments,
      });
      result.copie = { emails, sent: r.sent };
    }
  }

  if (result.sent.length > 0) {
    await service
      .from("commissions")
      .update({ dates_previsionnelles_sent_at: new Date().toISOString() })
      .eq("id", commissionId);
  }

  // Push aux membres avec compte (best-effort).
  const pushIds = withEmail.map((r) => r.user_id).filter((id): id is string => Boolean(id));
  if (result.sent.length > 0 && pushIds.length > 0) {
    try {
      const { sendProjectNotification } = await import("./push");
      await sendProjectNotification({
        profileIds: pushIds,
        title: `🗓️ Dates ${annee ?? ""} : ${commission.nom}`.trim(),
        body: `${sessions.length} séance${sessions.length > 1 ? "s" : ""} à noter dans votre agenda`,
        url: `/admin/commissions/${commission.id}`,
        tag: `commission-planning-${commission.id}`,
        category: "commission",
      });
    } catch (e) {
      console.error("[push] dates prévisionnelles:", e);
    }
  }

  return result;
}
