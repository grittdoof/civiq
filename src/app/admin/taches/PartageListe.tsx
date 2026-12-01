"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { FONCTION_LABEL } from "@/lib/profils/fonctions";
import type { PersonneTache } from "@/lib/taches/taches";

// ═══════════════════════════════════════════════════════════════
// Partager sa liste : cocher les personnes qui la verront et pourront
// la modifier (ajouter, cocher, commenter, faire un ticket).
// Seuls les comptes qui ont le module Tâches sont proposés.
// ═══════════════════════════════════════════════════════════════

export default function PartageListe({ candidats, partages, fermer, enregistre }: {
  candidats: PersonneTache[];
  partages: string[];
  fermer: () => void;
  enregistre: (ids: string[]) => void;
}) {
  const [choisis, setChoisis] = useState<string[]>(partages);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  const basculer = (id: string) => setChoisis((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const change = choisis.length !== partages.length || choisis.some((id) => !partages.includes(id));

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    setEnvoi(true); setErreur(null);
    try {
      const res = await fetch("/api/taches/partage", {
        method: "PUT", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile_ids: choisis }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Partage non enregistré");
      enregistre(data.partages);
      fermer();
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Partage non enregistré");
    } finally {
      setEnvoi(false);
    }
  }

  return (
    <form className="td-partage" onSubmit={valider} aria-label="Partager ma liste">
      <h2>Partager ma liste</h2>
      <p className="td-ticket-note">
        Les personnes cochées voient toute votre liste et peuvent ajouter, cocher et commenter des tâches.
        Vous seul pouvez supprimer une tâche ou changer ce partage.
      </p>
      {candidats.length === 0 ? (
        <p className="td-ticket-note">
          Personne d&apos;autre n&apos;a le module Tâches dans votre commune. Demandez à l&apos;administrateur de l&apos;activer pour la personne voulue.
        </p>
      ) : (
        <ul className="td-partage-liste">
          {candidats.map((p) => (
            <li key={p.id}>
              <label>
                <input type="checkbox" checked={choisis.includes(p.id)} onChange={() => basculer(p.id)} />
                <span>{p.nom}</span>
                {p.fonction && FONCTION_LABEL[p.fonction] ? <small>{FONCTION_LABEL[p.fonction]}</small> : null}
              </label>
            </li>
          ))}
        </ul>
      )}
      {erreur && <p role="alert" className="td-erreur-petite">{erreur}</p>}
      <div className="td-ticket-boutons">
        <button type="button" className="civiq-btn civiq-btn-ghost" onClick={fermer}>Annuler</button>
        <button type="submit" className="civiq-btn civiq-btn-default" disabled={!change || envoi}>
          {envoi ? <Loader2 size={15} className="td-tourne-sans-fin" aria-hidden /> : null}
          Enregistrer
        </button>
      </div>
    </form>
  );
}
