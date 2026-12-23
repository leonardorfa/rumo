"use client";

import { useMemo, useState } from "react";
import { catName, typeOf } from "@/lib/categories";
import { brl, brl0, daysInMonth, localDay, monthName, shiftMonth } from "@/lib/format";
import { computeScenarios } from "@/lib/projections";
import { byCategory, cumulative, envelopes, fluxoDoMes, isMyVariableSpend, ofMonth, variableSpend } from "@/lib/stats";
import { billPaid, categoryTable, netWorthHistory, priceChanges, recurringSuggestions, safeToSpend, mesAnterior } from "@/lib/insights";
import { saveBackup, temDados } from "@/lib/backup";
import { billActive, cdbNet, changesSinceBackup, fatherPending, moneyParts, cdbPerDay, dismissPrice, dismissRecurring, monthKey, parcela, projectionInput, toggleBillPaid, update, useData } from "@/lib/store";
import { fitOf, weekStats } from "@/lib/life";
import { metasEmDestaque } from "@/lib/metas";
import type { Data, Tx } from "@/lib/types";
import { Bars3D, CategoryBars, CategoryDonut, CumulativeChart, FluxoChart, type CatDatum } from "./charts";
import { CoresSheet } from "./Cores";
import { noLucroAlvo, posicao } from "@/lib/cripto";
import { TxList, TxRow, TxSheet } from "./Tx";
import Revisar from "./Revisar";
import { ReceberCard } from "./Receber";
import { IconeCategoria, IconeMeta } from "./Marca";
import { Icone, type NomeIcone } from "./Icones";
import { act, Button, Card, Expandir, Money, MonthSwitcher, Progress, Section, Segmented, Sheet, toast } from "./ui";

export default function Home({ month, setMonth, hidden, setHidden, goExtrato, goMeta, goCdb, goPai, goTreino, goMais }: {
  month: string; setMonth: (m: string) => void; hidden: boolean; setHidden: (h: boolean) => void;
  goExtrato: () => void; goMeta: () => void; goCdb: () => void; goPai: () => void; goTreino: () => void; goMais: () => void;
}) {
  const d = useData();
  const customs = d.config.customCats;
  const [cat, setCat] = useState<string | null>(null);
  const [open, setOpen] = useState<Tx | null>(null);
  const [todas, setTodas] = useState(false);
  const [revisar, setRevisar] = useState(false);
  const [explDist, setExplDist] = useState(false);
  const [explMeta, setExplMeta] = useState(false);
  const [grafico, setGrafico] = useState<"rosca" | "2d" | "3d">(() => { try { const v = localStorage.getItem("grafico-cat"); return v === "2d" || v === "3d" ? v : "rosca"; } catch { return "rosca"; } });
  const mudaGrafico = (g: "rosca" | "2d" | "3d") => { setGrafico(g); try { localStorage.setItem("grafico-cat", g); } catch { /* ok */ } };

  const parts = moneyParts(d);
  const pendentes = fatherPending(d);
  const meu = parts.total;
  const cenarios = useMemo(() => computeScenarios(projectionInput(d)), [d]);
  // a barra de gasto segue o cenário escolhido em Metas (Teto, Seu ritmo ou Econômico)
  const escolhido = (() => { try { return localStorage.getItem("cenario-meta"); } catch { return null; } })();
  const cen = cenarios.find((c) => c.key === escolhido) ?? cenarios[0];
  const teto = Math.max(0, cenarios[0].monthlyVariable);
  const limite = Math.max(0, cen.monthlyVariable);
  const nomeLimite = cen.key === "teto" ? "Teto do mês" : `Limite · ${cen.label}`;
  const monthTxs = useMemo(() => ofMonth(d.txs, month), [d.txs, month]);
  const spent = variableSpend(monthTxs);
  const prev = shiftMonth(month, -1);
  const prevSpent = useMemo(() => variableSpend(mesAnterior(d.txs, month)), [d.txs, month]);
  const isNow = month === monthKey();
  const daysLeft = isNow ? daysInMonth(month) - new Date().getDate() + 1 : 0;
  const review = useMemo(() => d.txs.filter((t) => t.review).length, [d.txs]);
  // variação do "meu dinheiro" contra o fim do mês passado (refeito pelo extrato)
  const variacao = useMemo(() => {
    const h = netWorthHistory(d, 2);
    return h.length > 1 && h[0].value > 0 ? Math.round(((h[h.length - 1].value - h[0].value) / h[0].value) * 1000) / 10 : null;
  }, [d]);

  // Top 5 categorias + "Outros", para a rosca e as barras.
  const cats: CatDatum[] = useMemo(() => {
    const all = byCategory(monthTxs).map((c) => ({ key: c.key, name: catName(c.key, customs), icon: catName(c.key, customs).slice(0, 4), value: Math.round(c.value) }));
    if (all.length <= 6) return all;
    const rest = all.slice(5).reduce((s, c) => s + c.value, 0);
    return [...all.slice(0, 5), { key: "__outros", name: "Outros", icon: "Outr", value: Math.round(rest) }];
  }, [monthTxs, customs]);

  const tabela = useMemo(() => categoryTable(d.txs, month), [d.txs, month]);
  const fluxo = useMemo(() => fluxoDoMes(d.txs, month, isNow), [d.txs, month, isNow]);
  const abrirCat = (k: string) => (k === "__outros" ? setTodas(true) : setCat(k));
  const livre = isNow ? safeToSpend(d, teto) : null;
  const alertas = isNow ? envelopes(d, month, teto).filter((e) => e.budget > 0 && e.spent >= e.budget * (d.config.prefs.alertPct / 100)) : [];
  const recent = useMemo(() => [...d.txs].filter((t) => t.category !== "pay_card").sort((a, b) => (a.date < b.date ? 1 : -1)).slice(0, 5), [d.txs]);
  const spentDiff = prevSpent ? Math.round(((spent - prevSpent) / prevSpent) * 100) : null;
  const nome = d.config.prefs.name;

  return (
    <div>
      <header className="flex items-center justify-between gap-3 pt-3 pb-3">
        <div className="min-w-0">
          <h1 className="text-[24px] font-bold leading-tight truncate">Olá{nome ? `, ${nome}` : ""}!</h1>
          <p className="text-[14px] text-ink2">Que tal evoluir hoje?</p>
        </div>
        <button onClick={goMais} aria-label="Abrir Mais" className="w-11 h-11 shrink-0 rounded-full btn-primary grid place-items-center font-bold">
          {nome ? nome.slice(0, 2).toUpperCase() : <Icone n="usuario" tam={20} />}
        </button>
      </header>

      <AvisoBackup d={d} />

      <div className="hero card p-4">
        <div className="flex items-center gap-2 text-white/75 text-[14px] font-medium">
          Meu dinheiro total
          <button aria-label={hidden ? "Mostrar valores" : "Esconder valores"} onClick={() => setHidden(!hidden)} className="grid place-items-center w-9 h-9 -my-2 text-white/80">
            <Icone n={hidden ? "olhoFechado" : "olho"} tam={19} />
          </button>
        </div>
        <div className="flex items-baseline justify-between gap-2 flex-wrap">
          <Money v={meu} count className="text-[34px] leading-tight font-extrabold" />
          {variacao !== null && !hidden && (
            <span className={`text-[13px] font-semibold ${variacao >= 0 ? "text-[#4ade9f]" : "text-[#ff8b9b]"}`}>
              {variacao > 0 ? "▲ +" : variacao < 0 ? "▼ " : ""}{Math.abs(variacao).toLocaleString("pt-BR")}% no mês
            </span>
          )}
        </div>
        <SplitBar d={d} />
        {parts.paiGuardado > 0 && (
          <button onClick={goPai} className="mt-1.5 w-full flex items-center gap-2 min-h-[36px] text-left text-[13px] font-medium" style={{ color: "color-mix(in srgb, var(--barra-pai) 55%, #fff)" }}>
            <Icone n="atencao" tam={17} />
            <span className="flex-1">Você deve ao seu pai: <Money v={parts.paiGuardado} /></span>
            <Icone n="seta" tam={15} />
          </button>
        )}
        <Expandir titulo={<span className="text-[12px] text-white/70 font-medium">{d.config.balanceDate ? `Saldo do extrato de ${new Date(d.config.balanceDate + "T12:00:00").toLocaleDateString("pt-BR")}` : "Importe um extrato para começar"}</span>} className="mt-2 [&>button]:text-white/70">
          <ComoCalcula d={d} />
        </Expandir>
      </div>

      <div className="flex items-center justify-between mt-5 mb-2 px-1">
        <h2 className="text-[17px] font-semibold">No mês</h2>
        <MonthSwitcher month={month} onChange={setMonth} max={monthKey()} />
      </div>
      <Card onClick={() => setExplMeta(true)}>
        <div className="flex items-stretch gap-3">
          <div className="flex-1 min-w-0">
            <div className="text-[13px] text-ink2">Gasto no dia a dia</div>
            <div className="num leading-tight">
              <Money v={spent} className="text-[22px] font-bold" />
              <span className="text-[14px] text-link font-semibold"> de {hidden ? "••••" : brl0(limite)}</span>
            </div>
            <div className="mt-2"><Progress value={spent} max={limite} /></div>
          </div>
          <div className="rounded-2xl bg-fill px-3 py-2 text-right grid content-center shrink-0 max-w-[45%]">
            <Money v={limite - spent >= 0 ? limite - spent : spent - limite} className={`text-[17px] font-bold ${limite - spent < 0 ? "text-alert" : ""}`} />
            <div className="text-[11px] text-ink2">{limite - spent < 0 ? "acima do limite" : isNow ? "para gastar" : "sobraram"}</div>
          </div>
        </div>
        <div className="flex items-center justify-between gap-2 mt-2 text-[12px] text-ink3">
          <span className="truncate">{nomeLimite}{spentDiff !== null && !hidden ? ` · ${spentDiff > 0 ? "+" : ""}${spentDiff}% vs ${monthName(prev).toLowerCase().slice(0, isNow ? 3 : 20)}${isNow ? ` até dia ${new Date().getDate()}` : ""}` : ""}</span>
          {isNow && <span className="shrink-0 flex items-center gap-1"><Icone n="relogio" tam={13} />{daysLeft} dia{daysLeft === 1 ? "" : "s"}</span>}
        </div>
      </Card>

      {livre && (
        <Card className="mt-3">
          <div className="flex items-center gap-3">
            <span className="ic-quadro w-11 h-11" style={{ ["--cor" as string]: "var(--ok)" }}><Icone n="carteira" /></span>
            <span className="flex-1 min-w-0">
              <span className="block text-[13px] text-ink2">Dá para gastar hoje</span>
              <Money v={livre.porDia} className="block text-[24px] leading-tight font-bold text-ok" />
            </span>
            <span className="text-right text-[12px] text-ink3 shrink-0">no mês, até<br /><Money v={livre.livre} className="text-ink2 font-semibold" /></span>
          </div>
          <p className="text-[12px] text-ink3 mt-2">
            {livre.pelaConta
              ? <>Limitado pelo que há na conta{livre.aPagar ? <>, já separando <Money v={livre.aPagar} /> de contas e parcelas</> : ""}.</>
              : livre.aPagar
                ? <>Contas e parcelas a pagar (<Money v={livre.aPagar} />) já estão separadas.</>
                : "Cabe no limite e na conta."}
            {d.config.balanceDate && Date.now() - Date.parse(d.config.balanceDate) > 8 * 86400000 && <span className="text-alert"> O extrato está desatualizado: importe o novo.</span>}
          </p>
        </Card>
      )}

      <MetasPrioritarias d={d} goMeta={goMeta} />
      <TreinoDaSemana d={d} goTreino={goTreino} />

      {pendentes.length > 0 && (
        <Atalho icone="usuario" cor="var(--pai)" onClick={goPai} titulo={`${pendentes.length} lançamento${pendentes.length === 1 ? "" : "s"} do seu pai fora do crédito`} texto="Enquanto não entrarem, o total não mostra a conta entre vocês. Toque para acertar." />
      )}
      {review > 0 && (
        <Atalho icone="interrogacao" cor="var(--s2)" onClick={() => setRevisar(true)} titulo={`${review} para revisar`} texto="Uma por vez, arrastando. O app aprende." />
      )}
      <ReceberCard />
      {noLucroAlvo(d).length > 0 && (
        <Atalho icone="trofeu" cor="var(--ok)" onClick={goCdb} titulo="Meta de lucro batida" texto={noLucroAlvo(d).map((c) => `${c.symbol} ${posicao(c).pct.toLocaleString("pt-BR")}%`).join(" · ")} />
      )}

      {alertas.length > 0 && (
        <Card className="mt-3" onClick={goMeta}>
          <div className="text-[15px] font-semibold mb-2">Áreas no limite</div>
          {alertas.map((e) => {
            const pct = Math.round((e.spent / e.budget) * 100);
            return (
              <div key={e.id} className="mb-2">
                <div className="flex justify-between text-[14px] mb-1">
                  <span className="truncate">{e.label}</span>
                  <span className={pct >= 100 ? "text-alert font-semibold" : "text-ink2"}>{pct}%</span>
                </div>
                <Progress value={e.spent} max={e.budget} />
              </div>
            );
          })}
          <div className="text-[13px] text-link font-semibold">Remanejar em Metas ›</div>
        </Card>
      )}

      {fluxo.dias.length > 1 && (fluxo.entradas > 0 || fluxo.saidas > 0) && (
        <>
          <Section>Fluxo de caixa</Section>
          <Card>
            <div className="grid grid-cols-3 gap-2 text-[12px] text-ink3 mb-2">
              <span>Entradas<Money v={fluxo.entradas} className="block text-ok font-bold text-[clamp(12px,3.7vw,14px)]" /></span>
              <span>Saídas<Money v={fluxo.saidas} className="block text-ink font-bold text-[clamp(12px,3.7vw,14px)]" /></span>
              <span className="text-right">Sobra<Money v={fluxo.sobra} signed className="block text-ink font-bold text-[clamp(12px,3.7vw,14px)]" /></span>
            </div>
            <FluxoChart data={fluxo.dias} />
          </Card>
        </>
      )}

      {cats.length > 0 && (
        <>
          <Section>Gasto por categoria</Section>
          <Segmented value={grafico} onChange={mudaGrafico} options={[{ value: "rosca", label: "Rosca" }, { value: "2d", label: "Barras" }, { value: "3d", label: "3D" }]} />
          <Card className="mt-2">
            {grafico === "3d"
              ? <Bars3D name="Gasto por categoria" fmt={brl0} explica="Gasto do dia a dia no mês: cada barra é uma categoria (o começo do nome embaixo) e a altura é quanto você gastou nela." data={cats.map((c) => ({ label: c.icon, nome: c.name, value: c.value }))} />
              : grafico === "2d" ? <CategoryBars data={cats} onSelect={abrirCat} />
              : <CategoryDonut data={cats} onSelect={abrirCat} />}
            <div className="mt-2"><CatRows rows={tabela.slice(0, 4)} customs={customs} hidden={hidden} onOpen={setCat} /></div>
            <div className="flex justify-between gap-2 pt-2">
              <button onClick={() => setTodas(true)} className="text-link font-semibold text-[14px]">Ver as {tabela.length} categorias</button>
              <button onClick={() => setExplDist(true)} className="text-link font-semibold text-[14px]">Para onde foi</button>
            </div>
          </Card>
        </>
      )}

      <Section action={<button onClick={goExtrato} className="text-link text-[14px] font-semibold">Ver tudo</button>}>
        Últimas transações
      </Section>
      {recent.length ? (
        <div className="card px-4">
          {recent.map((t) => <TxRow key={t.id} t={t} onOpen={setOpen} />)}
        </div>
      ) : (
        <Card className="text-ink2">Nada lançado ainda. Use o + ou importe o extrato em Mais.</Card>
      )}

      <FixedBills d={d} month={month} />
      {isNow && <Sugestoes d={d} />}

      {d.txs.length > 0 && (
        <Card className="mt-4">
          <Expandir titulo="Gasto acumulado no mês">
            <div className="pt-2"><CumulativeChart data={cumulative(d.txs, month, prev, isNow)} teto={teto} labels={[monthName(month), monthName(prev)]} /></div>
          </Expandir>
        </Card>
      )}

      <Sheet open={!!cat} onClose={() => setCat(null)} title={cat ? `${catName(cat, customs)} · ${monthName(month)}` : ""}>
        {cat && <TxList txs={monthTxs.filter((t) => t.category === cat && t.amount < 0)} onOpen={(t) => { setCat(null); setOpen(t); }} />}
      </Sheet>
      <Sheet open={todas} onClose={() => setTodas(false)} title={`Categorias · ${monthName(month)}`}>
        <div className="card px-4">
          <CatRows rows={tabela} customs={customs} hidden={hidden} onOpen={(k) => { setTodas(false); setCat(k); }} />
        </div>
        <p className="text-[13px] text-ink3 mt-2 px-1">Toque numa categoria para ver o que tem nela e reclassificar.</p>
      </Sheet>
      <Sheet open={explDist} onClose={() => setExplDist(false)} title={`Para onde foi · ${monthName(month)}`}>
        <ExplicaGastos d={d} month={month} cats={tabela} spent={spent} prevSpent={prevSpent} hidden={hidden}
          onCat={(k) => { setExplDist(false); setCat(k); }} />
      </Sheet>
      <Sheet open={explMeta} onClose={() => setExplMeta(false)} title="Suas metas">
        <ExplicaMetas meu={meu} alvo={d.config.goalAmount} prazo={d.config.goalDeadline} teto={limite} nome={cen.key === "teto" ? "Teto do mês" : `Limite do mês · ${cen.label}`} spent={spent} isNow={isNow} daysLeft={daysLeft}
          onVer={() => { setExplMeta(false); goMeta(); }} />
      </Sheet>
      <TxSheet tx={open} onClose={() => setOpen(null)} />
      {revisar && <Revisar onClose={() => setRevisar(false)} />}
    </div>
  );
}

/** Backup em dia (com o horário) ou pendente (com o botão). */
function AvisoBackup({ d }: { d: Data }) {
  if (!temDados(d)) return null;
  const mudancas = changesSinceBackup();
  const dias = d.lastBackup ? Math.floor((Date.now() - Date.parse(d.lastBackup)) / 86400000) : null;
  const pendente = dias === null || (mudancas > 0 && (dias >= d.config.prefs.backupDays || mudancas >= 10));
  const quando = d.lastBackup ? new Date(d.lastBackup) : null;
  const hora = quando?.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  const dia = quando ? (localDay(quando) === localDay() ? "hoje" : quando.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" })) : "";
  return (
    <div className="card flex items-center gap-3 px-3 py-2.5 mb-3">
      <span className="ic-quadro w-10 h-10" style={{ ["--cor" as string]: pendente ? "var(--meta)" : "var(--s4)" }}><Icone n="escudo" /></span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-semibold">{pendente ? "Backup pendente" : "Backup em dia"}</span>
        <span className="block text-[12px] text-ink3">
          {quando ? `Última cópia: ${dia} às ${hora}` : "Você ainda não salvou nenhuma cópia"}
          {pendente && mudancas > 0 ? ` · ${mudancas} alteraç${mudancas === 1 ? "ão" : "ões"} fora` : ""}
        </span>
      </span>
      {pendente
        ? <Button tone="primary" className="!h-9 !px-3 text-[13px] shrink-0" onClick={async () => (await saveBackup()) && toast("Backup salvo")}>Salvar</Button>
        : <span className="text-ok shrink-0"><Icone n="certo" /></span>}
    </div>
  );
}

function Atalho({ icone, cor, titulo, texto, onClick }: { icone: NomeIcone; cor: string; titulo: string; texto: string; onClick: () => void }) {
  return (
    <Card className="mt-3 flex items-center gap-3 !py-3" onClick={onClick}>
      <span className="ic-quadro w-10 h-10" style={{ ["--cor" as string]: cor }}><Icone n={icone} /></span>
      <span className="flex-1 min-w-0">
        <span className="block text-[14px] font-semibold">{titulo}</span>
        <span className="block text-[12px] text-ink3">{texto}</span>
      </span>
      <span className="text-ink3 shrink-0"><Icone n="seta" tam={16} /></span>
    </Card>
  );
}

/** As metas que mais importam agora: a de dinheiro com prazo e as duas próximas de vencer. */
function MetasPrioritarias({ d, goMeta }: { d: Data; goMeta: () => void }) {
  const lista = metasEmDestaque(d).slice(0, 3);
  if (!lista.length) return null;
  return (
    <>
      <Section action={<button onClick={goMeta} className="text-link text-[14px] font-semibold">Ver metas</button>}>Metas em foco</Section>
      <Card onClick={goMeta} className="!py-2">
        {lista.map((m) => (
          <div key={m.id} className="flex items-center gap-3 py-2">
            <IconeMeta m={m} />
            <span className="flex-1 min-w-0">
              <span className="flex justify-between gap-2 text-[14px] font-semibold"><span className="leading-snug">{m.titulo}</span><span className="shrink-0">{m.pct}%</span></span>
              <span className="block mt-1"><Progress value={m.pct} max={100} color={m.cor} /></span>
              <span className="block text-[12px] text-ink3 mt-1">{m.falta}</span>
            </span>
          </div>
        ))}
      </Card>
    </>
  );
}

function TreinoDaSemana({ d, goTreino }: { d: Data; goTreino: () => void }) {
  const ws = weekStats(d);
  if (!ws.previstos && !fitOf(d).workouts.length) return null;
  return (
    <Card className="mt-3 flex items-center gap-3 !py-3" onClick={goTreino}>
      <span className="ic-quadro w-10 h-10" style={{ ["--cor" as string]: "var(--s4)" }}><Icone n="halter" /></span>
      <span className="flex-1 min-w-0">
        <span className="flex justify-between gap-2 text-[14px] font-semibold"><span>Treino da semana</span><span>{ws.previstos ? `${ws.feitos} / ${ws.previstos}` : ws.feitos}</span></span>
        <span className="block mt-1.5"><Progress value={ws.feitos} max={Math.max(1, ws.previstos)} /></span>
      </span>
      <span className="text-ink3 shrink-0"><Icone n="seta" tam={16} /></span>
    </Card>
  );
}

function ComoCalcula({ d }: { d: Data }) {
  const [cores, setCores] = useState(false);
  const p = moneyParts(d);
  const cdb = cdbNet(d);
  const porDia = cdbPerDay(d);
  const linha = (t: string, v: number) => <div className="flex justify-between gap-2"><span>{t}</span><Money v={v} className="text-white" /></div>;
  return (
    <div className="text-[12px] text-white/75 pt-2 flex flex-col gap-1">
      {linha("Saldo da conta", p.conta)}
      {p.paiGuardado > 0 && linha("Menos o que é do seu pai", -p.paiGuardado)}
      {p.fatura > 0 && linha("Menos a fatura em aberto", -p.fatura)}
      {linha("CDB bruto", cdb.bruto)}
      {linha("CDB líquido de IR (entra no total)", cdb.liquido)}
      {porDia > 0 && linha("O CDB rende por dia útil", porDia)}
      {p.cripto > 0 && linha("Cripto pelo último preço", p.cripto)}
      {p.doPai > 0 && linha("Seu pai te deve", p.doPai)}
      {p.pessoas > 0 && linha("Outras pessoas te devem", p.pessoas)}
      <button className="self-start underline mt-1" onClick={() => setCores(true)}>Escolher as cores</button>
      {cores && <CoresSheet onClose={() => setCores(false)} />}
    </div>
  );
}

/** Linhas de categoria: valor e comparação com o mês anterior. */
function CatRows({ rows, customs, hidden, onOpen }: {
  rows: { key: string; value: number; prev: number }[]; customs: Data["config"]["customCats"]; hidden: boolean; onOpen: (k: string) => void;
}) {
  return (
    <div className="divide-y divide-line">
      {rows.map((c) => {
        const diff = c.prev ? Math.round(((c.value - c.prev) / c.prev) * 100) : null;
        return (
          <button key={c.key} onClick={() => onOpen(c.key)} className="w-full flex items-center gap-3 py-2.5 text-left">
            <IconeCategoria cat={c.key} tam={36} />
            <span className="flex-1 min-w-0">
              <span className="block leading-snug">{catName(c.key, customs)}</span>
              <span className={`block text-[12px] ${diff !== null && diff > 0 ? "text-alert" : "text-ink3"}`}>
                {hidden ? "" : diff === null ? "novo este mês" : diff === 0 ? "igual ao mês anterior" : `${diff > 0 ? "▲" : "▼"} ${Math.abs(diff)}% vs mês anterior`}
              </span>
            </span>
            <Money v={c.value} className="shrink-0" />
            <span className="text-ink3" aria-hidden>›</span>
          </button>
        );
      })}
    </div>
  );
}

/** "Parece conta fixa" e "sua assinatura mudou de preço": um toque resolve. */
function Sugestoes({ d }: { d: Data }) {
  const rec = recurringSuggestions(d).slice(0, 3);
  const mudou = priceChanges(d);
  if (!rec.length && !mudou.length) return null;
  return (
    <>
      <Section>Sugestões</Section>
      <div className="flex flex-col gap-2">
        {mudou.map(({ bill, novo }) => (
          <Card key={bill.id} className="!py-3">
            <div className="text-[15px]"><b>{bill.name}</b> veio {novo > bill.amount ? "mais caro" : "mais barato"}: {brl(bill.amount)} → {brl(novo)}</div>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <Button className="!h-9" onClick={() => act("Não aviso mais desse valor", (dd) => dismissPrice(dd, bill.id, novo))}>Ignorar</Button>
              <Button tone="primary" className="!h-9" onClick={() => act(`${bill.name} atualizada`, (dd) => ({
                ...dd, config: { ...dd.config, bills: dd.config.bills.map((b) => (b.id === bill.id ? { ...b, amount: novo } : b)) },
              }))}>Atualizar para {brl(novo)}</Button>
            </div>
          </Card>
        ))}
        {rec.map((r) => (
          <Card key={r.key} className="!py-3">
            <div className="text-[15px]"><b>{r.name}</b> aparece todo mês (~{brl(r.amount)}, dia {r.day}). É conta fixa?</div>
            <div className="grid grid-cols-2 gap-2 mt-2">
              <Button className="!h-9" onClick={() => act("Não sugiro mais", (dd) => dismissRecurring(dd, r.key))}>Não é</Button>
              <Button tone="primary" className="!h-9" onClick={() => act(`${r.name} virou conta fixa`, (dd) => ({
                ...dd, config: { ...dd.config, bills: [...dd.config.bills, { id: Math.random().toString(36).slice(2), name: r.name, amount: r.amount, match: r.key, atSource: false }] },
              }))}>Adicionar</Button>
            </div>
          </Card>
        ))}
      </div>
    </>
  );
}

/** O dinheiro em uma barra e em colunas: disponível, CDB, cripto e a receber. */
function SplitBar({ d }: { d: Data }) {
  const p = moneyParts(d);
  const partes = [
    { t: "Disponível", v: p.disponivel, cor: "var(--barra-meu)" },
    { t: "CDB", v: p.cdb, cor: "var(--s2)" },
    ...(p.cripto > 0 ? [{ t: "Cripto", v: p.cripto, cor: "var(--s6)" }] : []),
    { t: "A receber", v: p.aReceber, cor: "var(--barra-devem)" },
  ];
  const total = partes.reduce((a, x) => a + Math.max(0, x.v), 0) || 1;
  return (
    <div className="mt-3">
      <div className="flex h-2.5 rounded-full overflow-hidden gap-[3px] bg-white/10" aria-hidden>
        {partes.filter((x) => x.v > 0).map((x) => <span key={x.t} style={{ width: `${(x.v / total) * 100}%`, background: x.cor }} />)}
      </div>
      {/* com quatro partes viram duas colunas: em quatro, os valores se atropelavam na tela pequena */}
      <div className={`grid mt-2.5 gap-x-3 gap-y-2 ${partes.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {partes.map((x) => (
          <div key={x.t} className="min-w-0">
            <div className="flex items-center gap-1 text-[11px] text-white/70"><i className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: x.cor }} />{x.t}</div>
            <Money v={x.v} className="block font-bold leading-tight text-[clamp(12px,3.9vw,15px)]" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Conta fixa fica paga sozinha quando aparece no extrato, ou no toque. */
function FixedBills({ d, month }: { d: Data; month: string }) {
  const bills = d.config.bills.filter((b) => billActive(b, month));
  const marcadas = d.config.billsPaid[month] || [];
  if (!bills.length) return null;
  return (
    <>
      <Section>{bills.some((b) => b.until) ? "Contas e parcelas" : "Contas fixas"}</Section>
      <div className="card px-4">
        {bills.map((b, i) => {
          const paid = billPaid(d, b, month);
          const noExtrato = paid && !marcadas.includes(b.id);
          return (
            <button key={b.id} onClick={() => update((dd) => toggleBillPaid(dd, month, b.id))}
              className={`w-full flex items-center gap-3 py-3 text-left ${i ? "border-t border-line" : ""}`}>
              <span className={`w-6 h-6 shrink-0 rounded-full grid place-items-center text-[13px] ${paid ? "bg-ok text-[#031a14]" : "border-2 border-ink3 text-transparent"}`} aria-hidden>✓</span>
              <span className="flex-1 min-w-0">
                <span className="block leading-snug">{b.name}</span>
                {(() => {
                  const p = parcela(b, month);
                  const txt = [p && `parcela ${p.n} de ${p.total}`, noExtrato && "apareceu no extrato"].filter(Boolean).join(" · ");
                  return txt ? <span className="block text-[12px] text-ink3">{txt}</span> : null;
                })()}
              </span>
              <span className="shrink-0 text-right">
                <Money v={b.amount} className="block text-ink2" />
                <span className={`block text-[12px] ${paid ? "text-ok" : "text-ink3"}`}>{paid ? "pago" : "a pagar"}</span>
              </span>
            </button>
          );
        })}
      </div>
      <p className="text-[13px] text-ink3 px-1 mt-1.5">Toque para marcar ou desmarcar como paga.</p>
    </>
  );
}

/** Janela da Distribuição: tudo o que saiu no mês, separado pelo que conta no teto e o que não conta. */
function ExplicaGastos({ d, month, cats, spent, prevSpent, hidden, onCat }: {
  d: Data; month: string; cats: { key: string; value: number; prev: number }[]; spent: number; prevSpent: number; hidden: boolean; onCat: (k: string) => void;
}) {
  const customs = d.config.customCats;
  const saidas = ofMonth(d.txs, month).filter((t) => t.amount < 0);
  const soma = (f: (t: Tx) => boolean) => saidas.filter(f).reduce((s, t) => s - t.amount, 0);
  const fixas = soma((t) => typeOf(t.category) === "fixed");
  const pai = soma((t) => typeOf(t.category) === "fathers");
  const outros = soma((t) => ["savings", "receivable"].includes(typeOf(t.category)));
  const total = spent + fixas + pai + outros;
  const partes = [
    { nome: "Gastos do dia a dia", v: spent, cor: "var(--meu)", nota: "Conta no teto do mês" },
    { nome: "Contas fixas", v: fixas, cor: "var(--meta)", nota: "Aluguel, parcelas e afins. Já descontadas no teto" },
    { nome: "Pelo seu pai", v: pai, cor: "var(--alert)", nota: "Dinheiro dele, fora do seu gasto" },
    { nome: "Guardado ou emprestado", v: outros, cor: "var(--ink3)", nota: "Saiu da conta mas não é gasto" },
  ].filter((p) => p.v > 0);
  const top = saidas.filter(isMyVariableSpend).sort((a, b) => a.amount - b.amount).slice(0, 5);
  const diff = prevSpent ? Math.round(((spent - prevSpent) / prevSpent) * 100) : null;
  return (
    <div>
      <div className="card p-4 mb-3">
        <div className="text-ink2 text-[14px]">Saiu da conta em {monthName(month)}</div>
        <Money v={total} className="text-[28px] font-bold" />
        <div className="flex h-3 rounded-full overflow-hidden bg-fill mt-3" aria-hidden>
          {partes.map((p) => <span key={p.nome} style={{ width: `${(p.v / (total || 1)) * 100}%`, background: p.cor }} />)}
        </div>
        {partes.map((p) => (
          <div key={p.nome} className="flex items-start gap-2 mt-3">
            <span className="w-3 h-3 rounded-full mt-1.5 shrink-0" style={{ background: p.cor }} aria-hidden />
            <span className="flex-1 min-w-0">
              <span className="block">{p.nome}</span>
              <span className="block text-[12px] text-ink3">{p.nota}</span>
            </span>
            <Money v={p.v} className="font-semibold" />
          </div>
        ))}
      </div>

      <div className="text-[13px] text-ink3 px-1 mb-1">Do dia a dia, por categoria{diff !== null && !hidden ? ` · ${diff > 0 ? "▲ " : diff < 0 ? "▼ " : ""}${Math.abs(diff)}% vs mês anterior${month === monthKey() ? ", até o mesmo dia" : ""}` : ""}</div>
      <div className="card px-4 mb-3">
        {cats.length ? <CatRows rows={cats} customs={customs} hidden={hidden} onOpen={onCat} /> : <div className="py-3 text-ink2">Nada gasto neste mês.</div>}
      </div>

      {top.length > 0 && (
        <>
          <div className="text-[13px] text-ink3 px-1 mb-1">Maiores gastos</div>
          <div className="card px-4">
            {top.map((t) => <TxRow key={t.id} t={t} onOpen={() => onCat(t.category)} />)}
          </div>
        </>
      )}
    </div>
  );
}

/** Janela das Metas: duas barras e de onde vem cada número. */
function ExplicaMetas({ meu, alvo, prazo, teto, nome, spent, isNow, daysLeft, onVer }: {
  meu: number; alvo: number; prazo: string; teto: number; nome: string; spent: number; isNow: boolean; daysLeft: number; onVer: () => void;
}) {
  const pctMeta = alvo ? Math.min(100, Math.round((meu / alvo) * 100)) : 0;
  const pctTeto = teto ? Math.round((spent / teto) * 100) : spent > 0 ? 100 : 0;
  const sobra = teto - spent;
  return (
    <div>
      <div className="card p-4 mb-3">
        <div className="font-semibold">Meta até {monthName(prazo).toLowerCase()}</div>
        <div className="text-[13px] text-ink3 mb-2">Seu dinheiro total hoje contra o que você quer ter</div>
        <Progress value={pctMeta} max={100} color="var(--meta)" />
        <div className="flex justify-between mt-2 text-[15px]"><span>Tem <Money v={meu} /></span><span className="text-ink2">{pctMeta}% de <Money v={alvo} /></span></div>
        <div className="text-ink2 text-[14px] mt-1">Faltam <Money v={Math.max(0, alvo - meu)} />.</div>
      </div>
      <div className="card p-4 mb-3">
        <div className="font-semibold">{nome}</div>
        <div className="text-[13px] text-ink3 mb-2">O quanto pode gastar no dia a dia neste cenário. Troque o cenário em Metas.</div>
        <Progress value={Math.min(100, pctTeto)} max={100} color={spent > teto ? "var(--alert)" : "var(--meu)"} />
        <div className="flex justify-between mt-2 text-[15px]"><span>Gastou <Money v={spent} /></span><span className={spent > teto ? "text-alert font-semibold" : "text-ink2"}>{pctTeto}% de <Money v={teto} /></span></div>
        <div className={`text-[14px] mt-1 ${sobra < 0 ? "text-alert" : "text-ink2"}`}>
          {sobra >= 0 ? <>Ainda pode gastar <Money v={sobra} />{isNow && daysLeft > 0 ? <> (<Money v={sobra / daysLeft} /> por dia)</> : null}.</> : <>Passou do teto em <Money v={-sobra} />.</>}
        </div>
      </div>
      <Button className="w-full" onClick={onVer}>Ver contas e cenários</Button>
    </div>
  );
}
