import { describe, it, expect } from "vitest";
import {
  delaisAvecDefaut,
  rappelPrepaDu,
  rappelMembresDu,
  planifierRappels,
  PREPA_JOURS_DEFAUT,
  MEMBRES_JOURS_DEFAUT,
  type SessionRappel,
} from "@/lib/projects/rappels-commission";

const NOW = new Date("2027-02-01T08:00:00Z");
const jour = 24 * 60 * 60 * 1000;
const dans = (n: number) => new Date(NOW.getTime() + n * jour).toISOString();

function session(over: Partial<SessionRappel> = {}): SessionRappel {
  return {
    id: "s1",
    date_seance: dans(5),
    commune_id: "c1",
    responsable_user_id: "resp1",
    convocation_sent_at: null,
    prepa_rappel_sent_at: null,
    membres_rappel_sent_at: null,
    ...over,
  };
}

describe("delaisAvecDefaut", () => {
  it("applique les défauts quand rien n'est réglé", () => {
    expect(delaisAvecDefaut()).toEqual({ prepaJours: PREPA_JOURS_DEFAUT, membresJours: MEMBRES_JOURS_DEFAUT });
    expect(delaisAvecDefaut({ prepaJours: 0, membresJours: -1 })).toEqual({
      prepaJours: PREPA_JOURS_DEFAUT,
      membresJours: MEMBRES_JOURS_DEFAUT,
    });
  });
  it("garde les valeurs réglées", () => {
    expect(delaisAvecDefaut({ prepaJours: 15, membresJours: 3 })).toEqual({ prepaJours: 15, membresJours: 3 });
  });
});

describe("rappelPrepaDu", () => {
  const d = delaisAvecDefaut();
  it("déclenche dans la fenêtre pour une séance à venir avec responsable", () => {
    expect(rappelPrepaDu(session({ date_seance: dans(9) }), NOW, d)).toBe(true);
  });
  it("ne déclenche pas hors fenêtre", () => {
    expect(rappelPrepaDu(session({ date_seance: dans(20) }), NOW, d)).toBe(false);
  });
  it("ne déclenche pas sans responsable", () => {
    expect(rappelPrepaDu(session({ responsable_user_id: null }), NOW, d)).toBe(false);
  });
  it("ne renvoie pas un rappel déjà envoyé", () => {
    expect(rappelPrepaDu(session({ prepa_rappel_sent_at: dans(-1) }), NOW, d)).toBe(false);
  });
  it("ne déclenche pas pour une séance passée", () => {
    expect(rappelPrepaDu(session({ date_seance: dans(-1) }), NOW, d)).toBe(false);
  });
});

describe("rappelMembresDu", () => {
  const d = delaisAvecDefaut();
  it("déclenche près de la séance si la convocation est partie", () => {
    expect(rappelMembresDu(session({ date_seance: dans(1), convocation_sent_at: dans(-5) }), NOW, d)).toBe(true);
  });
  it("ne déclenche pas si la convocation n'est pas partie", () => {
    expect(rappelMembresDu(session({ date_seance: dans(1), convocation_sent_at: null }), NOW, d)).toBe(false);
  });
  it("ne déclenche pas trop tôt", () => {
    expect(rappelMembresDu(session({ date_seance: dans(5), convocation_sent_at: dans(-5) }), NOW, d)).toBe(false);
  });
});

describe("planifierRappels", () => {
  it("répartit selon les délais de chaque commune", () => {
    const sessions = [
      session({ id: "prepa", date_seance: dans(8) }), // prepa (<=10), pas de convoc
      session({ id: "membres", date_seance: dans(1), convocation_sent_at: dans(-3) }), // membres (<=2) + prepa
      session({ id: "loin", date_seance: dans(30) }), // rien
    ];
    const plan = planifierRappels(sessions, NOW, new Map());
    expect(plan.prepa.map((s) => s.id).sort()).toEqual(["membres", "prepa"]);
    expect(plan.membres.map((s) => s.id)).toEqual(["membres"]);
  });

  it("respecte un délai de préparation propre à la commune", () => {
    const sessions = [session({ id: "s", date_seance: dans(14), commune_id: "cX" })];
    const map = new Map([["cX", { prepaJours: 20, membresJours: 2 }]]);
    expect(planifierRappels(sessions, NOW, map).prepa.map((s) => s.id)).toEqual(["s"]);
    // Avec le défaut (10 j), une séance à 14 j ne déclenche pas.
    expect(planifierRappels(sessions, NOW, new Map()).prepa).toEqual([]);
  });
});
