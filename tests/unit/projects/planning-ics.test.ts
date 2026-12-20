import { describe, it, expect } from "vitest";
import { buildPlanningIcs, planningIcsFilename } from "@/lib/projects/planning-ics";

const sessions = [
  { id: "a1", date_seance: "2027-02-03T18:30:00+00:00", lieu: "Salle du conseil" },
  { id: "b2", date_seance: "2027-03-19T18:30:00+00:00", lieu: null },
  { id: "c3", date_seance: "2027-05-18T18:30:00+00:00" },
];

describe("buildPlanningIcs", () => {
  const ics = buildPlanningIcs(sessions, { commissionName: "Finances", communeName: "Châteauneuf", now: new Date("2026-12-20T10:00:00Z") })!;

  it("produit un VCALENDAR avec un VEVENT par séance", () => {
    expect(ics.startsWith("BEGIN:VCALENDAR")).toBe(true);
    expect(ics.trimEnd().endsWith("END:VCALENDAR")).toBe(true);
    expect((ics.match(/BEGIN:VEVENT/g) ?? []).length).toBe(3);
  });

  it("publie l'heure murale en TZID=Europe/Paris", () => {
    expect(ics).toContain("DTSTART;TZID=Europe/Paris:20270203T183000");
    expect(ics).toContain("DTEND;TZID=Europe/Paris:20270203T203000"); // +2h par défaut
    expect(ics).toContain("BEGIN:VTIMEZONE");
  });

  it("utilise un UID stable par séance (mise à jour, pas doublon)", () => {
    expect(ics).toContain("UID:commission-session-a1@gociviq.fr");
    expect(ics).toContain("UID:commission-session-c3@gociviq.fr");
  });

  it("inclut un rappel la veille et le lieu quand il existe", () => {
    expect(ics).toContain("TRIGGER:-P1D");
    expect(ics).toContain("LOCATION:Salle du conseil");
  });

  it("nomme le calendrier avec la commission et la commune", () => {
    expect(ics).toContain("X-WR-CALNAME:Commission Finances — Mairie de Châteauneuf");
  });

  it("ignore les dates invalides et renvoie null si aucune n'est exploitable", () => {
    const partiel = buildPlanningIcs(
      [{ id: "x", date_seance: "pas-une-date" }, sessions[0]],
      { commissionName: "Test" },
    )!;
    expect((partiel.match(/BEGIN:VEVENT/g) ?? []).length).toBe(1);
    expect(buildPlanningIcs([{ id: "x", date_seance: "nope" }], { commissionName: "Test" })).toBeNull();
    expect(buildPlanningIcs([], { commissionName: "Test" })).toBeNull();
  });
});

describe("planningIcsFilename", () => {
  it("produit un nom de fichier ASCII", () => {
    expect(planningIcsFilename("Finances & Administration", 2027)).toBe("dates-finances-administration-2027.ics");
    expect(planningIcsFilename("Éducation")).toBe("dates-education.ics");
  });
});
