import { describe, it, expect } from "vitest";
import { calculerPlan, TAUX_FCTVA_COURANT, TAUX_FCTVA_PRIORITAIRE, type LigneBudget } from "@/lib/projects/financement";
import { DEFAULT_PARAMETRES, validateParametresPatch, type CommuneParametres } from "@/lib/projects/commune-parametres";
import { parseBudgetLine } from "@/lib/projects/money-validation";

// Réforme du FCTVA (loi de finances pour 2027) — migration 069.
// Source : Maire-info, 18/12/2026 : taux de droit commun 11,404 % ; taux
// bonifié 16,404 % pour voirie, bâtiments scolaires, Sdis, dépenses vertes.

const courant = (ttc: number, prevu = ttc): LigneBudget => ({
  sens: "depense", base: "ttc", taux_tva: 20, etat: "previsionnel",
  montant_prevu: prevu, montant_reel: null, fctva_prioritaire: false,
});
const prioritaire = (ttc: number): LigneBudget => ({ ...courant(ttc), fctva_prioritaire: true });

const current: CommuneParametres = { commune_id: "c1", ...DEFAULT_PARAMETRES };

describe("taux FCTVA — réforme 2027", () => {
  it("le droit commun passe à 11,404 % et le bonifié reste à 16,404 %", () => {
    expect(TAUX_FCTVA_COURANT).toBe(11.404);
    expect(TAUX_FCTVA_PRIORITAIRE).toBe(16.404);
    expect(DEFAULT_PARAMETRES.taux_fctva).toBe(11.404);
    expect(DEFAULT_PARAMETRES.taux_fctva_prioritaire).toBe(16.404);
  });

  it("sans dépense prioritaire, tout est au taux de droit commun", () => {
    const plan = calculerPlan({
      type: "investissement", lignes: [courant(100000)], subventions: [],
      emprunt: 0, autofinancement_invest: 0, autofinancement_fonct: 0,
      taux_fctva: TAUX_FCTVA_COURANT, taux_fctva_prioritaire: TAUX_FCTVA_PRIORITAIRE,
    });
    expect(plan.fctva).toBe(11404);
    expect(plan.fctva_prioritaire).toBe(0);
  });

  it("chaque ligne suit son propre taux : courant et bonifié s'additionnent", () => {
    const plan = calculerPlan({
      type: "investissement",
      lignes: [courant(100000), prioritaire(20000)],
      subventions: [], emprunt: 0, autofinancement_invest: 0, autofinancement_fonct: 0,
      taux_fctva: TAUX_FCTVA_COURANT, taux_fctva_prioritaire: TAUX_FCTVA_PRIORITAIRE,
    });
    // 100 000 × 11,404 % = 11 404 ; 20 000 × 16,404 % = 3 280,80
    expect(plan.fctva_prioritaire).toBe(3280.8);
    expect(plan.fctva).toBe(14684.8);
    expect(plan.reste_a_financer).toBe(round(plan.cout_total_ttc - 14684.8));
  });

  it("le taux bonifié est arrondi ligne par ligne, comme la fonction SQL", () => {
    const plan = calculerPlan({
      type: "investissement", lignes: [prioritaire(33.33), prioritaire(33.33)], subventions: [],
      emprunt: 0, autofinancement_invest: 0, autofinancement_fonct: 0,
      taux_fctva: TAUX_FCTVA_COURANT,
    });
    // 33,33 × 16,404 % = 5,4663… → 5,47 par ligne, soit 10,94
    expect(plan.fctva_prioritaire).toBe(10.94);
  });

  it("un événement n'a jamais de FCTVA, même si une ligne est cochée", () => {
    const plan = calculerPlan({
      type: "evenementiel", lignes: [prioritaire(5000)], subventions: [],
      emprunt: null, autofinancement_invest: null, autofinancement_fonct: null,
      taux_fctva: TAUX_FCTVA_COURANT,
    });
    expect(plan.fctva).toBe(0);
    expect(plan.fctva_prioritaire).toBe(0);
  });

  it("une recette cochée n'ouvre aucun FCTVA", () => {
    const recette: LigneBudget = { ...prioritaire(8000), sens: "recette" };
    const plan = calculerPlan({
      type: "investissement", lignes: [recette], subventions: [],
      emprunt: 0, autofinancement_invest: 0, autofinancement_fonct: 0,
      taux_fctva: TAUX_FCTVA_COURANT,
    });
    expect(plan.fctva).toBe(0);
  });

  it("le paramétrage accepte le taux bonifié et refuse les valeurs hors 0–100", () => {
    const ok = validateParametresPatch({ taux_fctva_prioritaire: 16.404, taux_fctva: 11.404 }, current);
    expect(ok).toEqual({ ok: true, updates: { taux_fctva_prioritaire: 16.404, taux_fctva: 11.404 } });
    const ko = validateParametresPatch({ taux_fctva_prioritaire: 120 }, current);
    expect(ko.ok).toBe(false);
    if (!ko.ok) expect(Object.keys(ko.errors)).toEqual(["taux_fctva_prioritaire"]);
  });

  it("la saisie d'une ligne retient la case « dépense prioritaire »", () => {
    const parsed = parseBudgetLine({ sens: "depense", libelle: "Réfection voirie", montant_prevu: "10000", fctva_prioritaire: true }, true);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.value.fctva_prioritaire).toBe(true);
    const sans = parseBudgetLine({ sens: "depense", libelle: "Mobilier", montant_prevu: "500" }, true);
    if (sans.ok) expect(sans.value.fctva_prioritaire).toBeUndefined();
  });
});

function round(n: number) {
  return Math.round(n * 100) / 100;
}
