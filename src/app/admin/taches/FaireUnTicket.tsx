"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Loader2, Ticket } from "lucide-react";
import { URGENCES, URGENCE_LABELS, type Urgence } from "@/lib/tickets/categories";
import type { Tache } from "@/lib/taches/taches";

// ═══════════════════════════════════════════════════════════════
// Transformer une tâche en ticket d'intervention : confier à un
// service ou à une personne. Le ticket reprend l'objet, l'échéance
// et les commentaires ; la tâche se cochera à sa clôture.
// ═══════════════════════════════════════════════════════════════

interface Options {
  services: Array<{ id: string; nom: string }>;
  personnes: Array<{ id: string; nom: string }>;
  categories: Array<{ id: string; libelle: string }>;
  categorie_defaut: string | null;
}

export default function FaireUnTicket({ tache, fermer, cree }: {
  tache: Tache;
  fermer: () => void;
  cree: (ticket: { id: string; numero: number }) => void;
}) {
  const [options, setOptions] = useState<Options | null>(null);
  const [mode, setMode] = useState<"service" | "personne">("service");
  const [serviceId, setServiceId] = useState("");
  const [personneId, setPersonneId] = useState("");
  const [urgence, setUrgence] = useState<Urgence>("normale");
  const [categorieId, setCategorieId] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [fait, setFait] = useState<{ id: string; numero: number } | null>(null);

  useEffect(() => {
    let actif = true;
    fetch(`/api/taches/${tache.id}/ticket`, { cache: "no-store" })
      .then(async (r) => {
        const data = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(data.error ?? "Chargement impossible");
        return data as Options;
      })
      .then((o) => {
        if (!actif) return;
        setOptions(o);
        setCategorieId(o.categorie_defaut ?? "");
        if (o.services.length === 0) setMode("personne");
      })
      .catch((e) => actif && setErreur(e.message));
    return () => { actif = false; };
  }, [tache.id]);

  const choisi = mode === "service" ? serviceId : personneId;

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    if (!choisi || envoi) return;
    setEnvoi(true); setErreur(null);
    try {
      const res = await fetch(`/api/taches/${tache.id}/ticket`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(mode === "service" ? { service_id: serviceId } : { assignee_id: personneId }),
          urgence,
          categorie_id: categorieId || null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? "Création du ticket impossible");
      setFait(data.ticket);
      cree(data.ticket);
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Création du ticket impossible");
    } finally {
      setEnvoi(false);
    }
  }

  if (fait) {
    return (
      <div className="td-ticket-panneau" role="status">
        <p className="td-ticket-ok">
          <Ticket size={16} aria-hidden /> Ticket n° {fait.numero} créé. La tâche se cochera toute seule quand il sera clôturé.
        </p>
        <div className="td-ticket-boutons">
          <Link href={`/admin/tickets/${fait.id}`} className="civiq-btn civiq-btn-outline">Ouvrir le ticket</Link>
          <button type="button" className="civiq-btn civiq-btn-default" onClick={fermer}>Terminé</button>
        </div>
      </div>
    );
  }

  return (
    <form className="td-ticket-panneau" onSubmit={envoyer} aria-label="Faire un ticket d'intervention">
      <h3>Faire un ticket d&apos;intervention</h3>
      {!options && !erreur && <p className="td-ticket-charge"><Loader2 size={16} className="td-tourne-sans-fin" aria-hidden /> Chargement…</p>}
      {options && (
        <>
          <div className="td-filtres" role="group" aria-label="Confier à">
            <button type="button" aria-pressed={mode === "service"} onClick={() => setMode("service")} disabled={options.services.length === 0}>
              Un service
            </button>
            <button type="button" aria-pressed={mode === "personne"} onClick={() => setMode("personne")}>Une personne</button>
          </div>
          {mode === "service" ? (
            <label className="td-champ">
              <span>Service</span>
              <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} required>
                <option value="">Choisir un service…</option>
                {options.services.map((s) => <option key={s.id} value={s.id}>{s.nom}</option>)}
              </select>
            </label>
          ) : (
            <label className="td-champ">
              <span>Personne</span>
              <select value={personneId} onChange={(e) => setPersonneId(e.target.value)} required>
                <option value="">Choisir une personne…</option>
                {options.personnes.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
              </select>
            </label>
          )}
          <div className="td-detail-grille">
            <label className="td-champ">
              <span>Urgence</span>
              <select value={urgence} onChange={(e) => setUrgence(e.target.value as Urgence)}>
                {URGENCES.map((u) => <option key={u} value={u}>{URGENCE_LABELS[u]}</option>)}
              </select>
            </label>
            <label className="td-champ">
              <span>Catégorie</span>
              <select value={categorieId} onChange={(e) => setCategorieId(e.target.value)}>
                <option value="">Sans catégorie</option>
                {options.categories.map((c) => <option key={c.id} value={c.id}>{c.libelle}</option>)}
              </select>
            </label>
          </div>
          <p className="td-ticket-note">L&apos;objet, l&apos;échéance et les commentaires de la tâche sont repris dans le ticket.</p>
        </>
      )}
      {erreur && <p role="alert" className="td-erreur-petite">{erreur}</p>}
      <div className="td-ticket-boutons">
        <button type="button" className="civiq-btn civiq-btn-ghost" onClick={fermer}>Annuler</button>
        <button type="submit" className="civiq-btn civiq-btn-default" disabled={!options || !choisi || envoi}>
          {envoi ? <Loader2 size={15} className="td-tourne-sans-fin" aria-hidden /> : <Ticket size={15} aria-hidden />}
          Créer le ticket
        </button>
      </div>
    </form>
  );
}
