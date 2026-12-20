// ═══════════════════════════════════════════════════════════════
// Email de rappel « préparation » au responsable d'une commission (Lot 3)
//
// Envoyé ~J-10 avant la séance à l'élu responsable : sa commission
// approche, il faut préparer l'ordre du jour et, si ce n'est pas fait,
// lancer la convocation. Charte commune (communeEmailShell).
// ═══════════════════════════════════════════════════════════════

import { communeEmailShell, paragraph, infoRow, esc, EMAIL, type EmailCommune } from "./commune-shell";

function pillButton(url: string, label: string, bg: string): string {
  return `<a href="${esc(url)}" style="display:inline-block; margin:4px; background:${bg}; color:#ffffff; text-decoration:none; font-size:15px; font-weight:700; line-height:1; padding:14px 22px; border-radius:999px; white-space:nowrap;">${esc(label)}</a>`;
}

export interface PrepaEmailParams {
  siteUrl: string;
  commune: EmailCommune;
  commissionName: string;
  responsableName?: string | null;
  dateLabel: string;
  lieu?: string | null;
  /** Jours restants avant la séance (pour le texte). */
  joursAvant: number;
  /** La convocation a-t-elle déjà été envoyée ? */
  convocationEnvoyee: boolean;
  /** Lien vers la séance (préparation de l'ODJ / convocation). */
  sessionUrl: string;
}

export function buildPrepaEmail(p: PrepaEmailParams): { subject: string; html: string; text: string } {
  const hello = p.responsableName?.trim() ? `Bonjour ${esc(p.responsableName.trim())},` : "Bonjour,";
  const quand =
    p.joursAvant <= 0
      ? "aujourd'hui"
      : p.joursAvant === 1
      ? "demain"
      : `dans ${p.joursAvant} jours`;

  const intro = `La séance de la commission <strong>${esc(p.commissionName)}</strong>, dont vous êtes responsable, se tient ${quand}.`;

  const action = p.convocationEnvoyee
    ? paragraph("La convocation a déjà été envoyée aux membres. Pensez à <strong>préparer l'ordre du jour</strong> et les documents de séance.")
    : paragraph("Pensez à <strong>préparer l'ordre du jour</strong> puis à <strong>envoyer la convocation</strong> aux membres.");

  const rows = `
    <tr>
      <td style="padding:16px 32px 8px;">
        ${paragraph(hello)}
        ${paragraph(intro)}
        <table role="presentation" cellspacing="0" cellpadding="0" width="100%" style="margin:0 0 16px;">
          ${infoRow("📅", "Date", esc(p.dateLabel))}
          ${p.lieu ? infoRow("📍", "Lieu", esc(p.lieu)) : ""}
        </table>
        ${action}
      </td>
    </tr>
    <tr>
      <td style="padding:0 32px 28px; text-align:center;">
        <div style="text-align:center; margin:0 0 6px;">
          ${pillButton(p.sessionUrl, p.convocationEnvoyee ? "Préparer la séance" : "Préparer et convoquer", EMAIL.TITLE)}
        </div>
      </td>
    </tr>`;

  const html = communeEmailShell({
    siteUrl: p.siteUrl,
    commune: p.commune,
    eyebrow: "Préparation de séance",
    title: p.commissionName,
    rows,
    footnote: "Rappel envoyé via GoCiviq, plate-forme citoyenne des collectivités.",
  });

  const text = [
    `Préparation de séance — ${p.commissionName}`,
    `Mairie de ${p.commune.name}`,
    "",
    p.responsableName?.trim() ? `Bonjour ${p.responsableName.trim()},` : "Bonjour,",
    "",
    `La séance de la commission ${p.commissionName} se tient ${quand}.`,
    `Date : ${p.dateLabel}`,
    p.lieu ? `Lieu : ${p.lieu}` : null,
    "",
    p.convocationEnvoyee
      ? "La convocation est partie. Préparez l'ordre du jour et les documents."
      : "Préparez l'ordre du jour puis envoyez la convocation aux membres.",
    "",
    `Préparer la séance : ${p.sessionUrl}`,
  ]
    .filter((l) => l !== null)
    .join("\n");

  return {
    subject: `Préparation : ${p.commissionName} — séance ${quand}`,
    html,
    text,
  };
}
