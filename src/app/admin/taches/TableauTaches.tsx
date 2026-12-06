"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase-browser";
import type { Classement, DonneesTaches, Filtre, Thematique } from "@/lib/taches/taches";
import ListeTaches from "./ListeTaches";

// ═══════════════════════════════════════════════════════════════
// Tableau des tâches : toutes les listes accessibles (la sienne, puis
// celles partagées avec soi). Sur grand écran, une colonne par liste,
// côte à côte ; sur mobile, une liste à la fois (onglets).
// Filtres communs à toutes les colonnes : « pour moi », thématique ;
// classement par thématique (défaut) ou par échéance. Sections et
// colonnes se replient d'un clic ; tout est mémorisé sur l'appareil.
// Une liste sans tâche à faire démarre repliée (grand écran) tant que
// la personne n'a pas choisi.
// ═══════════════════════════════════════════════════════════════

// v2 : l'ancienne clé enregistrait le classement « par échéance » même sans choix
// de la personne ; on ne reprend d'elle que les filtres.
const CLE = "civiq:taches:affichage:v2";
const ANCIENNE_CLE = "civiq:taches:affichage";

interface Affichage {
  classement: Classement; filtre: Filtre; thematique: string | null;
  /** Sections repliées, clé « classement:code » (communes à toutes les listes). */
  sections: string[];
  /** Choix explicite par liste : true = repliée, false = ouverte. */
  listes: Record<string, boolean>;
}

function lireAffichage(): Partial<Affichage> {
  try {
    const lu = window.localStorage.getItem(CLE);
    if (lu) return JSON.parse(lu) as Partial<Affichage>;
    const ancien = JSON.parse(window.localStorage.getItem(ANCIENNE_CLE) ?? "{}") as Partial<Affichage>;
    return { filtre: ancien.filtre, thematique: ancien.thematique };
  } catch {
    return {};
  }
}

export default function TableauTaches({ colonnes, listeActive }: { colonnes: DonneesTaches[]; listeActive: string | null }) {
  const router = useRouter();
  const [thematiques, setThematiques] = useState<Thematique[]>(colonnes[0]?.thematiques ?? []);
  const [affichage, setAffichage] = useState<Affichage>({ classement: "thematique", filtre: "toutes", thematique: null, sections: [], listes: {} });
  const [active, setActive] = useState(
    listeActive && colonnes.some((c) => c.liste.id === listeActive) ? listeActive : colonnes[0]?.liste.id);

  // Préférences d'affichage de l'appareil (après le premier rendu, pour éviter un écart d'hydratation).
  useEffect(() => {
    const lu = lireAffichage();
    setAffichage((a) => ({
      classement: lu.classement === "echeance" ? "echeance" : a.classement,
      filtre: lu.filtre === "pour_moi" ? "pour_moi" : a.filtre,
      thematique: typeof lu.thematique === "string" ? lu.thematique : null,
      sections: Array.isArray(lu.sections) ? lu.sections.filter((x) => typeof x === "string") : [],
      listes: lu.listes && typeof lu.listes === "object" ? lu.listes : {},
    }));
  }, []);
  const regler = (champs: Partial<Affichage> | ((a: Affichage) => Partial<Affichage>)) => setAffichage((a) => {
    const n = { ...a, ...(typeof champs === "function" ? champs(a) : champs) };
    try { window.localStorage.setItem(CLE, JSON.stringify(n)); } catch { /* stockage indisponible */ }
    return n;
  });

  // Thématique retirée entre-temps : on lève le filtre.
  useEffect(() => {
    if (affichage.thematique && affichage.thematique !== "aucune" && thematiques.length > 0
      && !thematiques.some((t) => t.id === affichage.thematique)) {
      setAffichage((a) => ({ ...a, thematique: null }));
    }
  }, [thematiques, affichage.thematique]);

  // ─── Thématiques (communes à toutes les listes de la commune) ───
  const rechargerThematiques = useCallback(async () => {
    const res = await fetch("/api/taches/thematiques", { cache: "no-store" }).catch(() => null);
    if (res?.ok) setThematiques(((await res.json()) as { thematiques: Thematique[] }).thematiques);
  }, []);
  useEffect(() => {
    const supabase = createClient();
    const canal = supabase.channel("taches-thematiques")
      .on("postgres_changes", { event: "*", schema: "public", table: "tache_thematiques" }, () => { rechargerThematiques(); })
      .subscribe();
    return () => { supabase.removeChannel(canal); };
  }, [rechargerThematiques]);

  const ajouterThematique = useCallback(async (nom: string): Promise<Thematique> => {
    const res = await fetch("/api/taches/thematiques", {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ nom }),
    });
    const data = (await res.json().catch(() => ({}))) as { thematique?: Thematique; error?: string };
    if (!res.ok || !data.thematique) throw new Error(data.error ?? "Thématique non enregistrée");
    const th = data.thematique;
    setThematiques((ts) => (ts.some((t) => t.id === th.id) ? ts : [...ts, th]));
    return th;
  }, []);

  const retiree = useCallback(() => router.refresh(), [router]);

  // ─── Replier / déplier ───
  const basculerSection = (code: string) => regler((a) => {
    const cle = `${a.classement}:${code}`;
    return { sections: a.sections.includes(cle) ? a.sections.filter((x) => x !== cle) : [...a.sections, cle] };
  });
  const sectionsRepliees = new Set(
    affichage.sections.filter((x) => x.startsWith(`${affichage.classement}:`)).map((x) => x.slice(affichage.classement.length + 1)));
  const plusieurs = colonnes.length > 1;
  const repliee = (a: Affichage, c: DonneesTaches) => plusieurs
    && (a.listes[c.liste.id] ?? !c.taches.some((t) => !t.fait_at));
  const estRepliee = (c: DonneesTaches) => repliee(affichage, c);
  const basculerListe = (c: DonneesTaches) => regler((a) => ({ listes: { ...a.listes, [c.liste.id]: !repliee(a, c) } }));
  const gabarit = colonnes.map((c) => (estRepliee(c) ? "64px" : "minmax(360px, 1fr)")).join(" ");

  const partagee = colonnes.some((c) => c.membres.length > 1);
  const choisirListe = (id: string) => {
    setActive(id);
    window.history.replaceState(null, "", `/admin/taches?liste=${id}`);
  };

  return (
    <main className={`civiq-main td-page${colonnes.length > 1 ? " td-page-large" : ""}`}>
      <header className="td-entete">
        <h1 className="civiq-page-title">Tâches</h1>
        <div className="td-reglages">
          <div className="td-filtres" role="group" aria-label="Classer par">
            <button type="button" aria-pressed={affichage.classement === "thematique"} onClick={() => regler({ classement: "thematique" })}>
              Par thématique
            </button>
            <button type="button" aria-pressed={affichage.classement === "echeance"} onClick={() => regler({ classement: "echeance" })}>
              Par échéance
            </button>
          </div>
          {partagee && (
            <div className="td-filtres" role="group" aria-label="Afficher">
              <button type="button" aria-pressed={affichage.filtre === "toutes"} onClick={() => regler({ filtre: "toutes" })}>Toutes</button>
              <button type="button" aria-pressed={affichage.filtre === "pour_moi"} onClick={() => regler({ filtre: "pour_moi" })}>Pour moi</button>
            </div>
          )}
        </div>
      </header>

      {thematiques.length > 0 && (
        <nav className="td-themes-filtre" aria-label="Filtrer par thématique">
          <button type="button" className="td-puce" aria-pressed={!affichage.thematique} onClick={() => regler({ thematique: null })}>
            Toutes les thématiques
          </button>
          {thematiques.map((t) => (
            <button key={t.id} type="button" className={`td-puce td-puce-filtre td-theme-${t.couleur}`}
              aria-pressed={affichage.thematique === t.id}
              onClick={() => regler({ thematique: affichage.thematique === t.id ? null : t.id })}>
              <i className={`td-pastille td-theme-${t.couleur}`} aria-hidden />
              {t.nom}
            </button>
          ))}
        </nav>
      )}

      {colonnes.length > 1 && (
        <div className="td-onglets" role="tablist" aria-label="Listes">
          {colonnes.map((c) => (
            <button key={c.liste.id} type="button" role="tab" aria-selected={c.liste.id === active}
              onClick={() => choisirListe(c.liste.id)}>
              {c.liste.nom}
            </button>
          ))}
        </div>
      )}

      <div className="td-colonnes" style={{ "--td-gabarit": gabarit } as React.CSSProperties}>
        {colonnes.map((c) => (
          <ListeTaches
            key={c.liste.id}
            initial={c}
            options={affichage}
            thematiques={thematiques}
            ajouterThematique={ajouterThematique}
            active={c.liste.id === active}
            retiree={retiree}
            sectionsRepliees={sectionsRepliees}
            basculerSection={basculerSection}
            repliee={estRepliee(c)}
            basculerRepli={plusieurs ? () => basculerListe(c) : null}
          />
        ))}
      </div>
    </main>
  );
}
