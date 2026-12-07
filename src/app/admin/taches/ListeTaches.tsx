"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { CalendarDays, ChevronDown, Landmark, ChevronsLeft, ChevronsRight, Flame, Loader2, Lock, MessageSquare, Plus, Ticket, Trash2, User, Users, X } from "lucide-react";
import { createClient } from "@/lib/supabase-browser";
import {
  RACCOURCIS, auteurExterne, aujourdhuiParis, dateRaccourci, libelleEcheance, nomCourt, organiser, sectionDe,
  type CommentaireTache, type DonneesTaches, type OptionsOrganiser, type Tache, type Thematique,
} from "@/lib/taches/taches";
import ChoixThematique from "./ChoixThematique";
import FaireUnTicket from "./FaireUnTicket";
import PartageListe from "./PartageListe";

// ═══════════════════════════════════════════════════════════════
// Une colonne = une liste de tâches (la sienne, privée, ou une liste
// partagée avec soi) : saisie en une ligne, case à cocher qui raye,
// détail dépliable (objet, échéance, « pour », thématique, urgent,
// commentaires, passerelle vers un ticket). Le propriétaire partage sa
// liste en entier ; mise à jour en direct quand une autre personne la
// modifie. Filtres et classement viennent du tableau (TableauTaches).
// ═══════════════════════════════════════════════════════════════

const DATE_HEURE = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

async function appel<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "Content-Type": "application/json" }, cache: "no-store" });
  const data = await res.json().catch(() => ({ error: res.status === 413 ? "Texte trop long" : "Réponse illisible" }));
  if (!res.ok) throw new Error((data as { error?: string }).error ?? "Erreur");
  return data as T;
}

export interface SaisieTache {
  objet: string; echeance: string | null; pour_id: string | null; thematique_id: string | null; urgent: boolean;
}

export default function ListeTaches({
  initial, options, thematiques, ajouterThematique, active, retiree,
  sectionsRepliees, basculerSection, repliee, basculerRepli,
}: {
  initial: DonneesTaches;
  options: Pick<OptionsOrganiser, "filtre" | "thematique" | "classement">;
  thematiques: Thematique[];
  ajouterThematique: (nom: string) => Promise<Thematique>;
  /** Colonne affichée sur mobile (sur grand écran, toutes les colonnes le sont). */
  active: boolean;
  /** La liste n'est plus partagée avec moi. */
  retiree: () => void;
  /** Codes des sections repliées (classement en cours). */
  sectionsRepliees: Set<string>;
  basculerSection: (code: string) => void;
  /** Colonne réduite à une barre (grand écran uniquement). */
  repliee: boolean;
  /** null : une seule liste, pas de repli de colonne. */
  basculerRepli: (() => void) | null;
}) {
  const [donnees, setDonnees] = useState(initial);
  const [partageOuvert, setPartageOuvert] = useState(false);
  const [ouverte, setOuverte] = useState<string | null>(null);
  const [voirFaites, setVoirFaites] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  // Tâches cochées à l'instant : rayées sur place un court moment avant de descendre.
  const [surPlace, setSurPlace] = useState<Set<string>>(new Set());
  const [ticketPour, setTicketPour] = useState<Tache | null>(null);
  const aujourdhui = aujourdhuiParis();

  const { liste, taches, commentaires, personnes, membres, partages, tickets, moi, ticketsActif } = donnees;
  const { filtre = "toutes", thematique = null, classement = "echeance" } = options;
  const partagee = membres.length > 1;
  const nomDe = useCallback(
    (id: string | null) => (id ? nomCourt(personnes.find((p) => p.id === id)?.nom) : "?"), [personnes]);

  // ─── Rechargement (temps réel, retour sur l'onglet) ───
  const recharger = useCallback(async () => {
    const res = await fetch(`/api/taches?liste=${liste.id}`, { cache: "no-store" }).catch(() => null);
    if (!res) return; // hors ligne : on garde l'affichage
    if (res.status === 404) { retiree(); return; } // partage retiré
    if (res.ok) setDonnees(await res.json());
  }, [liste.id, retiree]);
  const minuteur = useRef<ReturnType<typeof setTimeout> | null>(null);
  const rechargerBientot = useCallback(() => {
    if (minuteur.current) clearTimeout(minuteur.current);
    minuteur.current = setTimeout(recharger, 400);
  }, [recharger]);

  useEffect(() => {
    const supabase = createClient();
    const canal = supabase.channel(`taches-${liste.id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "taches", filter: `liste_id=eq.${liste.id}` }, rechargerBientot)
      .on("postgres_changes", { event: "*", schema: "public", table: "tache_commentaires" }, rechargerBientot)
      .on("postgres_changes", { event: "*", schema: "public", table: "tache_liste_partages", filter: `liste_id=eq.${liste.id}` }, rechargerBientot)
      .subscribe();
    const auRetour = () => { if (document.visibilityState === "visible") rechargerBientot(); };
    document.addEventListener("visibilitychange", auRetour);
    window.addEventListener("online", rechargerBientot);
    return () => {
      supabase.removeChannel(canal);
      document.removeEventListener("visibilitychange", auRetour);
      window.removeEventListener("online", rechargerBientot);
    };
  }, [liste.id, rechargerBientot]);

  // ─── Mises à jour locales ───
  const remplacer = (t: Tache) => setDonnees((d) => ({ ...d, taches: d.taches.map((x) => (x.id === t.id ? t : x)) }));

  async function modifier(t: Tache, champs: Record<string, unknown>) {
    setErreur(null);
    const avant = t;
    remplacer({ ...t, ...champs } as Tache);
    try {
      const { tache } = await appel<{ tache: Tache }>(`/api/taches/${t.id}`, { method: "PATCH", body: JSON.stringify(champs) });
      remplacer(tache);
    } catch (e) {
      remplacer(avant);
      setErreur(e instanceof Error ? e.message : "Modification impossible");
    }
  }

  async function cocher(t: Tache, fait: boolean) {
    setErreur(null);
    const avant = t;
    remplacer({ ...t, fait_at: fait ? new Date().toISOString() : null, fait_par: fait ? moi : null, fait_auto: false });
    if (fait) {
      setSurPlace((s) => new Set(s).add(t.id));
      setTimeout(() => setSurPlace((s) => { const n = new Set(s); n.delete(t.id); return n; }), 900);
    }
    try {
      const { tache } = await appel<{ tache: Tache }>(`/api/taches/${t.id}`, { method: "PATCH", body: JSON.stringify({ fait }) });
      remplacer(tache);
    } catch (e) {
      remplacer(avant);
      setErreur(e instanceof Error ? e.message : "Modification impossible");
    }
  }

  async function supprimer(t: Tache) {
    if (!window.confirm(`Supprimer la tâche « ${t.objet} » ?`)) return;
    setErreur(null);
    setDonnees((d) => ({ ...d, taches: d.taches.filter((x) => x.id !== t.id) }));
    setOuverte(null);
    try {
      await appel(`/api/taches/${t.id}`, { method: "DELETE" });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Suppression impossible");
      recharger();
    }
  }

  async function ajouter(saisie: SaisieTache) {
    setErreur(null);
    const provisoire: Tache = {
      id: `tmp-${Date.now()}`, liste_id: liste.id, ...saisie, fait_at: null, fait_par: null, fait_auto: false,
      ticket_id: null, created_by: moi, created_at: new Date().toISOString(),
    };
    setDonnees((d) => ({ ...d, taches: [...d.taches, provisoire] }));
    try {
      const { tache } = await appel<{ tache: Tache }>("/api/taches", { method: "POST", body: JSON.stringify({ ...saisie, liste_id: liste.id }) });
      setDonnees((d) => ({ ...d, taches: d.taches.map((x) => (x.id === provisoire.id ? tache : x)) }));
      return true;
    } catch (e) {
      setDonnees((d) => ({ ...d, taches: d.taches.filter((x) => x.id !== provisoire.id) }));
      setErreur(e instanceof Error ? e.message : "Tâche non enregistrée");
      return false;
    }
  }

  async function commenter(t: Tache, contenu: string) {
    const { commentaire } = await appel<{ commentaire: CommentaireTache }>(
      `/api/taches/${t.id}/commentaires`, { method: "POST", body: JSON.stringify({ contenu }) });
    setDonnees((d) => ({ ...d, commentaires: [...d.commentaires, commentaire] }));
  }

  async function retirerCommentaire(c: CommentaireTache) {
    setDonnees((d) => ({ ...d, commentaires: d.commentaires.filter((x) => x.id !== c.id) }));
    try {
      await appel(`/api/taches/${c.tache_id}/commentaires/${c.id}`, { method: "DELETE" });
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "Suppression impossible");
      recharger();
    }
  }

  // ─── Organisation ───
  const { sections, faites } = useMemo(() => {
    const pourTri = taches.map((t) => (surPlace.has(t.id) ? { ...t, fait_at: null } : t));
    const res = organiser(pourTri, aujourdhui, { filtre, moi, thematique, classement, thematiques });
    const parId = new Map(taches.map((t) => [t.id, t]));
    return {
      sections: res.sections.map((s) => ({ ...s, taches: s.taches.map((t) => parId.get(t.id)!) })),
      faites: res.faites,
    };
  }, [taches, surPlace, aujourdhui, filtre, moi, thematique, classement, thematiques]);

  const aFaire = taches.filter((t) => !t.fait_at).length;
  const urgentes = taches.filter((t) => !t.fait_at && t.urgent).length;
  const filtree = filtre === "pour_moi" || !!thematique;

  const ligne = (t: Tache, afficherTheme = classement !== "thematique") => (
    <LigneTache
      key={t.id}
      tache={t}
      auteur={auteurExterne(t, liste.proprietaire_id, personnes)}
      aujourdhui={aujourdhui}
      ouverte={ouverte === t.id}
      basculer={() => setOuverte((o) => (o === t.id ? null : t.id))}
      cocher={(f) => cocher(t, f)}
      modifier={(c) => modifier(t, c)}
      supprimer={liste.a_moi ? () => supprimer(t) : null}
      commenter={(txt) => commenter(t, txt)}
      retirerCommentaire={retirerCommentaire}
      commentaires={commentaires.filter((c) => c.tache_id === t.id)}
      ticket={tickets.find((x) => x.id === t.ticket_id) ?? null}
      ticketsActif={ticketsActif}
      faireUnTicket={() => setTicketPour(t)}
      ticketOuvert={ticketPour?.id === t.id}
      fermerTicket={() => setTicketPour(null)}
      ticketCree={(ticket) => setDonnees((d) => ({
        ...d,
        taches: d.taches.map((x) => (x.id === t.id ? { ...x, ticket_id: ticket.id } : x)),
        tickets: [...d.tickets, { id: ticket.id, numero: ticket.numero, statut: "nouveau" }],
      }))}
      personnes={personnes.filter((p) => membres.includes(p.id))}
      moi={moi}
      nomDe={nomDe}
      thematiques={thematiques}
      afficherTheme={afficherTheme}
      ajouterThematique={ajouterThematique}
    />
  );

  return (
    <section className={`td-colonne${active ? " td-colonne-active" : ""}${repliee ? " td-colonne-repliee" : ""}`}
      aria-labelledby={`td-l-${liste.id}`}>
      {basculerRepli && (
        <button type="button" className="td-colonne-barre" onClick={basculerRepli} aria-expanded={false}
          title={`Ouvrir ${liste.nom}`}>
          <ChevronsRight size={18} aria-hidden />
          <span className="td-colonne-barre-nom">{liste.nom}</span>
          <span className="td-colonne-compte">{aFaire}<span className="td-sr"> à faire</span></span>
          {urgentes > 0 && <span className="td-colonne-urgentes"><Flame size={12} aria-hidden />{urgentes}<span className="td-sr"> urgente{urgentes > 1 ? "s" : ""}</span></span>}
          <span className="td-sr">, ouvrir la liste</span>
        </button>
      )}
      <div className="td-colonne-contenu">
      <header className="td-colonne-tete">
        <div className="td-colonne-titre">
          <h2 id={`td-l-${liste.id}`}>
            {liste.nom}
            {aFaire > 0 && <span className="td-colonne-compte"><span className="td-sr">, </span>{aFaire}<span className="td-sr"> à faire</span></span>}
            {urgentes > 0 && <span className="td-colonne-urgentes"><span className="td-sr">, </span><Flame size={12} aria-hidden />{urgentes} urgente{urgentes > 1 ? "s" : ""}</span>}
          </h2>
          {basculerRepli && (
            <button type="button" className="td-replier" onClick={basculerRepli} aria-expanded={true}
              aria-label={`Replier ${liste.nom}`} title="Replier la liste">
              <ChevronsLeft size={18} aria-hidden />
            </button>
          )}
        </div>
        <div className="td-bandeau-liste">
          {liste.a_moi ? (
            partages.length === 0 ? (
              <span><Lock size={14} aria-hidden /> Privée : vous seul la voyez</span>
            ) : (
              <span><Users size={14} aria-hidden /> Partagée avec {partages.map(nomDe).join(", ")}</span>
            )
          ) : (
            <span><Users size={14} aria-hidden /> Partagée avec vous</span>
          )}
          {liste.a_moi && !partageOuvert && (
            <button type="button" className="civiq-btn civiq-btn-outline civiq-btn-sm" onClick={() => setPartageOuvert(true)}>
              <Users size={14} aria-hidden /> {partages.length === 0 ? "Partager" : "Modifier le partage"}
            </button>
          )}
        </div>
      </header>

      {partageOuvert && (
        <PartageListe
          candidats={donnees.candidatsPartage}
          partages={partages}
          fermer={() => setPartageOuvert(false)}
          enregistre={(ids) => setDonnees((d) => ({ ...d, partages: ids, membres: [moi, ...ids] }))}
        />
      )}

      <Saisie
        personnes={personnes.filter((p) => membres.includes(p.id))}
        moi={moi}
        aujourdhui={aujourdhui}
        ajouter={ajouter}
        thematiques={thematiques}
        thematiqueParDefaut={thematique && thematique !== "aucune" ? thematique : null}
        ajouterThematique={ajouterThematique}
      />

      {erreur && (
        <p role="alert" className="td-erreur">
          {erreur}
          <button type="button" onClick={() => setErreur(null)} aria-label="Fermer le message"><X size={14} /></button>
        </p>
      )}

      {sections.length === 0 ? (
        <p className="td-vide">
          {filtree ? "Aucune tâche avec ces filtres." : "Rien à faire pour l'instant. Ajoutez une tâche ci-dessus."}
        </p>
      ) : (
        sections.map((s) => {
          const ouverteSection = !sectionsRepliees.has(s.code);
          const nbUrgentes = s.taches.filter((t) => t.urgent && !t.fait_at).length;
          return (
            <section key={s.code} className={`td-section${s.code === "retard" || s.code === "urgent" ? " td-section-retard" : ""}`}>
              <h3>
                <button type="button" className="td-section-bouton" aria-expanded={ouverteSection}
                  aria-controls={`td-s-${liste.id}-${s.code}`} onClick={() => basculerSection(s.code)}>
                  <ChevronDown size={16} className={ouverteSection ? "td-tourne" : ""} aria-hidden />
                  {s.couleur && <i className={`td-pastille td-theme-${s.couleur}`} aria-hidden />}
                  {s.libelle} <span>{s.taches.length}</span>
                  {s.code === "urgent" && <Flame size={14} aria-hidden />}
                  {!ouverteSection && nbUrgentes > 0 && s.code !== "urgent" && (
                    <em className="td-section-urgentes"><Flame size={11} aria-hidden />{nbUrgentes}<span className="td-sr"> urgente{nbUrgentes > 1 ? "s" : ""}</span></em>
                  )}
                </button>
              </h3>
              {ouverteSection && <ul className="td-liste" id={`td-s-${liste.id}-${s.code}`}>{s.taches.map((t) => ligne(t, s.code === "urgent" || classement !== "thematique"))}</ul>}
            </section>
          );
        })
      )}

      {faites.length > 0 && (
        <section className="td-section td-faites">
          <button type="button" className="td-faites-bouton" aria-expanded={voirFaites} onClick={() => setVoirFaites((v) => !v)}>
            <ChevronDown size={16} className={voirFaites ? "td-tourne" : ""} aria-hidden />
            Terminées <span>{faites.length}</span>
          </button>
          {voirFaites && <ul className="td-liste">{faites.map((t) => ligne(t))}</ul>}
        </section>
      )}
      </div>
    </section>
  );
}

// ═══════════════════════════════════════════════════════════════
// Saisie rapide : objet + Entrée ; date et « pour » facultatifs.
// ═══════════════════════════════════════════════════════════════

function Saisie({ personnes, moi, aujourdhui, ajouter, thematiques, thematiqueParDefaut, ajouterThematique }: {
  personnes: DonneesTaches["personnes"]; moi: string; aujourdhui: string;
  ajouter: (s: SaisieTache) => Promise<boolean>;
  thematiques: Thematique[];
  thematiqueParDefaut: string | null;
  ajouterThematique: (nom: string) => Promise<Thematique>;
}) {
  const [objet, setObjet] = useState("");
  const [echeance, setEcheance] = useState<string | null>(null);
  const [pour, setPour] = useState<string>("");
  const [theme, setTheme] = useState<string | null>(thematiqueParDefaut);
  const [urgent, setUrgent] = useState(false);
  // Le filtre « thématique » du tableau devient la thématique proposée.
  useEffect(() => setTheme(thematiqueParDefaut), [thematiqueParDefaut]);
  const champ = useRef<HTMLInputElement>(null);

  async function valider(e: React.FormEvent) {
    e.preventDefault();
    const texte = objet.trim();
    if (!texte) return;
    setObjet("");
    const ok = await ajouter({ objet: texte, echeance, pour_id: pour || null, thematique_id: theme, urgent });
    if (ok) { setEcheance(null); setPour(""); setUrgent(false); setTheme(thematiqueParDefaut); } else setObjet(texte);
    champ.current?.focus();
  }

  const autres = personnes.filter((p) => p.id !== moi);

  return (
    <form className="td-saisie" onSubmit={valider}>
      <div className="td-saisie-ligne">
        <Plus size={20} aria-hidden className="td-saisie-plus" />
        <input
          ref={champ}
          value={objet}
          onChange={(e) => setObjet(e.target.value)}
          placeholder="Ajouter une tâche…"
          aria-label="Nouvelle tâche"
          maxLength={300}
          enterKeyHint="done"
          autoComplete="off"
        />
        <button type="submit" className="civiq-btn civiq-btn-default" disabled={!objet.trim()}>Ajouter</button>
      </div>
      <div className="td-saisie-options">
        <button type="button" className="td-puce td-puce-urgent" aria-pressed={urgent} onClick={() => setUrgent((u) => !u)}>
          <Flame size={14} aria-hidden /> Urgent
        </button>
        <ChoixThematique variante="puce" valeur={theme} thematiques={thematiques}
          changer={setTheme} ajouterThematique={ajouterThematique} />
        {RACCOURCIS.map((r) => {
          const d = dateRaccourci(r.code, aujourdhui);
          return (
            <button key={r.code} type="button" className="td-puce" aria-pressed={echeance === d}
              onClick={() => setEcheance((x) => (x === d ? null : d))}>
              {r.libelle}
            </button>
          );
        })}
        <label className={`td-puce td-puce-date${echeance && !RACCOURCIS.some((r) => dateRaccourci(r.code, aujourdhui) === echeance) ? " td-actif" : ""}`}>
          <CalendarDays size={14} aria-hidden />
          Autre date
          <input type="date" aria-label="Échéance" value={echeance ?? ""} onChange={(e) => setEcheance(e.target.value || null)} />
        </label>
        {autres.length > 0 && (
          <label className="td-puce td-puce-pour">
            <User size={14} aria-hidden />
            <span className="td-sr">Pour</span>
            <select value={pour} onChange={(e) => setPour(e.target.value)}>
              <option value="">Pour…</option>
              <option value={moi}>Moi</option>
              {autres.map((p) => <option key={p.id} value={p.id}>{p.nom}</option>)}
            </select>
          </label>
        )}
        {echeance && (
          <span className="td-choix">
            {libelleEcheance(echeance, aujourdhui)}
            <button type="button" onClick={() => setEcheance(null)} aria-label="Retirer l'échéance"><X size={12} /></button>
          </span>
        )}
      </div>
    </form>
  );
}

// ═══════════════════════════════════════════════════════════════
// Une tâche : case, objet, repères ; détail dépliable.
// ═══════════════════════════════════════════════════════════════

interface LigneProps {
  tache: Tache;
  aujourdhui: string;
  ouverte: boolean;
  basculer: () => void;
  cocher: (fait: boolean) => void;
  modifier: (champs: Record<string, unknown>) => void;
  /** null : pas le propriétaire de la liste. */
  supprimer: (() => void) | null;
  commenter: (contenu: string) => Promise<void>;
  retirerCommentaire: (c: CommentaireTache) => void;
  commentaires: CommentaireTache[];
  ticket: DonneesTaches["tickets"][number] | null;
  ticketsActif: boolean;
  faireUnTicket: () => void;
  ticketOuvert: boolean;
  fermerTicket: () => void;
  ticketCree: (ticket: { id: string; numero: number }) => void;
  personnes: DonneesTaches["personnes"];
  moi: string;
  nomDe: (id: string | null) => string;
  /** Ajoutée par quelqu'un d'autre que le propriétaire de la liste (le maire : « Maire »). */
  auteur: { maire: boolean; libelle: string } | null;
  thematiques: Thematique[];
  /** false quand les sections sont déjà les thématiques. */
  afficherTheme: boolean;
  ajouterThematique: (nom: string) => Promise<Thematique>;
}

function LigneTache(p: LigneProps) {
  const { tache: t, aujourdhui, ouverte } = p;
  const fait = !!t.fait_at;
  const provisoire = t.id.startsWith("tmp-");
  const retard = !fait && t.echeance && sectionDe(t.echeance, aujourdhui) === "retard";
  const theme = t.thematique_id ? p.thematiques.find((x) => x.id === t.thematique_id) : undefined;

  return (
    <li className={`td-tache${fait ? " td-fait" : ""}${ouverte ? " td-ouverte" : ""}${p.auteur?.maire && !fait ? " td-du-maire" : ""}${t.urgent && !fait ? " td-urgent" : ""}`}>
      <div className="td-tache-ligne">
        <label className="td-case">
          <input type="checkbox" checked={fait} disabled={provisoire}
            onChange={(e) => p.cocher(e.target.checked)}
            aria-label={`${fait ? "Remettre à faire" : "Marquer comme faite"} : ${t.objet}`} />
          <span aria-hidden />
        </label>
        <button type="button" className="td-tache-corps" onClick={p.basculer} aria-expanded={ouverte} disabled={provisoire}>
          <span className="td-objet">{t.objet}</span>
          <span className="td-reperes">
            {p.auteur?.maire && (
              <span className="td-badge-maire" title="Ajoutée par le maire"><Landmark size={12} aria-hidden />Maire</span>
            )}
            {p.auteur && !p.auteur.maire && (
              <span className="td-repere td-de" title="Ajoutée à votre liste par cette personne">De {p.auteur.libelle}</span>
            )}
            {t.urgent && !fait && <span className="td-badge-urgent"><Flame size={12} aria-hidden />Urgent</span>}
            {theme && p.afficherTheme && <span className={`td-theme td-theme-${theme.couleur}`}>{theme.nom}</span>}
            {t.echeance && !fait && (
              <span className={`td-repere${retard ? " td-retard" : ""}`}>
                <CalendarDays size={12} aria-hidden />{libelleEcheance(t.echeance, aujourdhui)}
              </span>
            )}
            {t.pour_id && (
              <span className={`td-repere${t.pour_id === p.moi ? " td-pour-moi" : ""}`}>
                <User size={12} aria-hidden />{t.pour_id === p.moi ? "Pour moi" : `Pour ${p.nomDe(t.pour_id)}`}
              </span>
            )}
            {p.commentaires.length > 0 && (
              <span className="td-repere"><MessageSquare size={12} aria-hidden />{p.commentaires.length}</span>
            )}
            {p.ticket && (
              <span className="td-repere td-ticket"><Ticket size={12} aria-hidden />Ticket n° {p.ticket.numero}</span>
            )}
            {fait && (
              <span className="td-repere">
                {t.fait_auto ? "Ticket clôturé" : `Fait${t.fait_par ? ` par ${p.nomDe(t.fait_par)}` : ""}`}
              </span>
            )}
            {provisoire && <Loader2 size={12} className="td-tourne-sans-fin" aria-label="Enregistrement…" />}
          </span>
        </button>
      </div>
      {ouverte && <DetailTache {...p} />}
    </li>
  );
}

function DetailTache(p: LigneProps) {
  const { tache: t } = p;
  const [objet, setObjet] = useState(t.objet);
  const [texte, setTexte] = useState("");
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => setObjet(t.objet), [t.objet]);

  function enregistrerObjet() {
    const v = objet.replace(/\s+/g, " ").trim();
    if (!v) { setObjet(t.objet); return; }
    if (v !== t.objet) p.modifier({ objet: v });
  }

  async function envoyer(e?: React.FormEvent) {
    e?.preventDefault();
    if (!texte.trim() || envoi) return;
    setEnvoi(true); setErreur(null);
    try {
      await p.commenter(texte);
      setTexte("");
    } catch (err) {
      setErreur(err instanceof Error ? err.message : "Commentaire non enregistré");
    } finally {
      setEnvoi(false);
    }
  }

  const ticketFini = p.ticket && ["resolu", "clos"].includes(p.ticket.statut);

  return (
    <div className="td-detail">
      <label className="td-champ">
        <span>Objet</span>
        <input value={objet} maxLength={300} onChange={(e) => setObjet(e.target.value)} onBlur={enregistrerObjet}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLInputElement).blur(); } }} />
      </label>

      <div className="td-detail-grille">
        <label className="td-champ">
          <span>Échéance</span>
          <input type="date" value={t.echeance ?? ""} onChange={(e) => p.modifier({ echeance: e.target.value || null })} />
        </label>
        {(p.personnes.length > 1 || t.pour_id) && <label className="td-champ">
          <span>Pour</span>
          <select value={t.pour_id ?? ""} onChange={(e) => p.modifier({ pour_id: e.target.value || null })}>
            <option value="">Personne en particulier</option>
            {p.personnes.map((x) => <option key={x.id} value={x.id}>{x.id === p.moi ? `${x.nom} (moi)` : x.nom}</option>)}
          </select>
        </label>}
        <label className="td-champ">
          <span>Thématique</span>
          <ChoixThematique variante="champ" valeur={t.thematique_id} thematiques={p.thematiques}
            changer={(id) => p.modifier({ thematique_id: id })} ajouterThematique={p.ajouterThematique} />
        </label>
        <label className="td-bascule-urgent">
          <input type="checkbox" checked={t.urgent} onChange={(e) => p.modifier({ urgent: e.target.checked })} />
          <span aria-hidden />
          <Flame size={15} aria-hidden /> Urgent
        </label>
      </div>

      <div className="td-commentaires">
        <h3>Commentaires</h3>
        {p.commentaires.length > 0 && (
          <ul>
            {p.commentaires.map((c) => (
              <li key={c.id}>
                <div className="td-commentaire-tete">
                  <strong>{p.nomDe(c.auteur_id)}</strong>
                  <span>{DATE_HEURE.format(new Date(c.created_at))}</span>
                  {c.auteur_id === p.moi && (
                    <button type="button" onClick={() => p.retirerCommentaire(c)} aria-label="Retirer mon commentaire"><X size={12} /></button>
                  )}
                </div>
                <p>{c.contenu}</p>
              </li>
            ))}
          </ul>
        )}
        <form onSubmit={envoyer} className="td-commenter">
          <textarea value={texte} onChange={(e) => setTexte(e.target.value)} rows={2} maxLength={4000}
            placeholder="Ajouter un commentaire…" aria-label="Nouveau commentaire"
            onKeyDown={(e) => { if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) envoyer(); }} />
          <button type="submit" className="civiq-btn civiq-btn-outline civiq-btn-sm" disabled={!texte.trim() || envoi}>
            {envoi ? <Loader2 size={14} className="td-tourne-sans-fin" aria-hidden /> : null} Envoyer
          </button>
        </form>
        {erreur && <p role="alert" className="td-erreur-petite">{erreur}</p>}
      </div>

      {p.ticketOuvert && (
        <FaireUnTicket tache={t} fermer={p.fermerTicket} cree={p.ticketCree} />
      )}

      <div className="td-actions">
        {p.ticketOuvert ? null : p.ticket ? (
          <Link href={`/admin/tickets/${p.ticket.id}`} className="td-lien-ticket">
            <Ticket size={15} aria-hidden />
            Ticket n° {p.ticket.numero}{ticketFini ? " — clôturé" : " — en cours"}
          </Link>
        ) : p.ticketsActif && !t.fait_at && !p.ticketOuvert ? (
          <button type="button" className="civiq-btn civiq-btn-outline" onClick={p.faireUnTicket}>
            <Ticket size={15} aria-hidden /> Faire un ticket
          </button>
        ) : null}
        <span className="td-auteur">
          Ajoutée par {p.nomDe(t.created_by)} · {DATE_HEURE.format(new Date(t.created_at))}
        </span>
        {p.supprimer && (
          <button type="button" className="civiq-btn civiq-btn-ghost td-supprimer" onClick={p.supprimer}>
            <Trash2 size={15} aria-hidden /> Supprimer
          </button>
        )}
      </div>
    </div>
  );
}
