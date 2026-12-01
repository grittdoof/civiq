"use client";

import { useState } from "react";
import { Eye } from "lucide-react";

// Lancement de l'aperçu « Voir comme » : liste de comptes (paramètres
// des tickets) ou bouton unique (fiche commune du super-admin).

async function demarrer(profileId: string): Promise<string | null> {
  const res = await fetch("/api/voir-comme", {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ profileId }),
  }).catch(() => null);
  if (!res) return "Connexion impossible.";
  if (!res.ok) {
    const j = await res.json().catch(() => null);
    return j?.error ?? "Aperçu impossible.";
  }
  window.location.href = "/admin/accueil";
  return null;
}

export function VoirCommeBouton({ profileId, nom }: { profileId: string; nom: string }) {
  const [etat, setEtat] = useState<"repos" | "envoi">("repos");
  const [erreur, setErreur] = useState<string | null>(null);
  return (
    <span style={{ display: "inline-flex", flexDirection: "column", gap: 2 }}>
      <button
        type="button"
        className="civiq-btn civiq-btn-secondary"
        style={{ padding: "5px 10px", fontSize: 12.5, display: "inline-flex", alignItems: "center", gap: 5 }}
        disabled={etat === "envoi"}
        aria-label={`Voir les tickets comme ${nom}`}
        onClick={async () => {
          setEtat("envoi"); setErreur(null);
          const e = await demarrer(profileId);
          if (e) { setErreur(e); setEtat("repos"); }
        }}
      >
        <Eye size={14} aria-hidden /> {etat === "envoi" ? "Ouverture…" : "Voir comme"}
      </button>
      {erreur && <span role="alert" style={{ fontSize: 12, color: "var(--destructive)" }}>{erreur}</span>}
    </span>
  );
}

export function VoirCommeListe({ personnes }: {
  personnes: Array<{ id: string; full_name: string | null; fonction: string | null }>;
}) {
  if (personnes.length === 0) {
    return <p style={{ fontSize: 13.5, color: "var(--fg-muted)", margin: 0 }}>Aucun autre compte dans la commune.</p>;
  }
  return (
    <ul style={{ listStyle: "none", margin: 0, padding: 0, border: "1px solid var(--border)", borderRadius: "var(--radius-sm)" }}>
      {personnes.map((p, i) => (
        <li key={p.id} style={{
          display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, padding: "10px 14px",
          borderTop: i === 0 ? "none" : "1px solid var(--border)",
        }}>
          <span style={{ minWidth: 0 }}>
            <span style={{ fontWeight: 600, fontSize: 14 }}>{p.full_name || "Sans nom"}</span>
            {p.fonction && <span style={{ fontSize: 13, color: "var(--fg-muted)" }}> · {p.fonction}</span>}
          </span>
          <VoirCommeBouton profileId={p.id} nom={p.full_name || "ce compte"} />
        </li>
      ))}
    </ul>
  );
}
