// ═══════════════════════════════════════════════════════════════
// Email « dates prévisionnelles » d'une commission (Lot 2)
//
// Un seul email par membre listant TOUTES les dates de séance de
// l'année, pour bloquer l'agenda en avance. Pas d'ordre du jour, pas
// de réponse présent/absent : c'est un « save the date ». Un fichier
// .ics regroupant toutes les dates est joint (géré par l'appelant).
// ═══════════════════════════════════════════════════════════════

import { communeEmailShell, paragraph, panel, esc, EMAIL, type EmailCommune } from "./commune-shell";

export type PlanningCommune = EmailCommune;

export interface PlanningDateLigne {
  /** Libellé lisible, ex. « Mercredi 3 février 2027 à 18h30 » */
  label: string;
  lieu?: string | null;
}

export interface PlanningEmailParams {
  siteUrl: string;
  commune: PlanningCommune;
  commissionName: string;
  recipientName?: string | null;
  annee?: number | null;
  dates: PlanningDateLigne[];
  /** Nom du fichier .ics joint (pour la mention dans le corps). */
  icsFilename?: string | null;
  /** Variante copie au secrétariat (pas de « vous êtes convoqué »). */
  copieDe?: string[];
}

function datesList(dates: PlanningDateLigne[]): string {
  const items = dates
    .map(
      (d) =>
        `<li style="margin:0 0 8px; color:${EMAIL.BODY_TEXT}; font-size:15px; line-height:1.5;">
          <strong style="color:${EMAIL.TITLE};">${esc(d.label)}</strong>${d.lieu ? `<br><span style="color:${EMAIL.MUTED}; font-size:14px;">${esc(d.lieu)}</span>` : ""}
        </li>`,
    )
    .join("");
  return `<ul style="margin:0; padding-left:20px;">${items}</ul>`;
}

export function buildPlanningEmail(p: PlanningEmailParams): { subject: string; html: string; text: string } {
  const { siteUrl, commune } = p;
  const annee = p.annee ? ` ${p.annee}` : "";
  const hello = p.recipientName?.trim() ? `Bonjour ${esc(p.recipientName.trim())},` : "Bonjour,";

  const intro = p.copieDe
    ? `Copie pour information des dates prévisionnelles adressées aux membres de la commission <strong>${esc(p.commissionName)}</strong>.`
    : `Voici les dates prévisionnelles des séances de la commission <strong>${esc(p.commissionName)}</strong>${annee ? ` pour${annee}` : ""}. Merci de les noter dès maintenant dans votre agenda.`;

  const note = `Ces dates sont prévisionnelles&nbsp;: l'horaire ou le lieu peuvent évoluer, et l'ordre du jour de chaque séance vous sera communiqué avant la réunion.`;

  const icsNote = p.icsFilename
    ? paragraph(`📎 Pour ajouter toutes ces dates à votre agenda d'un coup, ouvrez le fichier <strong>${esc(p.icsFilename)}</strong> joint à cet email (Apple&nbsp;Calendrier, Outlook, Google&nbsp;Agenda).`)
    : "";

  const rows = `
    <tr>
      <td style="padding:16px 32px 8px;">
        ${paragraph(hello)}
        ${paragraph(intro)}
        ${panel(`Dates des séances${annee}`, datesList(p.dates))}
        ${icsNote}
        ${paragraph(`<span style="color:${EMAIL.MUTED}; font-size:14px;">${note}</span>`)}
      </td>
    </tr>`;

  const html = communeEmailShell({
    siteUrl,
    commune,
    eyebrow: p.copieDe ? "Copie — Dates prévisionnelles" : "Dates prévisionnelles",
    title: p.commissionName,
    rows,
    footnote: "Dates envoyées via GoCiviq, plate-forme citoyenne des collectivités.",
  });

  const text = [
    `Dates prévisionnelles — ${p.commissionName}`,
    `Mairie de ${commune.name}`,
    "",
    hello.replace(/<[^>]+>/g, ""),
    "",
    p.copieDe
      ? `Copie des dates prévisionnelles de la commission ${p.commissionName}.`
      : `Dates prévisionnelles des séances de la commission ${p.commissionName}${annee ? ` pour${annee}` : ""} :`,
    "",
    ...p.dates.map((d) => `• ${d.label}${d.lieu ? ` — ${d.lieu}` : ""}`),
    "",
    p.icsFilename ? `Fichier agenda joint : ${p.icsFilename}` : null,
    "Ces dates sont prévisionnelles ; l'ordre du jour sera communiqué avant chaque séance.",
    "",
    [commune.address, commune.phone, commune.contact_email].filter(Boolean).join(" · ") || null,
  ]
    .filter((l) => l !== null)
    .join("\n");

  return {
    subject: `${p.copieDe ? "Copie — " : ""}Dates prévisionnelles${annee} — ${p.commissionName}`,
    html,
    text,
  };
}
