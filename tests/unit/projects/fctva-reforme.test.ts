import { readFileSync } from "node:fs";
import { describe, it, expect } from "vitest";
import { calculerPlan, tauxFctvaProjet, TAUX_FCTVA_BONIFIE, TAUX_FCTVA_COURANT, type LigneBudget } from "@/lib/projects/financement";
import { DEFAULT_PARAMETRES, validateParametresPatch } from "@/lib/projects/commune-parametres";

// Réforme du FCTVA (loi de finances pour 2027) — migration 069.
const ligne: LigneBudget = { sens: "depense", base: "ht", taux_tva: 20, etat: "previsionnel", montant_prevu: 100000, montant_reel: null };
const plan = (bonifie: boolean | null | undefined, type: "investissement" | "evenementiel" = "investissement") =>
  calculerPlan({
    type, lignes: [ligne], subventions: [], emprunt: 0, autofinancement_invest: 0, autofinancement_fonct: 0,
    taux_fctva: tauxFctvaProjet(bonifie, DEFAULT_PARAMETRES),
  });

describe("FCTVA — taux selon le projet", () => {
  it("droit commun par défaut : 100 000 € HT → 13 684,80 €", () => {
    for (const b of [false, null, undefined]) expect(plan(b).fctva).toBe(13684.8);
    expect(plan(false).taux_fctva).toBe(11.404);
  });
  it("projet éligible : 19 684,80 €, soit 6 000 € de moins à financer", () => {
    expect(plan(true).fctva).toBe(19684.8);
    expect(plan(false).reste_a_financer - plan(true).reste_a_financer).toBeCloseTo(6000, 2);
  });
  it("jamais de FCTVA pour un événement, même coché", () => {
    expect(plan(true, "evenementiel").fctva).toBe(0);
  });
  it("les taux de la commune priment sur les constantes", () => {
    expect(tauxFctvaProjet(true, { taux_fctva: 10, taux_fctva_bonifie: 15 })).toBe(15);
    expect(tauxFctvaProjet(false, { taux_fctva: 10, taux_fctva_bonifie: 15 })).toBe(10);
  });
  it("le taux bonifié de la commune est validé", () => {
    const current = { commune_id: "c1", ...DEFAULT_PARAMETRES };
    expect(validateParametresPatch({ taux_fctva_bonifie: "16,404" }, current)).toEqual({ ok: true, updates: { taux_fctva_bonifie: 16.404 } });
    expect(validateParametresPatch({ taux_fctva_bonifie: 120 }, current).ok).toBe(false);
  });
  it("mêmes taux par défaut que le SQL", () => {
    const sql = readFileSync("supabase/migrations/069_fctva_reforme_2027.sql", "utf8");
    expect(sql).toContain(`coalesce(cs.taux_fctva_bonifie, ${TAUX_FCTVA_BONIFIE})`);
    expect(sql).toContain(`coalesce(cs.taux_fctva, ${TAUX_FCTVA_COURANT})`);
  });
});
