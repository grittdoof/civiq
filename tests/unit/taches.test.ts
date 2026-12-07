import { describe, expect, it } from "vitest";
import {
  auteurExterne, nomListe, trierListes, validerPartage, couleurSuivante, memeNom, validerNomThematique, type Thematique,
  dateRaccourci, descriptionTicket, libelleEcheance, nomCourt, organiser, sectionDe,
  validerCommentaire, validerEcheance, validerObjet, type Tache,
} from "@/lib/taches/taches";

const AUJ = "2026-12-01";

function tache(p: Partial<Tache>): Tache {
  return {
    id: p.id ?? Math.random().toString(36), liste_id: "l", objet: p.objet ?? "x", echeance: p.echeance ?? null,
    pour_id: p.pour_id ?? null, fait_at: p.fait_at ?? null, fait_par: null, fait_auto: false,
    ticket_id: null, thematique_id: p.thematique_id ?? null, urgent: p.urgent ?? false,
    created_by: null, created_at: p.created_at ?? "2026-11-01T10:00:00Z",
  };
}

describe("validation", () => {
  it("objet : espaces resserrés, vide refusé, longueur bornée", () => {
    expect(validerObjet("  Rappeler   le notaire ")).toBe("Rappeler le notaire");
    expect(() => validerObjet("   ")).toThrow();
    expect(() => validerObjet("a".repeat(301))).toThrow();
  });
  it("échéance : vide = null, date impossible refusée", () => {
    expect(validerEcheance("")).toBeNull();
    expect(validerEcheance(null)).toBeNull();
    expect(validerEcheance("2026-12-31")).toBe("2026-12-31");
    expect(() => validerEcheance("2026-02-30")).toThrow();
    expect(() => validerEcheance("31/12/2026")).toThrow();
  });
  it("commentaire non vide", () => {
    expect(validerCommentaire(" ok ")).toBe("ok");
    expect(() => validerCommentaire("")).toThrow();
  });
});

describe("dates", () => {
  it("raccourcis", () => {
    expect(dateRaccourci("aujourdhui", AUJ)).toBe("2026-12-01");
    expect(dateRaccourci("demain", "2026-12-31")).toBe("2027-01-01");
    expect(dateRaccourci("semaine", AUJ)).toBe("2026-12-08");
  });
  it("sections", () => {
    expect(sectionDe(null, AUJ)).toBe("sans_date");
    expect(sectionDe("2026-11-30", AUJ)).toBe("retard");
    expect(sectionDe(AUJ, AUJ)).toBe("aujourdhui");
    expect(sectionDe("2026-12-08", AUJ)).toBe("semaine");
    expect(sectionDe("2026-12-09", AUJ)).toBe("plus_tard");
  });
  it("libellés", () => {
    expect(libelleEcheance(AUJ, AUJ)).toBe("Aujourd'hui");
    expect(libelleEcheance("2026-12-02", AUJ)).toBe("Demain");
    expect(libelleEcheance("2026-11-30", AUJ)).toBe("Hier");
    expect(libelleEcheance("2026-11-28", AUJ)).toBe("En retard de 3 jours");
  });
});

describe("organiser", () => {
  const liste = [
    tache({ id: "a", echeance: "2026-12-20" }),
    tache({ id: "b", echeance: "2026-11-20" }),
    tache({ id: "c" }),
    tache({ id: "d", echeance: AUJ, pour_id: "moi" }),
    tache({ id: "e", fait_at: "2026-11-30T10:00:00Z" }),
    tache({ id: "f", fait_at: "2026-12-01T09:00:00Z" }),
  ];
  it("sections ordonnées, vides omises, faites à part", () => {
    const { sections, faites } = organiser(liste, AUJ);
    expect(sections.map((s) => s.code)).toEqual(["retard", "aujourdhui", "plus_tard", "sans_date"]);
    expect(sections.flatMap((s) => s.taches.map((t) => t.id))).toEqual(["b", "d", "a", "c"]);
    expect(faites.map((t) => t.id)).toEqual(["f", "e"]);
  });
  it("filtre « pour moi »", () => {
    const { sections } = organiser(liste, AUJ, { filtre: "pour_moi", moi: "moi" });
    expect(sections.flatMap((s) => s.taches.map((t) => t.id))).toEqual(["d"]);
  });
});

describe("divers", () => {
  it("nom court", () => {
    expect(nomCourt("Claire Bougie")).toBe("Claire B.");
    expect(nomCourt("Jean de la Fontaine")).toBe("Jean F.");
    expect(nomCourt(null)).toBe("?");
  });
  it("description de ticket : commentaires dans l'ordre", () => {
    const texte = descriptionTicket([
      { id: "2", tache_id: "t", auteur_id: "b", contenu: "deuxième", created_at: "2026-12-01T10:00:00Z" },
      { id: "1", tache_id: "t", auteur_id: "a", contenu: "premier", created_at: "2026-11-30T10:00:00Z" },
    ], (id) => (id === "a" ? "Alice" : "Bob"));
    expect(texte.indexOf("premier")).toBeLessThan(texte.indexOf("deuxième"));
    expect(texte).toContain("Alice");
  });
});

describe("listes", () => {
  it("nom de liste", () => {
    expect(nomListe("moi", "moi", "Claire Bougie")).toBe("Ma liste");
    expect(nomListe("c", "moi", "Claire Bougie")).toBe("Liste de Claire B.");
    expect(nomListe(null, "moi", null)).toBe("Liste d'un compte supprimé");
  });
  it("ma liste en premier", () => {
    const l = trierListes([
      { id: "2", proprietaire_id: "b", nom: "Liste de Zoé", a_moi: false },
      { id: "3", proprietaire_id: "c", nom: "Liste de Anne", a_moi: false },
      { id: "1", proprietaire_id: "moi", nom: "Ma liste", a_moi: true },
    ]);
    expect(l.map((x) => x.id)).toEqual(["1", "3", "2"]);
  });
  it("partage : candidats seulement, sans doublon ni propriétaire", () => {
    expect(validerPartage(["a", "a", "moi"], ["a", "b"], "moi")).toEqual(["a"]);
    expect(validerPartage([], ["a"], "moi")).toEqual([]);
    expect(() => validerPartage(["x"], ["a"], "moi")).toThrow();
    expect(() => validerPartage("a", ["a"], "moi")).toThrow();
  });
});

describe("thématiques et urgence", () => {
  const themes: Thematique[] = [
    { id: "rh", nom: "RH", couleur: "prune", ordre: 10 },
    { id: "fin", nom: "Finances", couleur: "vert", ordre: 20 },
  ];
  const liste = [
    tache({ id: "a", echeance: "2026-12-03", thematique_id: "fin" }),
    tache({ id: "b", echeance: "2026-12-05", thematique_id: "fin", urgent: true }),
    tache({ id: "c", thematique_id: "rh" }),
    tache({ id: "d" }),
    tache({ id: "e", thematique_id: "supprimee" }),
  ];
  it("urgentes en tête de leur section", () => {
    const { sections } = organiser(liste, AUJ);
    expect(sections.find((s) => s.code === "semaine")!.taches.map((t) => t.id)).toEqual(["b", "a"]);
  });
  it("classement par thématique : urgentes en tête, thèmes dans l'ordre, « sans thématique » à la fin", () => {
    const { sections } = organiser(liste, AUJ, { classement: "thematique", thematiques: themes });
    expect(sections.map((s) => s.code)).toEqual(["urgent", "rh", "fin", "sans_thematique"]);
    expect(sections[0].taches.map((t) => t.id)).toEqual(["b"]);
    expect(sections[2].taches.map((t) => t.id)).toEqual(["a"]);
    expect(sections[3].taches.map((t) => t.id).sort()).toEqual(["d", "e"]);
  });
  it("filtre par thématique", () => {
    expect(organiser(liste, AUJ, { thematique: "rh" }).sections.flatMap((s) => s.taches.map((t) => t.id))).toEqual(["c"]);
    expect(organiser(liste, AUJ, { thematique: "aucune" }).sections.flatMap((s) => s.taches.map((t) => t.id))).toEqual(["d"]);
  });
  it("nom et couleur d'une nouvelle thématique", () => {
    expect(validerNomThematique("  Ressources   humaines ")).toBe("Ressources humaines");
    expect(() => validerNomThematique(" ")).toThrow();
    expect(() => validerNomThematique("x".repeat(41))).toThrow();
    expect(memeNom("Conseil  Municipal", "conseil municipal")).toBe(true);
    expect(couleurSuivante(themes)).toBe("marine");
    expect(couleurSuivante([])).toBe("marine");
  });
});

describe("auteur de la tâche", () => {
  const personnes = [
    { id: "sg", nom: "Laetitia Chazette", fonction: "dgs" },
    { id: "maire", nom: "Aurélien Arnaud", fonction: "maire" },
    { id: "adj", nom: "Claire Bougie", fonction: "adjoint" },
  ];
  it("rien pour les tâches du propriétaire ou d'un auteur inconnu", () => {
    expect(auteurExterne({ created_by: "sg" }, "sg", personnes)).toBeNull();
    expect(auteurExterne({ created_by: null }, "sg", personnes)).toBeNull();
    expect(auteurExterne({ created_by: "x" }, "sg", personnes)).toBeNull();
  });
  it("« Maire » pour le maire, nom court pour les autres", () => {
    expect(auteurExterne({ created_by: "maire" }, "sg", personnes)).toEqual({ maire: true, libelle: "Maire" });
    expect(auteurExterne({ created_by: "adj" }, "sg", personnes)).toEqual({ maire: false, libelle: "Claire B." });
  });
});
