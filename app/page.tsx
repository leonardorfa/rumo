"use client";

import { useEffect, useState } from "react";
import Extrato, { type Filter } from "@/components/Extrato";
import Home from "@/components/Home";
import Lock from "@/components/Lock";
import { Icone, type NomeIcone } from "@/components/Icones";
import { travaValida } from "@/lib/lock";
import Mais from "@/components/Mais";
import Metas from "@/components/Metas";
import NewTx from "@/components/NewTx";
import Pai from "@/components/Pai";
import Treino from "@/components/Treino";
import Investimentos from "@/components/Investimentos";
import { AcoesFab } from "@/components/Voz";
import { Button, Card, FilePick, HideCtx, Toaster, toast } from "@/components/ui";
import { restoreFile, shareFile, temDados } from "@/lib/backup";
import { setAnimOn } from "@/lib/anim";
import { refreshCdi } from "@/lib/cdi";
import { coresVars } from "@/lib/cores";
import { latestMonth } from "@/lib/stats";
import { DEFEITO, fantasiaOn, getData, leitura, useData } from "@/lib/store";

type Tab = "home" | "extrato" | "pai" | "meta" | "treino" | "cdb" | "mais";
const TABS: { id: Tab; label: string; icon: NomeIcone }[] = [
  { id: "home", label: "Início", icon: "home" },
  { id: "extrato", label: "Extrato", icon: "extrato" },
  { id: "pai", label: "Pai", icon: "pessoas" },
  { id: "meta", label: "Metas", icon: "alvo" },
  { id: "treino", label: "Treino", icon: "halter" },
  { id: "cdb", label: "Invest.", icon: "barras" },
  { id: "mais", label: "Mais", icon: "mais" },
];

export default function App() {
  const d = useData();
  useEffect(() => { try { localStorage.setItem("orbita-splash", d.config.prefs.splash === false ? "0" : "1"); } catch { /* ok */ } }, [d.config.prefs.splash]);
  const [ready, setReady] = useState(false);
  const [tab, setTab] = useState<Tab>("home");
  const [month, setMonth] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  const [hidden, setHidden] = useState(true); // sempre abre com os valores escondidos
  const [novo, setNovo] = useState(false);
  const [aberto, setAberto] = useState(false); // passou pela trava

  // animações: sua preferência e o "reduzir movimento" do iPhone
  // cores que você escolheu para o dinheiro (as não escolhidas seguem o tema)
  useEffect(() => {
    const raiz = document.documentElement.style;
    for (const [nome, valor] of Object.entries(coresVars(d.config.prefs.cores))) valor ? raiz.setProperty(nome, valor) : raiz.removeProperty(nome);
  }, [d.config.prefs.cores]);
  const animPref = d.config.prefs.anim;
  useEffect(() => {
    const reduz = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const on = animPref && !reduz;
    setAnimOn(on);
    document.documentElement.classList.toggle("anim", on);
  }, [animPref]);

  useEffect(() => {
    setHidden(getData().config.prefs.hideOnStart);
    setReady(true);
    refreshCdi();
    // Voltou para o app (ou saiu dele): esconde de novo e atualiza o CDI.
    const onVis = () => {
      if (document.visibilityState === "hidden") setHidden(getData().config.prefs.hideOnStart);
      else {
        refreshCdi();
        navigator.serviceWorker?.getRegistration().then((r) => r?.update()).catch(() => {});
      }
    };
    document.addEventListener("visibilitychange", onVis);
    const base = process.env.NEXT_PUBLIC_BASE_PATH || "";
    if ("serviceWorker" in navigator && process.env.NODE_ENV === "production") {
      // Já tinha versão antiga controlando? Quando a nova assumir, recarrega uma vez.
      const tinha = !!navigator.serviceWorker.controller;
      let recarregou = false;
      navigator.serviceWorker.addEventListener("controllerchange", () => {
        if (tinha && !recarregou) { recarregou = true; location.reload(); }
      });
      navigator.serviceWorker.register(`${base}/sw.js`, { updateViaCache: "none" }).then((r) => r.update()).catch(() => {});
    }
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);
  // Abre no mês mais recente que tem extrato.
  useEffect(() => {
    if (ready && !month) setMonth(latestMonth(d));
  }, [ready, month, d]);

  const go = (t: Tab) => { setTab(t); window.scrollTo(0, 0); };
  const goReview = () => { setFilter("review"); go("extrato"); };
  const toggleHide = (h: boolean) => setHidden(h);
  const empty = !temDados(d); // quem só anota treino também tem o app inteiro, com o botão +

  if (!ready || !month) return null;
  if (travaValida(d.config.lock) && !aberto) return <Lock onOpen={() => setAberto(true)} />;

  return (
    <HideCtx.Provider value={hidden && !fantasiaOn()}>
      {fantasiaOn() && <div className="fixed top-0 inset-x-0 z-40 text-center text-[11px] font-semibold bg-[var(--brand)] text-[var(--on-brand)] py-0.5" style={{ paddingTop: "env(safe-area-inset-top)" }}>Modo fantasia: os números são inventados</div>}
      <span className="fixed top-0.5 right-1.5 z-40 text-[10px] text-ink3 opacity-60 pointer-events-none select-none" aria-hidden>v{process.env.NEXT_PUBLIC_VERSION}</span>
      <main className="mx-auto max-w-[480px] px-4 pb-tab" style={{ paddingTop: "calc(env(safe-area-inset-top) + var(--faixa, 0px))", ["--faixa" as string]: fantasiaOn() ? "20px" : "0px" }}>
        {leitura.defeito && <DadosComDefeito />}
        {empty && tab === "home" ? (
          <Welcome onStart={() => { try { localStorage.setItem("aba-mais", "importar"); } catch { /* ok */ } go("mais"); }} />
        ) : (
          <>
            {tab === "home" && (
              <Home month={month} setMonth={setMonth} hidden={hidden && !fantasiaOn()} setHidden={toggleHide}
                goMeta={() => go("meta")} goCdb={() => go("cdb")} goPai={() => go("pai")} goTreino={() => go("treino")} goMais={() => go("mais")} goExtrato={() => { setFilter("all"); go("extrato"); }} />
            )}
            {tab === "extrato" && <Extrato month={month} setMonth={setMonth} filter={filter} setFilter={setFilter} />}
            {tab === "pai" && <Pai month={month} setMonth={setMonth} />}
            {tab === "meta" && <Metas goCorrida={() => { try { localStorage.setItem("aba-treino", "corrida"); } catch { /* ok */ } go("treino"); }} />}
            {tab === "treino" && <Treino />}
            {tab === "cdb" && <Investimentos />}
            {tab === "mais" && <Mais goReview={goReview} goCdb={() => go("cdb")} onBloquear={() => { setAberto(false); setTab("home"); }} />}
          </>
        )}
      </main>

      {!(empty && tab === "home") && <AcoesFab onNovo={() => setNovo(true)} />}
      <NewTx open={novo} onClose={() => setNovo(false)} />

      <nav className="barra fixed bottom-0 inset-x-0 z-40" style={{ paddingBottom: "max(6px, env(safe-area-inset-bottom))" }}>
        <div className="mx-auto max-w-[480px] grid grid-cols-7 px-1 pt-1.5">
          {TABS.map((t) => {
            const on = tab === t.id;
            return (
              <button key={t.id} onClick={() => go(t.id)} aria-current={on ? "page" : undefined}
                className={`flex flex-col items-center gap-1 min-h-[50px] justify-center text-[10px] ${on ? "text-link font-bold" : "text-ink3 font-medium"}`}>
                <span className={`grid place-items-center w-10 h-7 rounded-full transition-colors ${on ? "bg-[color-mix(in_srgb,var(--meu)_18%,transparent)]" : ""}`}>
                  <Icone n={t.icon} tam={21} espessura={on ? 2.1 : 1.6} />
                </span>
                {t.label}
              </button>
            );
          })}
        </div>
      </nav>
      <Toaster />
    </HideCtx.Provider>
  );
}

/** O que estava gravado não abriu: avisa e oferece a cópia guardada, em vez de começar do zero calado. */
function DadosComDefeito() {
  return (
    <Card className="mt-3 border border-alert">
      <div className="font-semibold text-alert">Seus dados não abriram direito</div>
      <p className="text-[13px] text-ink2 mt-1 mb-3">O app voltou para a última cópia que funcionava. Confira se falta algo. O arquivo original foi guardado neste aparelho.</p>
      <Button className="w-full" onClick={() => shareFile(new File([localStorage.getItem(DEFEITO) ?? ""], "orbita-original.json", { type: "application/json" }))}>Salvar o arquivo original</Button>
    </Card>
  );
}

function Welcome({ onStart }: { onStart: () => void }) {
  return (
    <div className="pt-14">
      <div className="hero card p-6">
        <h1 className="text-[30px] font-extrabold leading-tight">Órbita.<br />Dinheiro, metas e treino.</h1>
        <p className="text-white/75 mt-3 text-[16px]">Seus dados ficam só neste iPhone. Sem conta e sem cadastro.</p>
      </div>
      <Card className="mt-4">
        <div className="font-semibold">Já tem um backup?</div>
        <div className="text-[13px] text-ink3 mb-3">
          Escolha o arquivo .json e tudo volta: transações, saldos, regras e a senha do PDF.
        </div>
        <FilePick accept="application/json,.json" label="Restaurar backup" tone="primary" className="w-full"
          onFile={async (f) => {
            try {
              const n = await restoreFile(f);
              if (n >= 0) toast(`Backup restaurado: ${n} transações`);
            } catch (e) {
              alert((e as Error).message || "Arquivo inválido.");
            }
          }} />
      </Card>
      <Card className="mt-3" onClick={onStart}>
        <div className="font-semibold text-link">Começar do zero</div>
        <div className="text-[13px] text-ink3">Importar o PDF do extrato do C6</div>
      </Card>
    </div>
  );
}
