import { describe, it, expect } from "vitest";
import {
  normaliserHeure,
  parseLignePlanning,
  parsePlanning,
  estDateSeanceValide,
  formatDatePlanning,
  type DatePlanning,
} from "@/lib/projects/planning";

describe("normaliserHeure", () => {
  it("accepte les formats h et :", () => {
    expect(normaliserHeure("18h30")).toBe("18:30");
    expect(normaliserHeure("18:30")).toBe("18:30");
    expect(normaliserHeure("18h")).toBe("18:00");
    expect(normaliserHeure("8h5")).toBe("08:05");
    expect(normaliserHeure("20")).toBe("20:00");
    expect(normaliserHeure(" 18 h 30 ")).toBe("18:30");
  });
  it("rejette les heures invalides", () => {
    expect(normaliserHeure("25h00")).toBeNull();
    expect(normaliserHeure("18h99")).toBeNull();
    expect(normaliserHeure("abc")).toBeNull();
    expect(normaliserHeure("")).toBeNull();
  });
});

describe("parseLignePlanning", () => {
  const ok = (l: string, annee = 2027, h = "18:30") =>
    parseLignePlanning(l, annee, h) as DatePlanning;

  it("lit les formats du planning 2027", () => {
    expect(ok("3 février à 18h30").iso).toBe("2027-02-03T18:30");
    expect(ok("1er février à 18h30").iso).toBe("2027-02-01T18:30");
    expect(ok("04 février 18h00").iso).toBe("2027-02-04T18:00"); // sans « à »
    expect(ok("17 février à 20h00").iso).toBe("2027-02-17T20:00");
    expect(ok("9 mars 18:30").iso).toBe("2027-03-09T18:30");
    expect(ok("30 mars à 18h30").iso).toBe("2027-03-30T18:30");
    expect(ok("14 décembre à 20h00").iso).toBe("2027-12-14T20:00");
  });

  it("applique l'heure par défaut quand la ligne n'en a pas", () => {
    expect(ok("6 décembre", 2027, "19:00").iso).toBe("2027-12-06T19:00");
  });

  it("gère les abréviations de mois", () => {
    expect(ok("8 sept. à 18h30").iso).toBe("2027-09-08T18:30");
    expect(ok("15 nov 18h30").iso).toBe("2027-11-15T18:30");
  });

  it("remonte une erreur sur un mois inconnu ou un jour hors mois", () => {
    expect(parseLignePlanning("3 foobar à 18h30", 2027, "18:30")).toHaveProperty("raison");
    expect(parseLignePlanning("31 février à 18h30", 2027, "18:30")).toHaveProperty("raison");
    expect(parseLignePlanning("bonjour", 2027, "18:30")).toHaveProperty("raison");
  });

  it("gère le 29 février selon l'année", () => {
    expect(parseLignePlanning("29 février", 2028, "18:30")).toHaveProperty("iso"); // bissextile
    expect(parseLignePlanning("29 février", 2027, "18:30")).toHaveProperty("raison");
  });
});

describe("parsePlanning", () => {
  it("analyse un bloc collé, dédoublonne et conserve l'ordre", () => {
    const texte = `3 février à 18h30
19 mars à 18h30
3 février à 18h30
18 mai à 18h30`;
    const r = parsePlanning(texte, 2027);
    expect(r.dates.map((d) => d.iso)).toEqual([
      "2027-02-03T18:30",
      "2027-03-19T18:30",
      "2027-05-18T18:30",
    ]);
    expect(r.erreurs).toHaveLength(0);
  });

  it("sépare aussi sur « ; » et remonte les lignes invalides", () => {
    const r = parsePlanning("3 février à 18h30 ; n'importe quoi ; 9 mars", 2027, "18:00");
    expect(r.dates.map((d) => d.iso)).toEqual(["2027-02-03T18:30", "2027-03-09T18:00"]);
    expect(r.erreurs).toHaveLength(1);
  });
});

describe("estDateSeanceValide", () => {
  it("valide une chaîne datetime-local correcte", () => {
    expect(estDateSeanceValide("2027-02-03T18:30")).toBe(true);
  });
  it("rejette les formats ou bornes incorrects", () => {
    expect(estDateSeanceValide("2027-13-03T18:30")).toBe(false);
    expect(estDateSeanceValide("2027-02-30T18:30")).toBe(false);
    expect(estDateSeanceValide("2027-02-03T25:00")).toBe(false);
    expect(estDateSeanceValide("2027-02-03 18:30")).toBe(false);
    expect(estDateSeanceValide("")).toBe(false);
  });
});

describe("formatDatePlanning", () => {
  it("produit un libellé français lisible", () => {
    expect(formatDatePlanning("2027-02-03T18:30")).toBe("Mercredi 3 février 2027 à 18h30");
  });
});
