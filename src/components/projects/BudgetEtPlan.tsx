"use client";

import { useState, type ComponentProps } from "react";
import BudgetEditor from "./BudgetEditor";
import PlanFinancement from "./PlanFinancement";

// ═══════════════════════════════════════════════════════════════
// Onglet Budget : le budget et le plan de financement partagent les
// lignes masquées. Masquer une ligne est une SIMULATION à l'écran :
// rien n'est enregistré, le budget officiel, les fiches et les
// statistiques comptent toujours toutes les lignes.
// ═══════════════════════════════════════════════════════════════

interface Props {
  budget: Omit<ComponentProps<typeof BudgetEditor>, "masquees" | "onMasquees">;
  /** null : pas de plan de financement (événement). */
  plan: Omit<ComponentProps<typeof PlanFinancement>, "masquees"> | null;
}

export default function BudgetEtPlan({ budget, plan }: Props) {
  const [masquees, setMasquees] = useState<ReadonlySet<string>>(new Set());
  return (
    <>
      <BudgetEditor {...budget} masquees={masquees} onMasquees={setMasquees} />
      {plan && <PlanFinancement {...plan} masquees={masquees} />}
    </>
  );
}
