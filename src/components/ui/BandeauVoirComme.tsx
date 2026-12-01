"use client";

import { useState } from "react";
import { Eye, X } from "lucide-react";

// Bandeau affiché pendant un aperçu « Voir comme » (lecture seule).

export default function BandeauVoirComme({ nom, fonction }: { nom: string; fonction: string | null }) {
  const [sortie, setSortie] = useState(false);

  async function quitter() {
    setSortie(true);
    await fetch("/api/voir-comme", { method: "DELETE" }).catch(() => null);
    window.location.href = "/admin/tickets/parametres";
  }

  return (
    <div role="status" className="civiq-voir-comme">
      <Eye size={18} aria-hidden style={{ flexShrink: 0 }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <strong>Vous voyez les tickets comme {nom}</strong>
        {fonction && <span> · {fonction}</span>}
        <div style={{ fontSize: 12.5, opacity: 0.85 }}>
          Lecture seule. Les tickets et le menu sont ceux de ce compte ; le reste de l&apos;application reste le vôtre.
        </div>
      </div>
      <button type="button" onClick={quitter} disabled={sortie} className="civiq-voir-comme-quitter">
        <X size={15} aria-hidden /> {sortie ? "Sortie…" : "Quitter l'aperçu"}
      </button>
    </div>
  );
}
