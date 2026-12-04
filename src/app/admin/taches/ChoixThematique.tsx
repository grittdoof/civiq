"use client";

import { useRef, useState } from "react";
import { Check, Loader2, Tag, X } from "lucide-react";
import { THEMATIQUE_MAX, type Thematique } from "@/lib/taches/taches";

// ═══════════════════════════════════════════════════════════════
// Choix de la thématique d'une tâche, avec « + Nouvelle thématique… »
// qui ouvre un petit champ sur place (pas de fenêtre).
// variante « puce » : dans la saisie rapide ; « champ » : dans le détail.
// ═══════════════════════════════════════════════════════════════

const NOUVELLE = "__nouvelle__";

export default function ChoixThematique({ variante, valeur, thematiques, changer, ajouterThematique }: {
  variante: "puce" | "champ";
  valeur: string | null;
  thematiques: Thematique[];
  changer: (id: string | null) => void;
  ajouterThematique: (nom: string) => Promise<Thematique>;
}) {
  const [creation, setCreation] = useState(false);
  const [nom, setNom] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const champ = useRef<HTMLInputElement>(null);
  const choisie = thematiques.find((t) => t.id === valeur);

  async function creer() {
    const v = nom.trim();
    if (!v || envoi) return;
    setEnvoi(true); setErreur(null);
    try {
      const th = await ajouterThematique(v);
      changer(th.id);
      setCreation(false); setNom("");
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Thématique non enregistrée");
    } finally {
      setEnvoi(false);
    }
  }

  if (creation) {
    return (
      <span className={`td-theme-nouvelle td-theme-nouvelle-${variante}`}>
        <input
          ref={champ} autoFocus value={nom} maxLength={THEMATIQUE_MAX} placeholder="Nom de la thématique"
          aria-label="Nom de la nouvelle thématique" onChange={(e) => setNom(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") { e.preventDefault(); creer(); }
            if (e.key === "Escape") { e.preventDefault(); setCreation(false); setNom(""); }
          }}
        />
        <button type="button" onClick={creer} disabled={!nom.trim() || envoi} aria-label="Créer la thématique">
          {envoi ? <Loader2 size={14} className="td-tourne-sans-fin" aria-hidden /> : <Check size={14} aria-hidden />}
        </button>
        <button type="button" onClick={() => { setCreation(false); setNom(""); setErreur(null); }} aria-label="Annuler">
          <X size={14} aria-hidden />
        </button>
        {erreur && <span role="alert" className="td-erreur-petite">{erreur}</span>}
      </span>
    );
  }

  const select = (
    <select
      value={valeur ?? ""}
      aria-label={variante === "puce" ? "Thématique" : undefined}
      onChange={(e) => {
        if (e.target.value === NOUVELLE) { setCreation(true); return; }
        changer(e.target.value || null);
      }}
    >
      <option value="">{variante === "puce" ? "Thématique…" : "Aucune"}</option>
      {thematiques.map((t) => <option key={t.id} value={t.id}>{t.nom}</option>)}
      <option value={NOUVELLE}>+ Nouvelle thématique…</option>
    </select>
  );

  if (variante === "champ") return select;
  return (
    <label className={`td-puce td-puce-theme${choisie ? ` td-actif td-theme-${choisie.couleur}` : ""}`}>
      <Tag size={14} aria-hidden />
      {select}
    </label>
  );
}
