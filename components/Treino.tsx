"use client";

import { useEffect, useMemo, useState } from "react";
import { shareFile } from "@/lib/backup";
import { localDay, lerNumero as parse } from "@/lib/format";
import {
  rascunhoChave, novaSerie, seriesFaltando, parecidosCom, renomearExercicio, nomeOcupado, trocarNoTreino, recuperarNomes, validas, alvosOf, feitoNaSemana, mesmoEx, juntarVarios, seriesDoExercicio, agrupar, buildIcs, deleteRoutine, GRUPOS, grupoDaRotina, grupoDe, setExGroup, planForDay, setDayExtra, deleteWeight, deleteWorkout, exerciseHistory, fitOf, goalStatus, knownExercises, lastSets, logWeight,
  recordesDe, recordsOf, melhorSerie, sessoesDe, ehUnilateral, setUnilateral, fmtSerie, saveRoutine, saveWorkout, setTrainingDay, setTrainingTime, SUGESTOES, weekStats, weeklyVolume, weightTrend, WEEKDAYS,
} from "@/lib/life";
import { getData, parseBackup, update, useData } from "@/lib/store";
import type { Cardio, Routine, Workout } from "@/lib/types";
import { BarsChart, MiniTrend, TrendChart } from "./charts";
import CalendarioTreino from "./CalendarioTreino";
import CorridaAba, { CorridaForm } from "./Corrida";
import CordaAba, { AnotarCorda } from "./Corda";
import { corridasOf, gerarPlano, planoDe, proximaSessao } from "@/lib/corrida";
import { Ring } from "./Destaques";
import { Icone, type NomeIcone } from "./Icones";
import { constancia } from "@/lib/metas";
import { MetasSemana, PesoLevantado, PesoResumo } from "./Habitos";
import { LinhaEquivalencia } from "./Equivalencia";
import { fmtPeso } from "@/lib/pesos";
import { act, Button, Card, Expandir, FilePick, Progress, Section, Segmented, Sheet, Title, toast } from "./ui";

type Aba = "hoje" | "corrida" | "corda" | "progresso" | "plano";
const dataBR = (iso: string) => iso.split("-").reverse().join("/");
const num = (v: number, max = 1) => v.toLocaleString("pt-BR", { maximumFractionDigits: max });
const ORDEM = [1, 2, 3, 4, 5, 6, 0]; // segunda a domingo
const contaSeries = (n: number) => `${n} série${n === 1 ? "" : "s"}`;

export default function Treino() {
  const [aba, setAba] = useState<Aba>(() => {
    try { return (localStorage.getItem("aba-treino") as Aba) || "hoje"; } catch { return "hoje"; }
  });
  const troca = (v: Aba) => { setAba(v); try { localStorage.setItem("aba-treino", v); } catch { /* ok */ } };
  return (
    <div>
      <Title>Treino</Title>
      <div className="sticky top-0 z-20 -mx-4 px-4 pt-1 pb-2 bg-bg" style={{ paddingTop: "calc(max(4px, env(safe-area-inset-top)) + var(--faixa, 0px))" }}>
        <Segmented value={aba} onChange={troca} options={[{ value: "hoje", label: "Hoje" }, { value: "corrida", label: "Corrida" }, { value: "corda", label: "Corda" }, { value: "progresso", label: "Progresso" }, { value: "plano", label: "Plano" }]} />
      </div>
      {aba === "hoje" && <Hoje onCorrida={() => troca("corrida")} />}
      {aba === "corrida" && <CorridaAba />}
      {aba === "corda" && <CordaAba />}
      {aba === "progresso" && <Progresso />}
      {aba === "plano" && <Plano />}
    </div>
  );
}

// ---------- hoje ----------

function Hoje({ onCorrida }: { onCorrida: () => void }) {
  const d = useData();
  const f = fitOf(d);
  const hoje = localDay();
  const ws = weekStats(d);
  const [treino, setTreino] = useState<{ w?: Workout; routineId?: string; exercicios?: string[] } | null>(null);
  const [peso, setPeso] = useState(false);
  const [outro, setOutro] = useState(false);
  const [calendario, setCalendario] = useState(false);
  const wd = new Date(hoje + "T12:00:00").getDay();
  const plano = planForDay(d, wd);
  const rotina = plano?.routine;
  const feitoHoje = f.workouts.find((w) => w.date === hoje);
  const meta = (d.goals ?? []).find((g) => g.kind === "weight");
  const ult = f.weights[f.weights.length - 1];
  const tend = weightTrend(d);
  const recentes = [...f.workouts].reverse().slice(0, 6);
  const semRotinas = f.routines.length === 0;
  const livre = !plano || !rotina; // descanso ou treino livre: você escolhe qual treino fazer
  const comecar = (r?: Routine) => setTreino({ routineId: r?.id, exercicios: r && r.id === rotina?.id ? plano?.exercises : r?.exercises });
  return (
    <>
      <Card className="mt-1">
        <div className="text-[13px] text-ink3">{WEEKDAYS[wd]}, {dataBR(hoje).slice(0, 5)}</div>
        {feitoHoje ? (
          <>
            <div className="text-[22px] font-bold text-ok">✓ Treino de hoje feito</div>
            <div className="text-[13px] text-ink2">{[...new Set(feitoHoje.sets.map((s) => s.ex))].join(", ") || "sem exercícios"}{feitoHoje.cardio ? ` · ${feitoHoje.cardio.tipo} ${feitoHoje.cardio.min} min` : ""}</div>
            <Button className="w-full mt-3" onClick={() => setTreino({ w: feitoHoje })}>Ver ou editar</Button>
            <Button className="w-full mt-2" onClick={() => comecar()}>Treino livre (fechar séries que faltam)</Button>
          </>
        ) : (
          <>
            <div className="text-[22px] font-bold">{!plano ? "Dia de descanso" : rotina ? `Hoje: ${plano.name}` : "Hoje é dia de treino"}</div>
            {plano && rotina && (
              <>
                <div className="text-[13px] text-ink2">{plano.exercises.join(" · ")}</div>
                {(plano.focus || plano.minutes || plano.cardio) && (
                  <div className="text-[13px] text-ink3 mt-1">
                    {[plano.focus && `Ênfase: ${plano.focus}`, plano.minutes && `${plano.minutes} min`, plano.cardio && `${plano.cardio.tipo} ${plano.cardio.min} min`].filter(Boolean).join(" · ")}
                  </div>
                )}
              </>
            )}
            {!livre && (
              <>
                <Button tone="primary" className="w-full mt-3" onClick={() => comecar(rotina)}>Iniciar treino</Button>
                {!semRotinas && <button className="text-link text-[14px] font-semibold mt-2" onClick={() => setOutro(!outro)}>{outro ? "Esconder" : "Fazer outro treino hoje"}</button>}
              </>
            )}
            {livre && !semRotinas && <div className="text-[13px] text-ink3 mt-1">{!plano ? "Treinou mesmo assim? Escolha qual:" : "Escolha qual treino vai fazer:"}</div>}
          </>
        )}
        {!feitoHoje && (livre || outro) && (
          <div className="flex flex-col gap-2 mt-2">
            {f.routines.map((r) => (
              <button key={r.id} onClick={() => comecar(r)} className="rounded-xl bg-fill px-4 py-3 text-left">
                <span className="block font-semibold">{r.name}</span>
                <span className="block text-[12px] text-ink3 line-clamp-2 leading-snug break-words">{r.exercises.join(", ")}</span>
              </button>
            ))}
            <Button tone={semRotinas ? "primary" : "fill"} className="w-full" onClick={() => comecar()}>Treino livre (escolho na hora)</Button>
          </div>
        )}
      </Card>

      <CorridaDeHoje onAbrir={onCorrida} />
      <PainelDoTreino />

      <Section action={<span className="text-link text-[15px] font-semibold">Calendário ›</span>}>Esta semana</Section>
      <Card onClick={() => setCalendario(true)}>
        <div className="grid grid-cols-7 gap-1 text-center">
          {ws.dias.map((x) => {
            const ini = WEEKDAYS[x.wd].slice(0, 3);
            const estado = x.feito ? "feito" : x.previsto ? (x.passou ? "perdido" : "falta") : "descanso";
            return (
              <div key={x.data} className="flex flex-col items-center gap-1">
                <span className={`text-[11px] ${x.hoje ? "text-link font-bold" : "text-ink3"}`}>{ini}</span>
                <span className={`w-9 h-9 rounded-full grid place-items-center text-[14px] font-semibold ${
                  estado === "feito" ? "bg-ok text-[#031a14]" : estado === "perdido" ? "border-2 border-alert text-alert" : estado === "falta" ? "border-2 border-meu text-meu" : "bg-fill text-ink3"}`}>
                  {estado === "feito" ? "✓" : estado === "perdido" ? "×" : x.data.slice(8)}
                </span>
              </div>
            );
          })}
        </div>
        <div className="flex justify-between text-[14px] mt-3">
          <span>{ws.previstos ? <><b>{ws.feitos}</b> de {ws.previstos} treinos</> : "Defina seus dias na aba Plano"}</span>
          {ws.seguidas > 0 && <span className="text-ok">{ws.seguidas} semana{ws.seguidas === 1 ? "" : "s"} seguida{ws.seguidas === 1 ? "" : "s"}</span>}
        </div>
      </Card>

      {f.workouts.length > 0 && (
        <>
          <Section action={<span className="text-[12px] text-ink3">kg por semana</span>}>Seu progresso</Section>
          <Card>
            <BarsChart name="Volume (kg)" data={weeklyVolume(d, 8).map((v) => ({ label: v.label, value: v.volume }))} color="var(--s4)" />
          </Card>
        </>
      )}

      <PesoResumo />
      <MetasSemana />
      {calendario && <CalendarioTreino onClose={() => setCalendario(false)} onEditar={(w) => setTreino({ w })} />}

      <Section>Peso</Section>
      <Card>
        {ult ? (
          <>
            <div className="flex items-baseline gap-2 flex-wrap">
              <span className="text-[28px] font-bold num">{num(ult.kg)} kg</span>
              <span className="text-ink3 text-[13px]">em {dataBR(ult.date).slice(0, 5)}</span>
              {tend !== null && <span className={`text-[13px] font-semibold ${tend > 0 ? "text-ok" : "text-ink2"}`}>{tend > 0 ? "▲ +" : tend < 0 ? "▼ " : ""}{num(Math.abs(tend), 2)} kg/sem</span>}
            </div>
            {meta && (() => {
              const s = goalStatus(d, meta);
              return (
                <>
                  <div className="mt-2"><Progress value={s.pct} max={100} color={s.naFrente ? "var(--ok)" : "var(--meta)"} /></div>
                  <div className="text-[13px] text-ink2 mt-1">
                    Meta {num(meta.target)} kg até {dataBR(meta.deadline)} · {s.batida ? "batida" : <>precisa de {num(Math.abs(s.porSemana), 2)} kg/semana</>}
                  </div>
                </>
              );
            })()}
          </>
        ) : <div className="text-ink2">Registre seu peso para acompanhar a meta.</div>}
        {f.weights.length >= 2 && <HistoricoDoPeso />}
        <Button className="w-full mt-3" onClick={() => setPeso(true)}>Registrar peso</Button>
      </Card>

      {recentes.length > 0 && (
        <>
          <Section>Últimos treinos</Section>
          <div className="card px-4">
            {recentes.map((w, i) => {
              const rec = recordsOf(d, w);
              const r = f.routines.find((x) => x.id === w.routineId);
              return (
                <button key={w.id} onClick={() => setTreino({ w })} className={`w-full flex items-center gap-3 py-3 text-left ${i ? "border-t border-line" : ""}`}>
                  <span className="flex-1 min-w-0">
                    <span className="line-clamp-2 leading-snug break-words">{WEEKDAYS[new Date(w.date + "T12:00:00").getDay()].slice(0, 3)} {dataBR(w.date).slice(0, 5)}{r ? ` · ${r.name}` : w.nome ? ` · ${w.nome}` : ""}</span>
                    <span className="block text-[12px] text-ink3 line-clamp-2 leading-snug break-words">{[...new Set(w.sets.map((s) => s.ex))].join(", ")}</span>
                  </span>
                  {rec.length > 0 && <span className="flex items-center gap-1 text-[12px] text-ok font-semibold shrink-0" aria-label={`${rec.length} recorde${rec.length === 1 ? "" : "s"}`}><Icone n="trofeu" tam={14} />{rec.length}</span>}
                  <span className="text-ink3 text-xl" aria-hidden>›</span>
                </button>
              );
            })}
          </div>
        </>
      )}
      {treino && <TreinoSheet w={treino.w} routineId={treino.routineId} exercicios={treino.exercicios} onClose={() => setTreino(null)} />}
      {peso && <PesoSheet onClose={() => setPeso(false)} />}
    </>
  );
}

/** Nos dias do plano de corrida, o treino de hoje avisa e leva para a aba Corrida. */
function CorridaDeHoje({ onAbrir }: { onAbrir: () => void }) {
  const d = useData();
  const hoje = localDay();
  const p = planoDe(d);
  if (!p.inicio || !p.prova) return null;
  const s = proximaSessao(gerarPlano(p.inicio, p.prova, p.dias).semanas, hoje);
  if (!s || s.date !== hoje) return null;
  const feita = corridasOf(d).some((c) => c.date === hoje);
  return (
    <Card className="mt-3" onClick={onAbrir}>
      <div className="text-[13px] text-ink3">Hoje também é dia de corrida ›</div>
      <div className={`font-semibold ${feita ? "text-ok" : ""}`}>{feita ? "✓ " : ""}{s.titulo}</div>
      {!feita && <div className="text-[12px] text-ink3">A corrida já conta como o cardio do dia.</div>}
    </Card>
  );
}

// ---------- registrar treino ----------

type Bloco = { ex: string; sets: { kg: string; reps: string; kgD?: string; repsD?: string; aq?: boolean }[] };

/** O que o botão + oferece em "Treino": o de hoje, os outros, livre, corrida, corda e peso, sem abrir a aba. */
export function LancarTreino({ onClose }: { onClose: () => void }) {
  const d = useData();
  const f = fitOf(d);
  const hoje = localDay();
  const plano = planForDay(d, new Date(hoje + "T12:00:00").getDay());
  const feito = [...f.workouts].reverse().find((w) => w.date === hoje);
  const [abre, setAbre] = useState<{ tipo: "treino"; w?: Workout; routineId?: string; exercicios?: string[] } | { tipo: "corrida" | "corda" | "peso" } | null>(null);
  if (abre?.tipo === "treino") return <TreinoSheet w={abre.w} routineId={abre.routineId} exercicios={abre.exercicios} onClose={onClose} />;
  if (abre?.tipo === "corrida") return <CorridaForm onClose={onClose} />;
  if (abre?.tipo === "corda") return <Sheet open onClose={onClose} title="Pular corda"><AnotarCorda onSalvo={onClose} /></Sheet>;
  if (abre?.tipo === "peso") return <PesoSheet onClose={onClose} />;
  const rotina = plano?.routine;
  const linha = (key: string, icone: NomeIcone, cor: string, titulo: string, texto: string, onClick: () => void) => (
    <button key={key} onClick={onClick} className="w-full flex items-center gap-3 py-3 text-left border-t border-line first:border-t-0">
      <span className="ic-quadro w-10 h-10 shrink-0" style={{ ["--cor" as string]: cor }}><Icone n={icone} /></span>
      <span className="flex-1 min-w-0"><span className="block font-semibold leading-snug">{titulo}</span>{texto && <span className="block text-[12px] text-ink3 line-clamp-1">{texto}</span>}</span>
      <span className="text-ink3 shrink-0"><Icone n="seta" tam={16} /></span>
    </button>
  );
  return (
    <Sheet open onClose={onClose} title="Lançar treino">
      {(feito || rotina) && (
        <div className="card px-4 mb-3">
          {feito && linha("feito", "certo", "var(--ok)", "Treino de hoje, já salvo", [...new Set(feito.sets.map((s) => s.ex))].join(", ") || "Ver ou editar", () => setAbre({ tipo: "treino", w: feito }))}
          {!feito && rotina && linha("hoje", "halter", "var(--s4)", `Hoje: ${plano!.name}`, plano!.exercises.join(", "), () => setAbre({ tipo: "treino", routineId: rotina.id, exercicios: plano!.exercises }))}
        </div>
      )}
      <div className="card px-4 mb-3">
        {f.routines.filter((r) => feito || r.id !== rotina?.id).map((r) => linha(r.id, "halter", "var(--s1)", r.name, r.exercises.join(", "), () => setAbre({ tipo: "treino", routineId: r.id, exercicios: r.exercises })))}
        {linha("livre", "mais_", "var(--s2)", "Treino livre", "Você escolhe os exercícios na hora", () => setAbre({ tipo: "treino" }))}
      </div>
      <div className="card px-4">
        {linha("corrida", "corrida", "var(--s3)", "Corrida", "Distância, tempo e percurso", () => setAbre({ tipo: "corrida" }))}
        {linha("corda", "repetir", "var(--s2)", "Pular corda", "Minutos e pulos", () => setAbre({ tipo: "corda" }))}
        {linha("peso", "balanca", "var(--s6)", "Peso", "Registrar o peso de hoje", () => setAbre({ tipo: "peso" }))}
      </div>
    </Sheet>
  );
}

function TreinoSheet({ w, routineId, exercicios, onClose }: { w?: Workout; routineId?: string; exercicios?: string[]; onClose: () => void }) {
  const d = useData();
  const f = fitOf(d);
  const [rotId, setRotId] = useState(w?.routineId ?? routineId ?? "");
  const rotina = f.routines.find((r) => r.id === rotId);
  const [cTipo, setCTipo] = useState(w?.cardio?.tipo ?? rotina?.cardio?.tipo ?? "Bike");
  const [cMin, setCMin] = useState(w?.cardio ? String(w.cardio.min) : "");
  const [data, setData] = useState(w?.date ?? localDay());
  const [nota, setNota] = useState(w?.note ?? "");
  const [add, setAdd] = useState(false);
  const [grupoAdd, setGrupoAdd] = useState<string | undefined>(undefined);
  const [renomear, setRenomear] = useState<string | null>(null);
  // Treino livre (sem rotina) começa vazio e não guarda rascunho: serve para fechar séries que faltam.
  const livre = !w && !routineId;
  const chaveRascunho = rascunhoChave(routineId);
  const [blocos, setBlocos] = useState<Bloco[]>(() => {
    if (w) {
      const ex = [...new Set([...w.sets.map((s) => s.ex), ...(w.pend ?? [])])];
      return ex.map((e) => ({ ex: e, sets: w.sets.some((s) => s.ex === e) ? w.sets.filter((s) => s.ex === e).map(paraCampo) : preencher(d, e) }));
    }
    // treino começado e não salvo: volta como estava (o mesmo dia e a mesma rotina)
    if (!chaveRascunho) return livre ? [] : (exercicios ?? []).map((e) => ({ ex: e, sets: preencher(d, e) }));
    try {
      const r = JSON.parse(localStorage.getItem(chaveRascunho) || "null") as { dia: string; blocos: Bloco[] } | null;
      if (r && r.dia === localDay() && r.blocos?.length) return r.blocos;
    } catch { /* sem rascunho */ }
    const exs = exercicios ?? f.routines.find((r) => r.id === (routineId ?? ""))?.exercises ?? [];
    return exs.map((e) => ({ ex: e, sets: preencher(d, e) }));
  });
  // Trocar a rotina: sem nada digitado troca tudo; com séries já preenchidas só soma o que falta.
  function trocarRotina(id: string) {
    setRotId(id);
    const exs = f.routines.find((r) => r.id === id)?.exercises ?? [];
    const digitou = blocos.some((b) => b.sets.some((x) => x.reps.trim() || x.kg.trim() && !lastSets(d, b.ex)));
    const novos = exs.map((e) => ({ ex: e, sets: preencher(d, e) }));
    setBlocos(digitou ? [...blocos, ...novos.filter((n) => !blocos.some((b) => b.ex === n.ex))] : novos);
    const c = f.routines.find((r) => r.id === id)?.cardio;
    if (c) setCTipo(c.tipo);
  }
  useEffect(() => {
    if (w || !chaveRascunho) return;
    try { localStorage.setItem(chaveRascunho, JSON.stringify({ dia: localDay(), blocos })); } catch { /* sem storage */ }
  }, [blocos]); // eslint-disable-line react-hooks/exhaustive-deps
  const set = (i: number, j: number, p: Partial<Bloco["sets"][number]>) =>
    setBlocos(blocos.map((b, x) => (x !== i ? b : { ...b, sets: b.sets.map((s, y) => (y === j ? { ...s, ...p } : s)) })));
  // série que já tem lado direito anotado aparece sempre (e é salva), mesmo com o E | D desligado depois
  const doisLados = (b: Bloco) => ehUnilateral(d, b.ex) || b.sets.some((s) => !!s.repsD);
  const trocaLados = (i: number) => {
    const b = blocos[i], liga = !doisLados(b);
    if (!liga && b.sets.some((s) => s.repsD) && !window.confirm("Tirar o lado direito das séries deste exercício?")) return;
    if (!liga) setBlocos(blocos.map((x, y) => (y === i ? { ...x, sets: x.sets.map(({ kgD: _k, repsD: _r, ...s }) => s) } : x)));
    update((dd) => setUnilateral(dd, b.ex, liga));
  };
  const temReps = (s: Bloco["sets"][number]) => parse(s.reps) > 0 || parse(s.repsD ?? "") > 0 || (!!s.aq && parse(s.kg || "0") > 0);
  const total = blocos.reduce((a, b) => a + validas(b.sets).filter(temReps).length, 0);
  const aquec = blocos.reduce((a, b) => a + b.sets.filter((s) => s.aq && temReps(s)).length, 0);
  const temCardio = Number.isFinite(parse(cMin)) && parse(cMin) > 0;
  const kgTreino = blocos.reduce((a, b) => a + b.sets.reduce((s, x) => { const v = parse(x.kg || "0") * Math.round(parse(x.reps)), v2 = parse(x.kgD || "0") * Math.round(parse(x.repsD ?? "")); return s + (v > 0 ? v : 0) + (v2 > 0 ? v2 : 0); }, 0), 0);
  // treino livre não guarda rascunho e treino editado só muda ao salvar: antes de fechar com algo a perder, confirma
  const estado = JSON.stringify([blocos, rotId, data, nota, cTipo, cMin]);
  const [inicial] = useState(estado);
  const fechar = () => {
    if (w && estado !== inicial && !window.confirm("Fechar sem salvar? O que você mudou neste treino será perdido.")) return;
    if (!w && !chaveRascunho && total + aquec > 0 && !window.confirm("Fechar sem salvar? As séries anotadas neste treino serão perdidas.")) return;
    onClose();
  };

  function salvar() {
    const sets = blocos.flatMap((b) => {
      const uni = doisLados(b);
      return b.sets.map((s) => {
        const rd = Math.round(parse(s.repsD ?? "")), kd = parse(s.kgD || "0");
        const dir = uni && rd > 0 && Number.isFinite(kd) ? { kg: kd, reps: rd } : undefined;
        return { ex: b.ex, kg: parse(s.kg || "0"), reps: Math.round(parse(s.reps)) || 0, ...(dir ? { dir } : {}), ...(s.aq ? { aq: true } : {}) };
      }).filter((s) => (s.reps > 0 || !!s.dir || (s.aq && s.kg > 0)) && Number.isFinite(s.kg));
    });
    if (!sets.length && !temCardio && !blocos.length) return;
    try { if (chaveRascunho) localStorage.removeItem(chaveRascunho); } catch { /* ok */ }
    const pend = !rotId ? [] : blocos.filter((b) => !sets.some((s) => s.ex === b.ex)).map((b) => b.ex);
    const min = Math.round(parse(cMin));
    const cardio: Cardio | undefined = Number.isFinite(min) && min > 0 ? { tipo: cTipo.trim() || "Cardio", min } : undefined;
    const novo: Workout = { id: w?.id ?? "", date: data, routineId: rotId || undefined, note: nota.trim() || undefined, cardio, sets, pend, ...(w?.nome && !rotId ? { nome: w.nome } : {}) };
    let recs: string[] = [];
    const lados = [...new Set(sets.filter((s) => s.dir).map((s) => s.ex))];
    act(() => (recs.length ? `Recorde: ${recs.join(", ")}` : "Treino salvo"), (dd) => {
      const out = lados.reduce((a, e) => setUnilateral(a, e, true), saveWorkout(dd, novo));
      const salvo = fitOf(out).workouts.find((x) => (w ? x.id === w.id : x.date === data && x.sets.length === sets.length && x.sets[0]?.ex === sets[0]?.ex)) ?? novo;
      recs = recordesDe(out, salvo).map((r) => `${r.ex} (${r.tipo})`);
      return out;
    });
    onClose();
  }

  return (
    <Sheet open onClose={fechar} title={w ? "Treino" : "Novo treino"}>
      <div className="grid grid-cols-2 gap-2 mb-3">
        <label className="block min-w-0">
          <span className="block text-[13px] text-ink3 px-1 mb-1">Dia</span>
          <input type="date" value={data} max={localDay()} onChange={(e) => setData(e.target.value)} />
        </label>
        <label className="block min-w-0">
          <span className="block text-[13px] text-ink3 px-1 mb-1">Treino</span>
          <select value={rotId} onChange={(e) => trocarRotina(e.target.value)}>
            <option value="">Livre</option>
            {f.routines.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </select>
        </label>
      </div>
      {w && <RecordesDoTreino w={w} />}
      {rotina && (rotina.focus || rotina.minutes) && (
        <p className="text-[13px] text-ink3 px-1 -mt-1 mb-3">{[rotina.focus && `Ênfase: ${rotina.focus}`, rotina.minutes && `${rotina.minutes} min`].filter(Boolean).join(" · ")}</p>
      )}
      {blocos.map((b, i) => {
        const ult = lastSets(d, b.ex, data);
        const uni = doisLados(b);
        return (
          <div key={i} className="card p-3 mb-3">
            <div className="flex justify-between items-start gap-2">
              <button className="font-semibold text-left min-w-0 min-h-[40px]" onClick={() => setRenomear(b.ex)} aria-label={`Editar o nome de ${b.ex}`}>{b.ex} <span className="text-ink3 text-[13px]" aria-hidden>✎</span></button>
              <span className="flex items-center gap-1 shrink-0">
                <button className={`toque rounded-full px-2.5 h-8 text-[12px] font-semibold ${uni ? "bg-[var(--meu)] text-white" : "bg-fill text-ink3"}`} aria-pressed={uni}
                  aria-label="Anotar esquerdo e direito separados" onClick={() => trocaLados(i)}>E | D</button>
                <button className="toque text-ink3 text-[13px] px-1" onClick={() => setBlocos(blocos.filter((_, x) => x !== i))}>tirar</button>
              </span>
            </div>
            <div className="text-[12px] text-ink3 mb-2">
              {ult ? `última vez (${dataBR(ult.date).slice(0, 5)}): ${ult.sets.map((s) => `${fmtSerie(s)}${s.aq ? " (aq.)" : ""}`).join(", ")}` : "primeira vez"}
            </div>
            <HistoricoDeCargas ex={b.ex} antesDe={data} />
            <div className="grid grid-cols-[24px_1fr_1fr_40px_24px] gap-2 items-center">
              {b.sets.map((s, j) => (
                <div key={j} className="contents">
                  <span className="text-[13px] text-ink3 text-center">{s.aq ? "A" : validas(b.sets.slice(0, j + 1)).length}{uni ? "E" : ""}</span>
                  <input inputMode="decimal" className="num text-center !px-1" placeholder="kg" value={s.kg} onChange={(e) => set(i, j, { kg: e.target.value })} aria-label={`Carga da série ${j + 1}`} />
                  <input inputMode="numeric" className="num text-center !px-1" placeholder="reps" value={s.reps} onChange={(e) => set(i, j, { reps: e.target.value })} aria-label={`Repetições da série ${j + 1}`} />
                  <button type="button" aria-pressed={!!s.aq} aria-label={`Série ${j + 1} é aquecimento`} onClick={() => set(i, j, { aq: !s.aq })}
                    className={`h-9 rounded-xl text-[12px] font-semibold ${s.aq ? "bg-ok text-[#031a14]" : "bg-fill text-ink3"}`}>Aq</button>
                  <button className="toque text-ink3" aria-label="Tirar série" onClick={() => setBlocos(blocos.map((x, y) => (y === i ? { ...x, sets: x.sets.filter((_, z) => z !== j) } : x)))}>×</button>
                  {uni && (
                    <>
                      <span className="text-[13px] text-ink3 text-center -mt-1">{s.aq ? "A" : validas(b.sets.slice(0, j + 1)).length}D</span>
                      <input inputMode="decimal" className="num text-center !px-1 -mt-1" placeholder="kg" value={s.kgD ?? ""} onChange={(e) => set(i, j, { kgD: e.target.value })} aria-label={`Carga do lado direito na série ${j + 1}`} />
                      <input inputMode="numeric" className="num text-center !px-1 -mt-1" placeholder="reps" value={s.repsD ?? ""} onChange={(e) => set(i, j, { repsD: e.target.value })} aria-label={`Repetições do lado direito na série ${j + 1}`} />
                      <span /><span />
                    </>
                  )}
                </div>
              ))}
            </div>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <Button className="!h-9" onClick={() => setBlocos(blocos.map((x, y) => { if (y !== i) return x; return { ...x, sets: [...x.sets, novaSerie(x.sets)] }; }))}>+ série</Button>
              <Button className="!h-9" onClick={() => setBlocos(blocos.map((x, y) => (y === i ? { ...x, sets: [{ kg: "", reps: "", aq: true }, ...x.sets] } : x)))}>+ aquecimento</Button>
            </div>
            <p className="text-[11px] text-ink3 mt-1">Aq marcado = aquecimento, não conta nas séries da semana.{uni ? " E = esquerdo, D = direito, cada um com a sua carga." : ""}</p>
          </div>
        );
      })}
      {!rotId && !w && (() => {
        const falta = seriesFaltando(d);
        return falta.length > 0 ? (
          <div className="card p-3 mb-3">
            <div className="font-semibold">Séries que faltam na semana</div>
            <div className="text-[12px] text-ink3 mb-2">Toque num grupo para escolher o exercício.</div>
            <div className="flex flex-wrap gap-2">
              {falta.map((x) => (
                <button key={x.grupo} className="rounded-full bg-fill px-3 py-1.5 text-[14px]" onClick={() => { setGrupoAdd(x.grupo); setAdd(true); }}>
                  {x.grupo} <b>{x.falta}</b>
                </button>
              ))}
            </div>
          </div>
        ) : null;
      })()}
      <Button className="w-full mb-3" onClick={() => { setGrupoAdd(undefined); setAdd(true); }}>+ Exercício</Button>
      <div className="card p-3 mb-3">
        <div className="font-semibold mb-2">Cardio</div>
        <div className="grid grid-cols-[1fr_96px] gap-2">
          <input value={cTipo} onChange={(e) => setCTipo(e.target.value)} placeholder="Bike, esteira…" aria-label="Tipo de cardio" />
          <input inputMode="numeric" className="num text-center" value={cMin} onChange={(e) => setCMin(e.target.value)} placeholder={rotina?.cardio ? String(rotina.cardio.min) : "min"} aria-label="Minutos de cardio" />
        </div>
      </div>
      <label className="block mb-4">
        <span className="block text-[13px] text-ink3 px-1 mb-1">Anotação (como foi, dor, humor…)</span>
        <input value={nota} onChange={(e) => setNota(e.target.value)} />
      </label>
      {kgTreino > 0 && (
        <div className="card p-3 mb-3 text-center">
          <div className="text-[13px] text-ink2">Peso levantado neste treino</div>
          <div className="num text-[22px] font-bold">{fmtPeso(kgTreino)}</div>
          <LinhaEquivalencia dia={data} kg={kgTreino} className="text-[14px]" />
        </div>
      )}
      <div className="rodape pt-2 flex gap-2">
        {w && <Button tone="danger" className="flex-1" onClick={() => { act("Treino apagado", (dd) => deleteWorkout(dd, w.id)); onClose(); }}>Apagar</Button>}
        <Button tone="primary" className="flex-[2]" disabled={!total && !temCardio && !blocos.length} onClick={salvar}>Salvar {total ? `· ${contaSeries(total)}` : temCardio ? "· cardio" : ""}{aquec ? ` + ${aquec} aq.` : ""}</Button>
      </div>
      {renomear && <ExercicioSheet nome={renomear} onClose={() => setRenomear(null)} noTreino={blocos.map((b) => b.ex)}
        onRenomeado={(novo) => setBlocos((bs) => trocarNoTreino(bs, renomear, novo))} />}
      {add && <EscolherExercicio grupo={grupoAdd} onPick={(ex) => { setBlocos([...blocos, { ex, sets: preencher(d, ex) }]); setAdd(false); }} onClose={() => setAdd(false)} />}
    </Sheet>
  );
}

const paraCampo = (s: { kg: number; reps: number; aq?: boolean; dir?: { kg: number; reps: number } }) => ({ kg: String(s.kg).replace(".", ","), reps: s.reps ? String(s.reps) : "", ...(s.dir ? { kgD: String(s.dir.kg).replace(".", ","), repsD: String(s.dir.reps) } : {}), ...(s.aq ? { aq: true } : {}) });

/** Séries já preenchidas com o que você fez da última vez (ou 3 vazias). */
function preencher(d: ReturnType<typeof useData>, ex: string): Bloco["sets"] {
  const u = lastSets(d, ex);
  const uni = ehUnilateral(d, ex);
  return u ? u.sets.map(({ dir, ...s }) => paraCampo({ ...s, ...(uni && dir ? { dir } : {}) })) : [1, 2, 3].map(() => ({ kg: "", reps: "" }));
}

function EscolherExercicio({ onPick, onClose, grupo }: { onPick: (ex: string) => void; onClose: () => void; grupo?: string }) {
  const d = useData();
  const [q, setQ] = useState("");
  const [gNovo, setGNovo] = useState("");
  const meus = knownExercises(d);
  const outros = SUGESTOES.filter((s) => !meus.some((m) => m.toLowerCase() === s.toLowerCase()));
  const filtra = (xs: string[]) => xs.filter((x) => x.toLowerCase().includes(q.toLowerCase()) && (!grupo || grupoDe(d, x) === grupo));
  const parecidos = q.trim() ? parecidosCom(d, q.trim()) : [];
  return (
    <Sheet open onClose={onClose} title="Exercício">
      {grupo && <div className="text-[13px] text-ink3 px-1 mb-2">Mostrando só {grupo}.</div>}
      <input autoFocus placeholder="Buscar ou escrever um novo" value={q} onChange={(e) => setQ(e.target.value)} className="mb-3" />
      {q.trim() && !meus.concat(outros).some((x) => x.toLowerCase() === q.trim().toLowerCase()) && (
        <div className="card p-3 mb-3">
          <div className="text-[13px] text-ink3 mb-1">Grupo muscular de “{q.trim()}”</div>
          <select value={gNovo || grupoDe(d, q.trim())} onChange={(e) => setGNovo(e.target.value)} className="mb-2">
            {GRUPOS.map((g) => <option key={g}>{g}</option>)}
          </select>
          <Button tone="primary" className="w-full" onClick={() => { const x = q.trim(), g = gNovo || grupoDe(d, x); update((dd) => setExGroup(dd, x, g)); onPick(x); }}>Criar “{q.trim()}”</Button>
          {parecidos.length > 0 && (
            <>
              <div className="text-[13px] text-ink3 mt-3 mb-1">Ou use um parecido que já existe:</div>
              <div className="flex flex-wrap gap-2">
                {parecidos.map((p) => <button key={p} className="rounded-full bg-fill px-3 py-1.5 text-[14px]" onClick={() => onPick(p)}>{p}</button>)}
              </div>
            </>
          )}
        </div>
      )}
      {[["Os seus", filtra(meus)], ["Sugestões", filtra(outros)]].map(([titulo, lista]) => (lista as string[]).length > 0 && (
        <div key={titulo as string} className="mb-3">
          <div className="text-[13px] font-semibold text-ink2 px-1 mb-1">{titulo as string}</div>
          {agrupar(lista as string[], (x) => grupoDe(d, x)).map((g) => (
            <div key={g.grupo} className="mb-2">
              <div className="text-[12px] text-ink3 px-1 mb-0.5">{g.grupo}</div>
              <div className="card px-4">
                {g.itens.map((x, i) => {
                  const m = melhorSerie(d, x);
                  return (
                    <button key={x} onClick={() => onPick(x)} className={`w-full text-left py-3 flex items-baseline justify-between gap-3 ${i ? "border-t border-line" : ""}`}>
                      <span className="min-w-0">{x}</span>
                      {m && <span className="shrink-0 text-[12px] text-ink3 num">recorde {num(m.kg)} kg × {m.reps}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      ))}
    </Sheet>
  );
}

// ---------- peso ----------

export function PesoSheet({ onClose }: { onClose: () => void }) {
  const d = useData();
  const ws = fitOf(d).weights;
  const [kg, setKg] = useState(ws.length ? String(ws[ws.length - 1].kg).replace(".", ",") : "");
  const [dia, setDia] = useState(localDay());
  const n = parse(kg);
  return (
    <Sheet open onClose={onClose} title="Peso">
      <div className="flex gap-2 mb-3">
        <label className="flex-1 min-w-0"><span className="block text-[13px] text-ink3 px-1 mb-1">Peso (kg)</span>
          <input inputMode="decimal" autoFocus className="num text-[22px]" value={kg} onChange={(e) => setKg(e.target.value)} /></label>
        <label className="flex-1 min-w-0"><span className="block text-[13px] text-ink3 px-1 mb-1">Dia</span>
          <input type="date" value={dia} max={localDay()} onChange={(e) => setDia(e.target.value)} /></label>
      </div>
      <Button tone="primary" className="w-full" disabled={!Number.isFinite(n) || n < 20 || n > 400}
        onClick={() => { act(`Peso: ${num(n)} kg`, (dd) => logWeight(dd, n, dia)); onClose(); }}>Salvar</Button>
      {ws.length > 0 && (
        <div className="card px-4 mt-4">
          {[...ws].reverse().slice(0, 12).map((w, i) => (
            <div key={w.date} className={`flex items-center gap-3 py-2.5 ${i ? "border-t border-line" : ""}`}>
              <span className="flex-1 text-ink2">{dataBR(w.date)}</span>
              <span className="num font-semibold">{num(w.kg)} kg</span>
              <button className="toque text-ink3 px-1" aria-label="Apagar" onClick={() => act("Peso apagado", (dd) => deleteWeight(dd, w.date))}>×</button>
            </div>
          ))}
        </div>
      )}
    </Sheet>
  );
}

// ---------- progresso ----------

function Progresso() {
  const d = useData();
  const f = fitOf(d);
  const comHist = useMemo(() => knownExercises(d).filter((e) => exerciseHistory(d, e).length > 0), [d]);
  const [ex, setEx] = useState("");
  const atual = ex && comHist.includes(ex) ? ex : comHist[0] ?? "";
  const h = atual ? exerciseHistory(d, atual) : [];
  const porDia = new Map((atual ? sessoesDe(d, atual) : []).map((x) => [x.date, x.sets]));
  const meta = (d.goals ?? []).find((g) => g.kind === "weight");
  const vol = weeklyVolume(d, 8);
  const pesos = f.weights.slice(-40);
  return (
    <>
      <Section>Peso</Section>
      <Card>
        {pesos.length >= 2
          ? <TrendChart name="Peso" fmt={(v) => `${num(v)} kg`} goal={meta?.target} data={pesos.map((w) => ({ label: dataBR(w.date).slice(0, 5), value: w.kg }))} />
          : <div className="text-ink2">Registre pelo menos 2 pesos para ver o gráfico.</div>}
        {pesos.length >= 2 && <HistoricoDoPeso />}
      </Card>

      <PesoLevantado />

      <PorTreino />

      <Section>Cargas</Section>
      {comHist.length === 0 ? (
        <Card className="text-ink2">Registre treinos na aba Hoje e a evolução de cada exercício aparece aqui.</Card>
      ) : (
        <>
          <select aria-label="Exercício do gráfico" value={atual} onChange={(e) => setEx(e.target.value)} className="mb-3">
            {agrupar(comHist, (e) => grupoDe(d, e)).map((g) => (
              <optgroup key={g.grupo} label={g.grupo}>{g.itens.map((e) => <option key={e} value={e}>{e}</option>)}</optgroup>
            ))}
          </select>
          <Card>
            {h.length >= 2 && (
              <>
                <TrendChart name="1RM estimado" fmt={(v) => `${num(v)} kg`} data={h.map((x) => ({ label: dataBR(x.date).slice(0, 5), value: x.rm }))} />
                <div className="text-[14px] mt-1 mb-2">
                  Maior carga: <b>{num(h[0].kg)} → {num(h[h.length - 1].kg)} kg</b>
                  {h[h.length - 1].kg !== h[0].kg && <span className={h[h.length - 1].kg > h[0].kg ? "text-ok" : "text-alert"}> ({h[h.length - 1].kg > h[0].kg ? "+" : ""}{num(h[h.length - 1].kg - h[0].kg)} kg)</span>}
                </div>
              </>
            )}
            <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3 text-[12px] text-ink3 pb-1 border-b border-line">
              <span>Dia</span><span className="text-right">Carga</span><span className="text-right">1RM*</span><span className="text-right">Volume</span>
            </div>
            <div className="divide-y divide-line">
              {[...h].reverse().slice(0, 8).map((x) => (
                <div key={x.date} className="py-2 text-[14px]">
                  <div className="grid grid-cols-[1fr_auto_auto_auto] gap-x-3">
                    <span className="text-ink2">{dataBR(x.date).slice(0, 5)}</span>
                    <span className="text-right num">{num(x.kg)} kg</span>
                    <span className="text-right num">{num(x.rm)}</span>
                    <span className="text-right num text-ink2">{x.volume.toLocaleString("pt-BR")}</span>
                  </div>
                  <div className="text-[12px] text-ink3 num mt-0.5">{(porDia.get(x.date) ?? []).map(fmtSerie).join(", ")}</div>
                </div>
              ))}
            </div>
            <p className="text-[12px] text-ink3 mt-2">*1RM é a carga máxima estimada para 1 repetição. Volume = kg × repetições.</p>
          </Card>
        </>
      )}

      <Section>Constância</Section>
      <Card>
        <div className="text-[13px] text-ink2 mb-1">Treinos por semana (últimas 8)</div>
        <BarsChart name="Treinos" data={vol.map((v) => ({ label: v.label, value: v.treinos }))} color="var(--s3)" />
        <div className="text-[13px] text-ink2 mt-3 mb-1">Peso levantado por semana (kg): carga × repetições de todas as séries</div>
        <BarsChart name="Volume (kg)" color="var(--s4)" data={vol.map((v) => ({ label: v.label, value: v.volume }))} />
      </Card>
    </>
  );
}

/** Cada treino com todos os seus exercícios e um gráfico da carga de cada um ao longo dos dias. */
function PorTreino() {
  const d = useData();
  const f = fitOf(d);
  const [rid, setRid] = useState(f.routines[0]?.id ?? "");
  const r = f.routines.find((x) => x.id === rid) ?? f.routines[0];
  if (!r) return null;
  // exercícios da rotina + extras de qualquer dia que use ela + o que você já fez nela
  const extras = Object.entries(f.days).filter(([, v]) => v === r.id).flatMap(([wd]) => f.dayExtra?.[wd]?.extra ?? []);
  const feitos = f.workouts.filter((w) => w.routineId === r.id).flatMap((w) => w.sets.map((s) => s.ex));
  const exs = [...new Map([...r.exercises, ...extras, ...feitos].map((e) => [e.toLowerCase(), e])).values()];
  return (
    <>
      <Section>Por treino</Section>
      <select aria-label="Treino" value={r.id} onChange={(e) => setRid(e.target.value)} className="mb-3">
        {f.routines.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
      </select>
      <div className="flex flex-col gap-3">
        {exs.map((ex) => {
          const h = exerciseHistory(d, ex);
          const ult = h[h.length - 1];
          const melhor = melhorSerie(d, ex);
          const u = lastSets(d, ex);
          return (
            <Card key={ex}>
              <div className="flex justify-between items-baseline gap-2">
                <span className="font-semibold">{ex}</span>
                {melhor && <span className="text-[12px] text-ink3 shrink-0">recorde {num(melhor.kg)} kg × {melhor.reps}</span>}
              </div>
              {h.length === 0 ? (
                <div className="text-[13px] text-ink3 mt-1">Ainda sem registro. Faça o treino e anote a carga.</div>
              ) : (
                <>
                  <div className="text-[13px] text-ink2 mt-0.5">
                    Última vez ({dataBR(ult.date).slice(0, 5)}): {u ? u.sets.map(fmtSerie).join(", ") : ""}
                  </div>
                  {h.length >= 2 ? (
                    <div className="mt-2"><MiniTrend data={h.map((x) => ({ label: dataBR(x.date).slice(0, 5), value: x.kg }))} unit="kg" /></div>
                  ) : <div className="text-[12px] text-ink3 mt-1">Com o segundo treino aparece o gráfico.</div>}
                  {h.length >= 2 && (
                    <div className="text-[12px] text-ink3 flex justify-between mt-1">
                      <span>{dataBR(h[0].date).slice(0, 5)}: {num(h[0].kg)} kg</span>
                      <span className={ult.kg >= h[0].kg ? "text-ok" : "text-alert"}>{ult.kg >= h[0].kg ? "+" : ""}{num(ult.kg - h[0].kg)} kg</span>
                    </div>
                  )}
                </>
              )}
            </Card>
          );
        })}
      </div>
    </>
  );
}

/** A semana num anel grande, com séries e constância embaixo (corrida e água têm lugar próprio). */
function PainelDoTreino() {
  const d = useData();
  const ws = weekStats(d);
  const al = alvosOf(d);
  const feito = feitoNaSemana(d);
  const seriesFeitas = Object.values(feito.series).reduce((a, b) => a + b, 0);
  const seriesAlvo = Object.values(al.series).reduce((a, b) => a + b, 0);
  const cons = constancia(d, 4);
  const caixas = [
    { t: "Séries", v: String(seriesFeitas), de: `de ${seriesAlvo}`, a: seriesFeitas, b: seriesAlvo, cor: "var(--s1)" },
    ...(cons === null ? [] : [{ t: "Constância", v: `${cons}%`, de: "em 4 sem.", a: cons, b: 100, cor: "var(--s2)" }]),
  ];
  return (
    <div className="card p-4 mt-3 flex items-center gap-4">
      <Ring value={ws.feitos} max={Math.max(1, ws.previstos)} size={104} stroke={10} cor="var(--s4)">
        <span className="text-[24px] font-extrabold num leading-none">{ws.previstos ? `${ws.feitos}/${ws.previstos}` : ws.feitos}</span>
        <span className="text-[11px] text-ink3 mt-0.5">na semana</span>
      </Ring>
      <div className="flex-1 min-w-0 grid gap-3">
        {caixas.map((x) => (
          <div key={x.t}>
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 text-[13px]"><span className="text-ink2 shrink-0">{x.t}</span><span className="num shrink-0"><b>{x.v}</b> <span className="text-ink3">{x.de}</span></span></div>
            <div className="mt-1"><Progress value={x.a} max={Math.max(1, x.b)} color={x.cor} /></div>
          </div>
        ))}
        {!ws.previstos && <p className="text-[12px] text-ink3">Escolha seus dias na aba Plano para ter uma meta.</p>}
      </div>
    </div>
  );
}

// ---------- plano ----------

/** Seus exercícios, por grupo: toque num para corrigir o nome (muda em todo o histórico) ou o grupo. */
function MeusExercicios() {
  const d = useData();
  const [aberto, setAberto] = useState<string | null>(null);
  const [juntando, setJuntando] = useState(false);
  const [marcados, setMarcados] = useState<string[]>([]);
  const [confirmar, setConfirmar] = useState(false);
  const meus = knownExercises(d);
  if (!meus.length) return null;
  const escolhidos = marcados.filter((m) => meus.includes(m));
  const sair = () => { setJuntando(false); setMarcados([]); setConfirmar(false); };
  const marcar = (e: string) => setMarcados((m) => (m.includes(e) ? m.filter((x) => x !== e) : [...m, e]));
  return (
    <>
      <Section action={meus.length > 1 ? <button onClick={() => (juntando ? sair() : setJuntando(true))} className="text-link text-[15px] font-semibold">{juntando ? "Cancelar" : "Juntar"}</button> : undefined}>Meus exercícios</Section>
      <div className="text-[13px] text-ink3 px-1 mb-2">
        {juntando ? "Marque 2 ou mais que são o mesmo exercício com nomes diferentes." : "Toque para ver as cargas que você já fez, marcar esquerdo e direito ou corrigir o nome e o grupo."}
      </div>
      <div className="card px-4">
        {agrupar(meus, (e) => grupoDe(d, e)).map((g) => (
          <div key={g.grupo}>
            <div className="text-[12px] font-semibold text-ink3 uppercase tracking-wide pt-3">{g.grupo}</div>
            {g.itens.map((e) => (
              <button key={e} onClick={() => (juntando ? marcar(e) : setAberto(e))} aria-pressed={juntando ? escolhidos.includes(e) : undefined}
                className="w-full flex items-center gap-3 py-3 text-left border-t border-line first:border-t-0">
                {juntando && <span className={`w-6 h-6 shrink-0 rounded-full grid place-items-center text-[13px] ${escolhidos.includes(e) ? "bg-ok text-[#031a14]" : "border-2 border-line text-transparent"}`} aria-hidden>✓</span>}
                <span className="flex-1 min-w-0">
                  <span className="block line-clamp-2 leading-snug break-words">{e}</span>
                  {!juntando && (() => { const m = melhorSerie(d, e); return m ? <span className="block text-[12px] text-ink3 num">recorde {num(m.kg)} kg × {m.reps}</span> : null; })()}
                </span>
                {juntando ? <span className="text-[12px] text-ink3 shrink-0">{contaSeries(seriesDoExercicio(d, e))}</span> : <span className="text-ink3 text-xl" aria-hidden>›</span>}
              </button>
            ))}
          </div>
        ))}
      </div>
      {juntando && (
        <div className="sticky bottom-24 z-30 mt-3">
          <Button tone="primary" className="w-full" disabled={escolhidos.length < 2} onClick={() => setConfirmar(true)}>
            {escolhidos.length < 2 ? "Marque pelo menos 2" : `Juntar ${escolhidos.length} exercícios`}
          </Button>
        </div>
      )}
      {confirmar && escolhidos.length >= 2 && <JuntarSheet nomes={escolhidos} onClose={() => setConfirmar(false)} onFeito={sair} />}
      {aberto && <ExercicioSheet nome={aberto} onClose={() => setAberto(null)} />}
      <RecuperarNomes />
    </>
  );
}

/** Escolher o nome que fica ao juntar os exercícios marcados. */
function JuntarSheet({ nomes, onClose, onFeito }: { nomes: string[]; onClose: () => void; onFeito: () => void }) {
  const d = useData();
  // sugere o que tem mais séries anotadas
  const [fica, setFica] = useState(() => [...nomes].sort((a, b) => seriesDoExercicio(d, b) - seriesDoExercicio(d, a))[0]);
  const [outro, setOutro] = useState("");
  const final = outro.trim() || fica;
  const total = nomes.reduce((a, n) => a + seriesDoExercicio(d, n), 0);
  return (
    <Sheet open onClose={onClose} title="Juntar exercícios">
      <div className="text-[13px] text-ink3 px-1 mb-1">Qual nome fica?</div>
      <div className="card px-4 mb-3">
        {nomes.map((n, i) => (
          <label key={n} className={`flex items-center gap-3 py-3 ${i ? "border-t border-line" : ""}`}>
            <input type="radio" name="fica" checked={!outro.trim() && fica === n} onChange={() => { setFica(n); setOutro(""); }} className="!w-5 !h-5 shrink-0 accent-[var(--meu)]" />
            <span className="flex-1 min-w-0">{n}</span>
            <span className="text-[12px] text-ink3 shrink-0">{contaSeries(seriesDoExercicio(d, n))}</span>
          </label>
        ))}
      </div>
      <label className="block mb-3"><span className="block text-[13px] text-ink3 px-1 mb-1">Ou escreva outro nome</span>
        <input value={outro} onChange={(e) => setOutro(e.target.value)} placeholder="Nome certo" /></label>
      <p className="text-[13px] text-ink2 px-1 mb-3">{total === 1 ? "A série fica" : `As ${total} séries ficam`} em “{final}”, no histórico e nas rotinas.</p>
      <Button tone="primary" className="w-full" onClick={() => {
        act(`Juntei em “${final}”`, (dd) => juntarVarios(dd, nomes, final, fica));
        onClose(); onFeito();
      }}>Juntar</Button>
    </Sheet>
  );
}

/**
 * Corrigir o nome e o grupo de um exercício. Aberto de dentro de um treino, o padrão é trocar só
 * naquele treino. Juntar com outro exercício só acontece se você marcar.
 */
function ExercicioSheet({ nome, onClose, onRenomeado, noTreino }: { nome: string; onClose: () => void; onRenomeado?: (novo: string) => void; noTreino?: string[] }) {
  const d = useData();
  const [novo, setNovo] = useState(nome);
  const [grupo, setGrupo] = useState(grupoDe(d, nome));
  const [mexeuGrupo, setMexeuGrupo] = useState(false);
  const [escopo, setEscopo] = useState<"treino" | "tudo">(noTreino ? "treino" : "tudo");
  const [juntar, setJuntar] = useState(false);
  const limpo = novo.trim();
  const existente = knownExercises(d).find((e) => mesmoEx(e, limpo) && !mesmoEx(e, nome));
  const outro = nomeOcupado(d, nome, limpo);
  const repetido = escopo === "treino" && !!noTreino?.some((e) => mesmoEx(e, limpo) && !mesmoEx(e, nome));
  function salvar() {
    const final = existente ?? limpo;
    const grupoVale = mexeuGrupo || !existente;
    if (escopo === "treino") {
      if (grupoVale) update((dd) => setExGroup(dd, final, grupo));
      if (final !== nome) toast("Troquei só neste treino. Toque em Salvar para guardar");
    } else {
      act(final === nome ? "Exercício salvo" : `Agora é “${final}”`, (dd) => {
        const out = renomearExercicio(dd, nome, final, juntar);
        return grupoVale ? setExGroup(out, final, grupo) : out;
      });
    }
    if (final !== nome) onRenomeado?.(final);
    onClose();
  }
  return (
    <Sheet open onClose={onClose} title={noTreino ? "Editar exercício" : nome}>
      {!noTreino && (
        <>
          <HistoricoDeCargas ex={nome} todos />
          {sessoesDe(d, nome).length === 0 && <p className="text-[14px] text-ink3 px-1 mb-3">Ainda sem cargas anotadas neste exercício.</p>}
          <label className="flex items-center gap-3 card p-3 mb-4">
            <input type="checkbox" checked={ehUnilateral(d, nome)} onChange={(e) => update((dd) => setUnilateral(dd, nome, e.target.checked))} className="!w-5 !h-5 shrink-0 accent-[var(--meu)]" />
            <span className="text-[14px]">Unilateral: anotar esquerdo e direito separados</span>
          </label>
          <div className="text-[13px] font-semibold text-ink2 px-1 mb-2">Nome e grupo</div>
        </>
      )}
      <label className="block mb-3"><span className="block text-[13px] text-ink3 px-1 mb-1">Nome</span>
        <input value={novo} onChange={(e) => { setNovo(e.target.value); setJuntar(false); }} /></label>
      <label className="block mb-3"><span className="block text-[13px] text-ink3 px-1 mb-1">Grupo muscular</span>
        <select value={grupo} onChange={(e) => { setGrupo(e.target.value); setMexeuGrupo(true); }}>{GRUPOS.map((g) => <option key={g}>{g}</option>)}</select></label>
      {noTreino && (
        <div className="mb-3">
          <Segmented value={escopo} onChange={setEscopo} options={[{ value: "treino", label: "Só neste treino" }, { value: "tudo", label: "Histórico inteiro" }]} />
          <p className="text-[13px] text-ink3 px-1 mt-1">{escopo === "treino" ? "Os outros treinos continuam como estão." : "Muda em todos os treinos e rotinas."}</p>
        </div>
      )}
      {repetido && <div className="text-[13px] text-alert px-1 mb-3">Este treino já tem “{existente}”: as séries dos dois ficam juntas neste treino.</div>}
      {escopo === "tudo" && outro && (
        <label className="flex items-start gap-3 card p-3 mb-3">
          <input type="checkbox" checked={juntar} onChange={(e) => setJuntar(e.target.checked)} className="!w-5 !h-5 shrink-0 mt-0.5 accent-[var(--meu)]" />
          <span className="text-[14px]">Já existe “{outro}”. Marque para juntar os dois num só (o histórico se mistura).</span>
        </label>
      )}
      <Button tone="primary" className="w-full" disabled={!limpo || (escopo === "tudo" && !!outro && !juntar)} onClick={salvar}>Salvar</Button>
    </Sheet>
  );
}

/** Para quem teve exercícios juntados sem querer: volta os nomes a partir de um backup de antes. */
function RecuperarNomes() {
  return (
    <div className="mt-3 px-1">
      <p className="text-[13px] text-ink3 mb-2">Exercícios que se juntaram sem querer? Com um backup de antes, os nomes voltam. Nada mais muda.</p>
      <FilePick accept=".json,application/json" label="Recuperar nomes de um backup" className="w-full" onFile={async (f) => {
        try {
          const { data: antigo } = parseBackup(await f.text());
          const r = recuperarNomes(getData(), antigo);
          if (r.data === getData()) { toast("Esse backup não tem nomes diferentes dos de agora"); return; }
          act(`Nomes recuperados em ${r.treinos} treino${r.treinos === 1 ? "" : "s"}`, (dd) => recuperarNomes(dd, antigo).data);
        } catch (e) { toast(e instanceof Error ? e.message : "Não consegui ler o arquivo"); }
      }} />
    </div>
  );
}

const resumoRotina = (r: Routine) =>
  [r.focus && `ênfase ${r.focus}`, r.minutes && `${r.minutes} min`, r.cardio && `${r.cardio.tipo} ${r.cardio.min} min`, `${r.exercises.length} exercício${r.exercises.length === 1 ? "" : "s"}`].filter(Boolean).join(" · ");

function Plano() {
  const d = useData();
  const f = fitOf(d);
  const [dia, setDia] = useState<number | null>(null);
  const [rot, setRot] = useState<{ r: Routine | null; paraDia?: number } | null>(null);
  return (
    <>
      <Section>Semana</Section>
      <div className="card px-4">
        {ORDEM.map((wd, i) => {
          const pl = planForDay(d, wd);
          return (
            <button key={wd} onClick={() => setDia(wd)} className={`w-full flex items-center gap-3 py-3 text-left ${i ? "border-t border-line" : ""}`}>
              <span className="w-[72px] shrink-0 font-medium">{WEEKDAYS[wd]}</span>
              <span className="flex-1 min-w-0">
                {!pl ? <span className="text-ink3">Descanso</span> : (
                  <>
                    <span className="line-clamp-2 leading-snug break-words">{pl.name}</span>
                    <span className="block text-[12px] text-ink3 line-clamp-2 leading-snug break-words">
                      {pl.routine ? [pl.focus && `ênfase ${pl.focus}`, pl.minutes && `${pl.minutes} min`, pl.cardio && `${pl.cardio.tipo} ${pl.cardio.min} min`, `${pl.exercises.length} exercícios`].filter(Boolean).join(" · ") : "você escolhe os exercícios na hora"}
                    </span>
                  </>
                )}
              </span>
              <span className="text-ink3 text-xl" aria-hidden>›</span>
            </button>
          );
        })}
      </div>
      <p className="text-[13px] text-ink3 px-1 mt-2">Toque num dia para mudar entre descanso e treino e escolher a rotina.</p>

      <MeusExercicios />


      <Section>Rotinas</Section>
      <div className="card px-4">
        {agrupar(f.routines, (r) => grupoDaRotina(d, r)).map((g) => (
          <div key={g.grupo}>
            <div className="text-[12px] font-semibold text-ink3 uppercase tracking-wide pt-3">{g.grupo}</div>
            {g.itens.map((r) => (
              <button key={r.id} onClick={() => setRot({ r })} className="w-full flex items-center gap-3 py-3 text-left border-t border-line first:border-t-0">
                <span className="flex-1 min-w-0">
                  <span className="block">{r.name}</span>
                  <span className="block text-[12px] text-ink3 line-clamp-2 leading-snug break-words">{r.exercises.join(", ") || "sem exercícios"}</span>
                </span>
                <span className="text-ink3 text-xl" aria-hidden>›</span>
              </button>
            ))}
          </div>
        ))}
        <button className={`w-full text-left py-3 text-link font-semibold ${f.routines.length ? "border-t border-line" : ""}`} onClick={() => setRot({ r: null })}>+ Nova rotina</button>
      </div>

      <Section>Agenda</Section>
      <Card>
        <label className="flex items-center justify-between gap-3 mb-3">
          <span>Horário do treino</span>
          <input type="time" value={f.time} className="!w-32" onChange={(e) => e.target.value && act("Horário salvo", (dd) => setTrainingTime(dd, e.target.value))} />
        </label>
        <Button tone="primary" className="w-full" disabled={!Object.keys(f.days).length} onClick={async () => {
          const ok = await shareFile(new File([buildIcs(d)], "treino-semanal.ics", { type: "text/calendar" }));
          if (ok) toast("Abra o arquivo e toque em Adicionar tudo");
        }}>Colocar na agenda do iPhone (.ics)</Button>
        <p className="text-[13px] text-ink3 mt-2">Cria um evento por semana em cada dia de treino, com a duração da rotina e aviso 30 minutos antes. Se mudar os dias, exporte de novo e apague os antigos na Agenda.</p>
      </Card>
      {dia !== null && (
        <DiaSheet wd={dia} onClose={() => setDia(null)}
          onEditar={(r) => { setDia(null); setRot({ r }); }} onNova={(wd) => { setDia(null); setRot({ r: null, paraDia: wd }); }} />
      )}
      {rot && <RotinaForm r={rot.r} paraDia={rot.paraDia} onClose={() => setRot(null)} />}
    </>
  );
}

/** Um dia da semana: descanso ou treino, qual rotina e os ajustes daquele dia (ênfase, tempo, cardio, exercícios a mais). */
function DiaSheet({ wd, onClose, onEditar, onNova }: { wd: number; onClose: () => void; onEditar: (r: Routine) => void; onNova: (wd: number) => void }) {
  const d = useData();
  const f = fitOf(d);
  const v = f.days[String(wd)];
  const treina = v !== undefined;
  const e = f.dayExtra?.[String(wd)] ?? {};
  const rotina = f.routines.find((r) => r.id === v);
  const [foco, setFoco] = useState(e.focus ?? "");
  const [min, setMin] = useState(e.minutes ? String(e.minutes) : "");
  const [cMin, setCMin] = useState(e.cardio ? String(e.cardio.min) : "");
  const [extra, setExtra] = useState<string[]>(e.extra ?? []);
  const [add, setAdd] = useState(false);
  const escolher = (id: string | null) => act("Agenda atualizada", (dd) => setTrainingDay(dd, wd, id));
  function pronto() {
    const m = Math.round(parse(min)), c = Math.round(parse(cMin));
    update((dd) => setDayExtra(dd, wd, treina ? {
      focus: foco.trim() || undefined, minutes: Number.isFinite(m) && m > 0 ? m : undefined,
      cardio: Number.isFinite(c) && c > 0 ? { tipo: e.cardio?.tipo ?? rotina?.cardio?.tipo ?? "Bike", min: c } : undefined, extra,
    } : null));
    onClose();
  }
  return (
    <Sheet open onClose={pronto} title={WEEKDAYS[wd]}>
      <Segmented value={treina ? "treino" : "rest"} onChange={(x) => escolher(x === "rest" ? null : v ?? "")}
        options={[{ value: "rest", label: "Descanso" }, { value: "treino", label: "Treino" }]} />
      {treina && (
        <>
          <div className="text-[13px] text-ink3 px-1 mt-4 mb-1.5">Qual treino</div>
          <div className="card px-4">
            <button onClick={() => escolher("")} className="w-full flex items-center gap-3 py-3 text-left">
              <span className="flex-1">Treino livre<span className="block text-[12px] text-ink3">você escolhe os exercícios na hora</span></span>
              {v === "" && <span className="text-ok font-bold">✓</span>}
            </button>
            {f.routines.map((r) => (
              <div key={r.id} className="flex items-center gap-3 py-3 border-t border-line">
                <button onClick={() => escolher(r.id)} className="flex-1 min-w-0 text-left">
                  <span className="line-clamp-2 leading-snug break-words">{r.name}</span>
                  <span className="block text-[12px] text-ink3 line-clamp-2 leading-snug break-words">{resumoRotina(r)}</span>
                </button>
                {v === r.id && <span className="text-ok font-bold">✓</span>}
                <button className="text-link text-[13px] font-semibold px-1" onClick={() => onEditar(r)}>Editar</button>
              </div>
            ))}
          </div>
          <Button className="w-full mt-3" onClick={() => onNova(wd)}>+ Nova rotina para {WEEKDAYS[wd].toLowerCase()}</Button>

          <div className="text-[13px] text-ink3 px-1 mt-5 mb-1.5">Só neste dia ({WEEKDAYS[wd].toLowerCase()})</div>
          <div className="card p-3">
            <div className="grid grid-cols-2 gap-2 mb-3">
              <label className="block min-w-0"><span className="block text-[12px] text-ink3 px-1 mb-1">Ênfase</span>
                <input value={foco} onChange={(x) => setFoco(x.target.value)} placeholder={rotina?.focus ?? "Ex.: ombro"} /></label>
              <label className="block min-w-0"><span className="block text-[12px] text-ink3 px-1 mb-1">Tempo (min)</span>
                <input inputMode="numeric" className="num" value={min} onChange={(x) => setMin(x.target.value)} placeholder={rotina?.minutes ? String(rotina.minutes) : "60"} /></label>
            </div>
            <label className="block mb-3"><span className="block text-[12px] text-ink3 px-1 mb-1">Cardio (min)</span>
              <input inputMode="numeric" className="num" value={cMin} onChange={(x) => setCMin(x.target.value)} placeholder={rotina?.cardio ? `${rotina.cardio.tipo} ${rotina.cardio.min}` : "0"} /></label>
            <div className="text-[12px] text-ink3 px-1 mb-1">Exercícios a mais neste dia</div>
            {extra.map((x, i) => (
              <div key={x + i} className="flex items-center gap-2 py-2 border-t border-line">
                <span className="flex-1 min-w-0 line-clamp-2 leading-snug break-words">{x}</span>
                <button className="toque text-ink3 px-2" aria-label="Tirar" onClick={() => setExtra(extra.filter((_, y) => y !== i))}>×</button>
              </div>
            ))}
            <Button className="w-full mt-2 !h-9" onClick={() => setAdd(true)}>+ Exercício só neste dia</Button>
          </div>
        </>
      )}
      <Button tone="primary" className="w-full mt-4" onClick={pronto}>Pronto</Button>
      {add && <EscolherExercicio onPick={(x) => { setExtra([...extra, x]); setAdd(false); }} onClose={() => setAdd(false)} />}
    </Sheet>
  );
}

function RotinaForm({ r, paraDia, onClose }: { r: Routine | null; paraDia?: number; onClose: () => void }) {
  const [nome, setNome] = useState(r?.name ?? "");
  const [foco, setFoco] = useState(r?.focus ?? "");
  const [min, setMin] = useState(r?.minutes ? String(r.minutes) : "");
  const [cTipo, setCTipo] = useState(r?.cardio?.tipo ?? "Bike");
  const [cMin, setCMin] = useState(r?.cardio ? String(r.cardio.min) : "");
  const [exs, setExs] = useState<string[]>(r?.exercises ?? []);
  const [add, setAdd] = useState(false);
  const dd0 = useData();
  const [grupo, setGrupo] = useState(r?.group ?? "");
  const grupoAuto = grupoDaRotina(dd0, { id: "", name: nome, exercises: exs });
  return (
    <Sheet open onClose={onClose} title={r?.id ? "Editar rotina" : "Nova rotina"}>
      <label className="block mb-3"><span className="block text-[13px] text-ink3 px-1 mb-1">Nome</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Ex.: Peito, tríceps e ombro" /></label>
      <label className="block mb-3"><span className="block text-[13px] text-ink3 px-1 mb-1">Grupo muscular</span>
        <select value={grupo || grupoAuto} onChange={(e) => setGrupo(e.target.value)}>{GRUPOS.map((g) => <option key={g}>{g}</option>)}</select></label>
      <div className="grid grid-cols-2 gap-2 mb-3">
        <label className="block min-w-0"><span className="block text-[13px] text-ink3 px-1 mb-1">Ênfase</span>
          <input value={foco} onChange={(e) => setFoco(e.target.value)} placeholder="Ex.: ombro" /></label>
        <label className="block min-w-0"><span className="block text-[13px] text-ink3 px-1 mb-1">Tempo (min)</span>
          <input inputMode="numeric" className="num" value={min} onChange={(e) => setMin(e.target.value)} placeholder="60" /></label>
      </div>
      <div className="grid grid-cols-[1fr_96px] gap-2 mb-3 items-end">
        <label className="block min-w-0"><span className="block text-[13px] text-ink3 px-1 mb-1">Cardio</span>
          <input value={cTipo} onChange={(e) => setCTipo(e.target.value)} placeholder="Bike" /></label>
        <label className="block"><span className="block text-[13px] text-ink3 px-1 mb-1">Minutos</span>
          <input inputMode="numeric" className="num text-center" value={cMin} onChange={(e) => setCMin(e.target.value)} placeholder="0" /></label>
      </div>
      <div className="text-[13px] text-ink3 px-1 mb-1.5">Exercícios, na ordem</div>
      <div className="card px-4 mb-3">
        {exs.map((e, i) => (
          <div key={e + i} className={`flex items-center gap-2 py-2.5 ${i ? "border-t border-line" : ""}`}>
            <span className="flex-1 min-w-0 line-clamp-2 leading-snug break-words">{e}</span>
            <button className="toque text-ink3 px-2" aria-label="Subir" disabled={!i} onClick={() => setExs(exs.map((x, y) => (y === i - 1 ? exs[i] : y === i ? exs[i - 1] : x)))}>↑</button>
            <button className="toque text-ink3 px-2" aria-label="Tirar" onClick={() => setExs(exs.filter((_, y) => y !== i))}>×</button>
          </div>
        ))}
        {!exs.length && <div className="py-3 text-ink3">Nenhum exercício ainda.</div>}
      </div>
      <Button className="w-full mb-4" onClick={() => setAdd(true)}>+ Exercício</Button>
      <div className="rodape pt-2 flex gap-2">
        {r?.id && <Button tone="danger" className="flex-1" onClick={() => { act("Rotina apagada", (dd) => deleteRoutine(dd, r.id)); onClose(); }}>Apagar</Button>}
        <Button tone="primary" className="flex-[2]" disabled={!nome.trim()} onClick={() => {
          const cm = Math.round(parse(cMin)), tm = Math.round(parse(min));
          act("Rotina salva", (dd) => {
            let out = saveRoutine(dd, {
              id: r?.id ?? "", name: nome.trim(), exercises: exs, focus: foco.trim() || undefined, group: grupo || undefined,
              minutes: Number.isFinite(tm) && tm > 0 ? tm : undefined, cardio: Number.isFinite(cm) && cm > 0 ? { tipo: cTipo.trim() || "Cardio", min: cm } : undefined,
            });
            // rotina nova criada a partir de um dia da semana: já fica nesse dia
            if (paraDia !== undefined) {
              const antes = new Set(fitOf(dd).routines.map((x) => x.id));
              const nova = fitOf(out).routines.find((x) => !antes.has(x.id));
              if (nova) out = setTrainingDay(out, paraDia, nova.id);
            }
            return out;
          });
          onClose();
        }}>Salvar</Button>
      </div>
      {add && <EscolherExercicio onPick={(x) => { setExs([...exs, x]); setAdd(false); }} onClose={() => setAdd(false)} />}
    </Sheet>
  );
}

/** Dentro do exercício do treino: o que você já levantou nele, com gráfico de linha da carga e o recorde. */
function HistoricoDeCargas({ ex, antesDe, todos }: { ex: string; antesDe?: string; todos?: boolean }) {
  const d = useData();
  const ss = sessoesDe(d, ex, antesDe);
  const melhor = melhorSerie(d, ex);
  if (!ss.length) return null;
  const rotulo = (x: string) => dataBR(x).slice(0, 5);
  return (
    <Expandir aberto={todos} className={todos ? "card p-3 mb-3 text-[14px]" : "mb-2 text-[14px]"} titulo={`Histórico de cargas (${ss.length} treino${ss.length === 1 ? "" : "s"})`}>
      <div className="mt-1">
        {melhor && <div className="text-[13px] text-ink2 mb-1">Recorde: <b>{num(melhor.kg)} kg × {melhor.reps}</b> em {rotulo(melhor.date)}</div>}
        {ss.length >= 2 && <MiniTrend data={ss.slice(todos ? -30 : -12).map((x) => ({ label: rotulo(x.date), value: x.kg }))} unit="kg" />}
        <div className="divide-y divide-line">
          {[...ss].reverse().slice(0, todos ? 60 : 6).map((x) => (
            <div key={x.date} className="flex justify-between gap-3 py-1.5 text-[13px]">
              <span className="text-ink3 shrink-0">{rotulo(x.date)}</span>
              <span className="num text-right min-w-0">{x.sets.map(fmtSerie).join(", ")}</span>
            </div>
          ))}
        </div>
      </div>
    </Expandir>
  );
}

/** Ao abrir um treino salvo: quais recordes ele bateu, e o que era antes. */
function RecordesDoTreino({ w }: { w: Workout }) {
  const d = useData();
  const rs = recordesDe(d, w);
  if (!rs.length) return <p className="text-[13px] text-ink3 px-1 -mt-1 mb-3">Nenhum recorde neste treino.</p>;
  return (
    <div className="card p-3 mb-3">
      <div className="flex items-center gap-2 font-semibold text-ok"><Icone n="trofeu" tam={16} />{rs.length === 1 ? "Recorde neste treino" : `${rs.length} recordes neste treino`}</div>
      {rs.map((r) => (
        <div key={r.ex} className="text-[14px] mt-1.5">
          <b>{r.ex}</b>: {r.tipo}
          <span className="block text-[13px] text-ink2 num">{num(r.kg)} kg × {r.reps} (antes {num(r.antes.kg)} kg × {r.antes.reps})</span>
        </div>
      ))}
    </div>
  );
}

/** Peso do corpo: gráfico em linha e a lista de todos os registros, com a diferença para o anterior. */
function HistoricoDoPeso() {
  const d = useData();
  const ws = fitOf(d).weights;
  return (
    <Expandir className="mt-3 text-[14px]" titulo={`Histórico (${ws.length} registros)`}>
      <div className="mt-1">
        <MiniTrend data={ws.slice(-30).map((x) => ({ label: dataBR(x.date).slice(0, 5), value: x.kg }))} unit="kg" nome="Peso" />
        <div className="divide-y divide-line">
          {[...ws].reverse().slice(0, 60).map((x, i, arr) => {
            const ant = arr[i + 1];
            const dif = ant ? x.kg - ant.kg : 0;
            return (
              <div key={x.date} className="flex justify-between gap-3 py-1.5 text-[13px]">
                <span className="text-ink3">{dataBR(x.date)}</span>
                <span className="num"><b>{num(x.kg)} kg</b>{ant && dif !== 0 && <span className="text-ink3"> ({dif > 0 ? "+" : "−"}{num(Math.abs(dif), 2)})</span>}</span>
              </div>
            );
          })}
        </div>
      </div>
    </Expandir>
  );
}
