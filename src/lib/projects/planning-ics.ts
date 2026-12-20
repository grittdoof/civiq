// ═══════════════════════════════════════════════════════════════
// Convocation prévisionnelle annuelle — fichier agenda multi-événements
//
// Produit UN seul fichier .ics regroupant toutes les dates de séance
// d'une commission, pour que l'élu bloque toute l'année en une fois
// (import dans Apple Calendrier, Outlook, Google Agenda…).
//
// Différence avec le flux iCal d'abonnement (lib/calendar/ics.ts) :
//   • événements OPAQUE (bloquent l'agenda) + rappel la veille ;
//   • UID stable par séance (« commission-session-<id>@gociviq.fr »,
//     identique à la convocation d'une séance) → si l'élu reçoit plus
//     tard la convocation détaillée, l'événement est MIS À JOUR, pas
//     dupliqué.
//
// Convention de date : heure murale dans les composantes UTC, publiée
// en TZID=Europe/Paris (cf. convocation.ts / ics.ts).
// ═══════════════════════════════════════════════════════════════

import {
  escapeIcs,
  foldIcsLine,
  utcStamp,
  wallStamp,
  TZ_PARIS,
  VTIMEZONE_PARIS,
} from "@/lib/calendar/ics";

export const DEFAULT_SESSION_DURATION_MIN = 120;

export interface PlanningSession {
  id: string;
  date_seance: string;
  lieu?: string | null;
}

export interface BuildPlanningIcsOptions {
  commissionName: string;
  communeName?: string | null;
  durationMinutes?: number;
  now?: Date;
}

/**
 * Fichier .ics regroupant les séances fournies. Les séances aux dates
 * invalides sont ignorées ; renvoie null si aucune n'est exploitable.
 */
export function buildPlanningIcs(
  sessions: PlanningSession[],
  opts: BuildPlanningIcsOptions,
): string | null {
  const now = opts.now ?? new Date();
  const duration = opts.durationMinutes ?? DEFAULT_SESSION_DURATION_MIN;
  const title = `Commission ${opts.commissionName}`.trim();
  const calName = opts.communeName ? `${title} — Mairie de ${opts.communeName}` : title;

  const events: string[] = [];
  for (const s of sessions) {
    const start = new Date(s.date_seance);
    if (Number.isNaN(start.getTime())) continue;
    const end = new Date(start.getTime() + duration * 60_000);
    events.push(
      "BEGIN:VEVENT",
      `UID:commission-session-${s.id}@gociviq.fr`,
      `DTSTAMP:${utcStamp(now)}`,
      `DTSTART;TZID=${TZ_PARIS}:${wallStamp(start)}`,
      `DTEND;TZID=${TZ_PARIS}:${wallStamp(end)}`,
      `SUMMARY:${escapeIcs(title)}`,
      ...(s.lieu ? [`LOCATION:${escapeIcs(s.lieu)}`] : []),
      // Rappel la veille (date prévisionnelle = on anticipe).
      "BEGIN:VALARM",
      "TRIGGER:-P1D",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcs(`Rappel — ${title}`)}`,
      "END:VALARM",
      "END:VEVENT",
    );
  }
  if (events.length === 0) return null;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//GoCiviq//Commissions//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcs(calName)}`,
    `X-WR-TIMEZONE:${TZ_PARIS}`,
    ...VTIMEZONE_PARIS,
    ...events,
    "END:VCALENDAR",
  ];
  return lines.map(foldIcsLine).join("\r\n") + "\r\n";
}

/** Nom de fichier ASCII pour la pièce jointe. */
export function planningIcsFilename(commissionName: string, annee?: number): string {
  const base = commissionName
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .toLowerCase() || "commission";
  return `dates-${base}${annee ? `-${annee}` : ""}.ics`;
}
