import { describe, expect, it } from "vitest";
import { peutVoirComme } from "@/lib/voir-comme-regle";
import {
  MATRICE_DEFAUT, assignationAutorisee, droitsSurTicket, peutCreer, peutPrendreEnCharge, peutVoirTicket,
  type Spectateur, type TicketPourDroits,
} from "@/lib/tickets/droits";

const C = "commune-1";

describe("qui peut « voir comme »", () => {
  const cible = (o: Partial<{ id: string; role: string; commune_id: string | null }> = {}) =>
    ({ id: "agent", role: "editor", commune_id: C, ...o });

  it("super-admin : tout compte admin ou éditeur, toutes communes", () => {
    const sa = { userId: "sa", role: "super_admin", communeId: null };
    expect(peutVoirComme(sa, cible())).toBe(true);
    expect(peutVoirComme(sa, cible({ commune_id: "autre" }))).toBe(true);
    expect(peutVoirComme(sa, cible({ role: "admin" }))).toBe(true);
  });

  it("administrateur : seulement les comptes de sa commune", () => {
    const admin = { userId: "a", role: "admin", communeId: C };
    expect(peutVoirComme(admin, cible())).toBe(true);
    expect(peutVoirComme(admin, cible({ commune_id: "autre" }))).toBe(false);
    expect(peutVoirComme({ ...admin, communeId: null }, cible({ commune_id: null }))).toBe(false);
  });

  it("jamais un super-admin, un lecteur ou soi-même ; jamais pour un éditeur", () => {
    const sa = { userId: "sa", role: "super_admin", communeId: C };
    expect(peutVoirComme(sa, cible({ role: "super_admin" }))).toBe(false);
    expect(peutVoirComme(sa, cible({ role: "viewer" }))).toBe(false);
    expect(peutVoirComme(sa, cible({ id: "sa" }))).toBe(false);
    expect(peutVoirComme({ userId: "e", role: "editor", communeId: C }, cible())).toBe(false);
  });
});

describe("aperçu : on voit comme la personne, sans pouvoir agir", () => {
  const agent = MATRICE_DEFAUT.find((l) => l.fonction === "agent")!;
  const s: Spectateur = { id: "agent", role: "editor", communeId: C, ligne: agent, services: new Set(["st"]), apercu: true };
  const t: TicketPourDroits = {
    commune_id: C, created_by: "agent", assigne_a: "agent", service_id: "st",
    confidentialite: "standard", assignes: ["agent"], destinataires: [],
  };

  it("même visibilité que la personne", () => {
    expect(peutVoirTicket(t, s)).toBe(true);
    expect(peutVoirTicket({ ...t, created_by: "x", assigne_a: null, assignes: [], service_id: "autre" }, s)).toBe(false);
  });

  it("aucune action, même sur ses propres tickets", () => {
    const d = droitsSurTicket(t, s);
    expect(Object.entries(d).filter(([k, v]) => k !== "voir" && v)).toEqual([]);
    expect(peutCreer(s)).toBe(false);
    expect(peutPrendreEnCharge(t, s)).toBe(false);
    expect(assignationAutorisee(t, s, ["agent"], ["agent", "x"])).toBe(false);
  });

  it("même pour un aperçu d'administrateur", () => {
    expect(peutCreer({ ...s, role: "admin", ligne: MATRICE_DEFAUT[0] })).toBe(false);
  });
});
