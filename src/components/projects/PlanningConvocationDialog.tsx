"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Send, Loader2, CalendarCheck } from "lucide-react";

interface Props {
  commissionId: string;
  commissionNom: string;
}

interface Recipient {
  member_id: string;
  name: string;
  email: string | null;
  isExternal: boolean;
  suppleant: boolean;
}
interface SessionRow { id: string; date_seance: string; lieu: string | null; }

interface Apercu {
  sessions: SessionRow[];
  recipients: Recipient[];
  sent_at: string | null;
  convoquer_suppleants: boolean;
}

interface Resultat {
  sent: { name: string; email: string }[];
  failed: { name: string; email: string }[];
  skipped: { name: string; reason: string }[];
  sessionsCount: number;
  emailConfigured: boolean;
  copie?: { emails: string[]; sent: boolean };
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleString("fr-FR", {
    weekday: "long", day: "numeric", month: "long", year: "numeric",
    hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  });
}

export default function PlanningConvocationDialog({ commissionId, commissionNom }: Props) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [chargement, setChargement] = useState(false);
  const [apercu, setApercu] = useState<Apercu | null>(null);
  const [selection, setSelection] = useState<Set<string>>(new Set());
  const [envoiEnCours, setEnvoiEnCours] = useState(false);
  const [resultat, setResultat] = useState<Resultat | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  async function ouvrir() {
    setOpen(true);
    setResultat(null);
    setErreur(null);
    setChargement(true);
    try {
      const res = await fetch(`/api/commissions/${commissionId}/planning`);
      const data = await res.json();
      if (!res.ok) { setErreur(data.error ?? "Erreur de chargement."); return; }
      const a = data as Apercu;
      setApercu(a);
      // Présélection : membres avec email, suppléants selon le réglage.
      const def = new Set(
        a.recipients
          .filter((r) => r.email && (!r.suppleant || a.convoquer_suppleants))
          .map((r) => r.member_id),
      );
      setSelection(def);
    } catch {
      setErreur("Erreur de chargement.");
    } finally {
      setChargement(false);
    }
  }

  function toggle(id: string) {
    setSelection((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  async function envoyer() {
    if (!apercu || selection.size === 0) return;
    setEnvoiEnCours(true);
    setErreur(null);
    try {
      const res = await fetch(`/api/commissions/${commissionId}/planning`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ member_ids: Array.from(selection) }),
      });
      const data = await res.json();
      if (!res.ok) { setErreur(data.error ?? "Erreur à l'envoi."); return; }
      setResultat(data.result as Resultat);
      router.refresh();
    } catch {
      setErreur("Erreur à l'envoi.");
    } finally {
      setEnvoiEnCours(false);
    }
  }

  function fermer() {
    if (envoiEnCours) return;
    setOpen(false);
    setApercu(null);
    setResultat(null);
    setErreur(null);
  }

  const sansEmail = apercu?.recipients.filter((r) => !r.email) ?? [];

  return (
    <>
      <button type="button" onClick={ouvrir} className="civiq-btn civiq-btn-secondary">
        <CalendarCheck size={14} /> Envoyer les dates aux membres
      </button>

      {open && (
        <div className="pj-modal-backdrop" onClick={fermer}>
          <div className="pj-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 620 }}>
            <h3 className="pj-modal-title">Dates prévisionnelles — {commissionNom}</h3>
            <div className="pj-modal-body">
              {chargement ? (
                <p className="pj-table-sub"><Loader2 className="spin" size={14} /> Chargement…</p>
              ) : erreur && !apercu ? (
                <div className="pj-planning-errors">{erreur}</div>
              ) : resultat ? (
                <div className="pj-planning-summary" role="status">
                  <p style={{ marginTop: 0 }}>
                    <strong>{resultat.sent.length}</strong> membre{resultat.sent.length > 1 ? "s" : ""} prévenu
                    {resultat.sent.length > 1 ? "s" : ""} ({resultat.sessionsCount} date{resultat.sessionsCount > 1 ? "s" : ""}).
                  </p>
                  {resultat.copie?.sent && <p>Copie envoyée au secrétariat.</p>}
                  {resultat.failed.length > 0 && (
                    <p style={{ color: "var(--destructive)" }}>
                      Échec pour : {resultat.failed.map((f) => f.name).join(", ")}.
                    </p>
                  )}
                  {resultat.skipped.length > 0 && (
                    <p>Sans email (non prévenus) : {resultat.skipped.map((s) => (s as { name: string }).name).join(", ")}.</p>
                  )}
                  {!resultat.emailConfigured && (
                    <p style={{ color: "var(--warning)" }}>
                      L&apos;envoi d&apos;emails n&apos;est pas configuré sur ce site : aucun message n&apos;est parti.
                    </p>
                  )}
                </div>
              ) : apercu && apercu.sessions.length === 0 ? (
                <div className="pj-planning-errors">
                  Aucune date à venir. Programmez d&apos;abord les dates (« Programmer plusieurs dates »).
                </div>
              ) : apercu ? (
                <>
                  <p className="pj-table-sub" style={{ marginTop: 0 }}>
                    Un email récapitulant toutes les dates à venir, avec un fichier agenda joint pour les
                    ajouter d&apos;un coup. Sans ordre du jour : c&apos;est un rappel pour bloquer l&apos;agenda.
                  </p>
                  {apercu.sent_at && (
                    <p className="pj-planning-summary">
                      Dernier envoi le {new Date(apercu.sent_at).toLocaleDateString("fr-FR")}.
                    </p>
                  )}

                  <label className="civiq-field-label">Dates envoyées ({apercu.sessions.length})</label>
                  <div className="pj-planning-rows" style={{ maxHeight: 160, overflowY: "auto" }}>
                    {apercu.sessions.map((s) => (
                      <div key={s.id} className="pj-table-sub" style={{ paddingLeft: 2 }}>
                        • {formatDate(s.date_seance)}{s.lieu ? ` — ${s.lieu}` : ""}
                      </div>
                    ))}
                  </div>

                  <label className="civiq-field-label" style={{ marginTop: 14 }}>
                    Destinataires ({selection.size})
                  </label>
                  <div className="pj-planning-rows" style={{ maxHeight: 220, overflowY: "auto" }}>
                    {apercu.recipients.filter((r) => r.email).map((r) => (
                      <label key={r.member_id} className="pj-planning-row" style={{ cursor: "pointer", gap: 10 }}>
                        <input
                          type="checkbox"
                          checked={selection.has(r.member_id)}
                          onChange={() => toggle(r.member_id)}
                        />
                        <span style={{ flex: 1 }}>
                          {r.name}
                          {r.suppleant && <span className="civiq-badge civiq-badge-muted" style={{ marginLeft: 6 }}>Suppléant</span>}
                          <br />
                          <span className="pj-table-sub">{r.email}</span>
                        </span>
                      </label>
                    ))}
                  </div>

                  {sansEmail.length > 0 && (
                    <div className="pj-planning-errors" style={{ marginTop: 10 }}>
                      Sans adresse email (ne recevront pas les dates) : {sansEmail.map((r) => r.name).join(", ")}.
                    </div>
                  )}

                  {erreur && <div className="pj-planning-errors" style={{ marginTop: 10 }}>{erreur}</div>}
                </>
              ) : null}
            </div>
            <div className="pj-modal-footer">
              <button type="button" onClick={fermer} className="civiq-btn civiq-btn-ghost" disabled={envoiEnCours}>
                {resultat ? "Fermer" : "Annuler"}
              </button>
              {apercu && !resultat && apercu.sessions.length > 0 && (
                <button
                  type="button"
                  onClick={envoyer}
                  disabled={envoiEnCours || selection.size === 0}
                  className="civiq-btn civiq-btn-default"
                >
                  {envoiEnCours ? <Loader2 className="spin" size={14} /> : <Send size={14} />}
                  Envoyer à {selection.size} membre{selection.size > 1 ? "s" : ""}
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
}
