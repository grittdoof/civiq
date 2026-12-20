"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CalendarRange, Loader2, Plus, X } from "lucide-react";
import {
  parsePlanning,
  estDateSeanceValide,
  normaliserHeure,
  type LignePlanningErreur,
} from "@/lib/projects/planning";

interface Props {
  commissionId: string;
  /** Nom affiché dans le titre du dialogue */
  commissionNom: string;
}

function defaultYear(): number {
  const now = new Date();
  // À partir d'octobre, on prépare l'année suivante.
  return now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear();
}

export default function PlanningDatesDialog({ commissionId, commissionNom }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [annee, setAnnee] = useState(defaultYear());
  const [heure, setHeure] = useState("18:30");
  const [lieu, setLieu] = useState("");
  const [colle, setColle] = useState("");
  /** Dates confirmées, au format datetime-local « YYYY-MM-DDTHH:MM ». */
  const [rows, setRows] = useState<string[]>([]);
  const [erreurs, setErreurs] = useState<LignePlanningErreur[]>([]);
  const [loading, setLoading] = useState(false);
  const [resultat, setResultat] = useState<{ created: number; skipped: number } | null>(null);
  const [erreurEnvoi, setErreurEnvoi] = useState<string | null>(null);

  function analyser() {
    const h = normaliserHeure(heure) ?? "18:30";
    const { dates, erreurs: errs } = parsePlanning(colle, annee, h);
    // Fusionne avec les lignes déjà présentes (dédoublonnage par valeur).
    setRows((prev) => Array.from(new Set([...prev, ...dates.map((d) => d.iso)])));
    setErreurs(errs);
    setColle("");
  }

  function majRow(i: number, val: string) {
    setRows((prev) => prev.map((r, idx) => (idx === i ? val : r)));
  }
  function retirerRow(i: number) {
    setRows((prev) => prev.filter((_, idx) => idx !== i));
  }
  function ajouterRow() {
    const h = normaliserHeure(heure) ?? "18:30";
    setRows((prev) => [...prev, `${annee}-01-01T${h}`]);
  }

  const valides = Array.from(new Set(rows.filter(estDateSeanceValide)));

  async function enregistrer() {
    if (valides.length === 0) return;
    setLoading(true);
    setErreurEnvoi(null);
    const res = await fetch(`/api/commissions/${commissionId}/sessions/batch`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ dates: valides, lieu: lieu.trim() || null }),
    });
    setLoading(false);
    const data = await res.json().catch(() => ({}));
    if (res.ok) {
      setResultat({ created: data.created ?? 0, skipped: data.skipped ?? 0 });
      setRows([]); setColle(""); setErreurs([]);
      router.refresh();
    } else {
      setErreurEnvoi(data.error ?? "Erreur à l'enregistrement.");
    }
  }

  function fermer() {
    if (loading) return;
    setOpen(false);
    setResultat(null);
    setErreurEnvoi(null);
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="civiq-btn civiq-btn-secondary">
        <CalendarRange size={14} /> Programmer plusieurs dates
      </button>

      {open && (
        <div className="pj-modal-backdrop" onClick={fermer}>
          <div className="pj-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 640 }}>
            <h3 className="pj-modal-title">Programmer les dates — {commissionNom}</h3>
            <div className="pj-modal-body">
              {resultat ? (
                <div className="pj-planning-summary" role="status">
                  <p style={{ marginTop: 0 }}>
                    <strong>{resultat.created}</strong> séance{resultat.created > 1 ? "s" : ""} programmée
                    {resultat.created > 1 ? "s" : ""}.
                    {resultat.skipped > 0 && ` ${resultat.skipped} date${resultat.skipped > 1 ? "s" : ""} déjà présente${resultat.skipped > 1 ? "s" : ""}, ignorée${resultat.skipped > 1 ? "s" : ""}.`}
                  </p>
                  <p>
                    Les séances apparaissent dans « Prochaines séances » et au calendrier. L&apos;ordre du jour
                    et la convocation se préparent ensuite séance par séance.
                  </p>
                </div>
              ) : (
                <>
                  <p className="pj-table-sub" style={{ marginTop: 0 }}>
                    Créez d&apos;un coup toutes les dates prévisionnelles de l&apos;année (sans ordre du jour).
                    Collez votre planning ci-dessous ou ajoutez les dates à la main.
                  </p>

                  <div className="pj-planning-grid">
                    <div>
                      <label className="civiq-field-label">Année</label>
                      <input
                        type="number"
                        className="pj-input"
                        value={annee}
                        min={2024}
                        max={2100}
                        onChange={(e) => setAnnee(Number(e.target.value) || defaultYear())}
                      />
                    </div>
                    <div>
                      <label className="civiq-field-label">Heure par défaut</label>
                      <input
                        type="text"
                        className="pj-input"
                        value={heure}
                        placeholder="18:30"
                        onChange={(e) => setHeure(e.target.value)}
                      />
                    </div>
                  </div>

                  <label className="civiq-field-label">Lieu (appliqué à toutes les dates, facultatif)</label>
                  <input
                    type="text"
                    className="pj-input"
                    value={lieu}
                    placeholder="ex : Salle du conseil, mairie"
                    onChange={(e) => setLieu(e.target.value)}
                  />

                  <label className="civiq-field-label">Coller le planning (une date par ligne)</label>
                  <textarea
                    rows={4}
                    className="pj-input"
                    value={colle}
                    placeholder={"3 février à 18h30\n19 mars à 18h30\n18 mai à 18h30"}
                    onChange={(e) => setColle(e.target.value)}
                  />
                  <div style={{ marginTop: 6 }}>
                    <button type="button" className="civiq-btn civiq-btn-ghost" onClick={analyser} disabled={!colle.trim()}>
                      Analyser le texte
                    </button>
                  </div>

                  {erreurs.length > 0 && (
                    <div className="pj-planning-errors">
                      {erreurs.length} ligne{erreurs.length > 1 ? "s" : ""} non reconnue{erreurs.length > 1 ? "s" : ""} :
                      <ul>
                        {erreurs.map((e, i) => (
                          <li key={i}>« {e.source} » — {e.raison}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {rows.length > 0 && (
                    <>
                      <label className="civiq-field-label" style={{ marginTop: 12 }}>
                        Dates à programmer ({valides.length})
                      </label>
                      <div className="pj-planning-rows">
                        {rows.map((r, i) => (
                          <div className="pj-planning-row" key={i}>
                            <input
                              type="datetime-local"
                              className="pj-input"
                              value={r}
                              onChange={(e) => majRow(i, e.target.value)}
                            />
                            <button
                              type="button"
                              className="pj-planning-row-remove"
                              onClick={() => retirerRow(i)}
                              aria-label="Retirer cette date"
                            >
                              <X size={16} />
                            </button>
                          </div>
                        ))}
                      </div>
                    </>
                  )}

                  <div style={{ marginTop: 10 }}>
                    <button type="button" className="civiq-btn civiq-btn-ghost" onClick={ajouterRow}>
                      <Plus size={14} /> Ajouter une date
                    </button>
                  </div>

                  {erreurEnvoi && <div className="pj-planning-errors" style={{ marginTop: 10 }}>{erreurEnvoi}</div>}
                </>
              )}
            </div>
            <div className="pj-modal-footer">
              <button type="button" onClick={fermer} className="civiq-btn civiq-btn-ghost" disabled={loading}>
                {resultat ? "Fermer" : "Annuler"}
              </button>
              {!resultat && (
                <button
                  type="button"
                  onClick={enregistrer}
                  disabled={loading || valides.length === 0}
                  className="civiq-btn civiq-btn-default"
                >
                  {loading ? <Loader2 className="spin" size={14} /> : null}
                  Programmer {valides.length > 0 ? `${valides.length} date${valides.length > 1 ? "s" : ""}` : "les dates"}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
