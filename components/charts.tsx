"use client";

import { useContext, useEffect, useState } from "react";
import { animOn, useAnim } from "@/lib/anim";
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, ComposedChart, Line, LineChart, Pie, PieChart,
  ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { brl, brl0, escala, porcentos } from "@/lib/format";
import { HideCtx } from "./ui";

const axis = { fill: "var(--ink3)", fontSize: 11 };
const tip = {
  contentStyle: { background: "var(--sheet)", border: "1px solid var(--line)", borderRadius: 12, fontSize: 13, color: "var(--ink)", boxShadow: "0 10px 30px rgba(0,0,0,.35)" },
  labelStyle: { color: "var(--ink2)" },
  // sem isso a biblioteca pinta o texto de preto (#000) quando a fatia ou a coluna não tem cor própria: some no escuro
  itemStyle: { color: "var(--ink)" },
};
const short = (v: number) =>
  Math.abs(v) >= 1000 ? `${(v / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k` : String(v);

/** Cores de série (validadas para daltonismo), em ordem fixa. */
export const SERIES = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)", "var(--s5)", "var(--s6)"];

/** Degradês das colunas: a cor cheia no topo e mais suave embaixo (como nos gráficos da referência). */
function gradientesDefs() {
  return (
    <defs>
      {SERIES.map((c, i) => (
        <linearGradient key={i} id={`gb${i}`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" style={{ stopColor: c, stopOpacity: 1 }} />
          <stop offset="100%" style={{ stopColor: c, stopOpacity: 0.35 }} />
        </linearGradient>
      ))}
    </defs>
  );
}

export interface CatDatum { key: string; name: string; icon: string; value: number }

/** Barras por categoria, estilo "Gasto Mensal". Toque abre o detalhe. */
export function CategoryBars({ data, onSelect }: { data: CatDatum[]; onSelect?: (key: string) => void }) {
  const hidden = useContext(HideCtx);
  if (!data.length) return null;
  return (
    <div className="h-52 -ml-2">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
          {gradientesDefs()}
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
          <XAxis dataKey="icon" tick={{ fontSize: 10, fill: "var(--ink2)" }} tickLine={false} axisLine={false} interval={0} />
          <YAxis tick={hidden ? false : axis} tickLine={false} axisLine={false} width={hidden ? 4 : 42} tickFormatter={short} />
          {!hidden && <Tooltip {...tip} cursor={{ fill: "var(--fill)" }} formatter={(v: number, _n, p) => [brl(v), (p?.payload as CatDatum)?.name]} labelFormatter={() => ""} />}
          <Bar dataKey="value" radius={[6, 6, 0, 0]} isAnimationActive={animOn()} animationDuration={900} cursor="pointer"
            onClick={(d: { key?: string }) => d?.key && onSelect?.(d.key)}>
            {data.map((d, i) => <Cell key={d.key} fill={`url(#gb${i % SERIES.length})`} />)}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Rosca de distribuição, com legenda escrita (identidade nunca só pela cor). */
export function CategoryDonut({ data, onSelect }: { data: CatDatum[]; onSelect?: (key: string) => void }) {
  const hidden = useContext(HideCtx);
  const total = data.reduce((s, d) => s + d.value, 0);
  if (!total) return <p className="text-[13px] text-ink3">Sem gastos no mês.</p>;
  const pct = porcentos(data.map((d) => d.value));
  return (
    <div className="grid grid-cols-[136px_1fr] max-[359px]:grid-cols-1 gap-3 items-center">
      <div className="h-36 relative">
        <ResponsiveContainer>
          <PieChart>
            {!hidden && <Tooltip {...tip} formatter={(v: number, _n, p) => [brl(v), (p?.payload as CatDatum)?.name]} />}
            <Pie data={data} dataKey="value" nameKey="name" innerRadius="66%" outerRadius="100%" paddingAngle={3} cornerRadius={4}
              stroke="none" isAnimationActive={animOn()} animationDuration={900}
              onClick={(d: { key?: string }) => d?.key && onSelect?.(d.key)}>
              {data.map((d, i) => <Cell key={d.key} fill={SERIES[i % SERIES.length]} cursor="pointer" />)}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 grid place-content-center text-center pointer-events-none">
          <span className="text-[11px] text-ink3">Total</span>
          <span className="num text-[15px] font-bold">{hidden ? "••••" : brl0(total)}</span>
        </div>
      </div>
      <ul className="flex flex-col gap-1.5 min-w-0">
        {data.map((d, i) => (
          <li key={d.key} className="flex items-center gap-2 text-[13px]">
            <i className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: SERIES[i % SERIES.length] }} />
            <span className="flex-1 min-w-0 leading-snug text-ink2">{d.name}</span>
            <span className="text-ink font-semibold">{pct[i] || "<1"}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Duas linhas no mesmo eixo de dias + teto como referência. Um eixo só. */
export function CumulativeChart({ data, teto, labels }: {
  data: { day: number; atual: number | null; anterior: number | null }[]; teto: number; labels: [string, string];
}) {
  const hidden = useContext(HideCtx);
  return (
    <div>
      <div className="flex gap-4 text-[13px] text-ink2 mb-1">
        <span className="flex items-center gap-1.5"><i className="inline-block w-3 h-[3px] rounded" style={{ background: "var(--meu)" }} />{labels[0]}</span>
        <span className="flex items-center gap-1.5"><i className="inline-block w-3 border-t-2 border-dashed border-ink3" />{labels[1]}</span>
      </div>
      <div className="h-44 -ml-2">
        <ResponsiveContainer>
          <ComposedChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              <linearGradient id="g-acum" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" style={{ stopColor: "var(--meu)", stopOpacity: 0.45 }} />
                <stop offset="100%" style={{ stopColor: "var(--meu)", stopOpacity: 0 }} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
            <XAxis dataKey="day" tick={axis} tickLine={false} axisLine={false} ticks={[1, 10, 20, 30]} />
            <YAxis tick={hidden ? false : axis} tickLine={false} axisLine={false} width={hidden ? 4 : 44} tickFormatter={short} />
            {!hidden && (
              <Tooltip {...tip} labelFormatter={(d) => `Dia ${d}`}
                formatter={(v: number, k) => [brl(v), k === "atual" ? labels[0] : labels[1]]} />
            )}
            {teto > 0 && (
              <ReferenceLine y={teto} stroke="var(--alert)" strokeDasharray="4 4"
                label={{ value: hidden ? "Teto" : `Teto ${brl0(teto)}`, position: "insideTopRight", fill: "var(--alert)", fontSize: 11 }} />
            )}
            <Line dataKey="anterior" stroke="var(--ink3)" strokeWidth={1.5} strokeDasharray="4 3" dot={false} connectNulls={false} isAnimationActive={animOn()} animationDuration={900} />
            <Area type="monotone" dataKey="atual" stroke="var(--meu)" strokeWidth={2.5} fill="url(#g-acum)" dot={false} connectNulls={false} isAnimationActive={animOn()} animationDuration={900} />
          </ComposedChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Fluxo de caixa do mês: entradas e saídas acumuladas dia a dia, em áreas de degradê. */
export function FluxoChart({ data }: { data: { day: number; entradas: number; saidas: number }[] }) {
  const hidden = useContext(HideCtx);
  return (
    <div>
      <div className="flex gap-4 text-[13px] text-ink2 mb-1">
        <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--s3)" }} />Entradas</span>
        <span className="flex items-center gap-1.5"><i className="w-2.5 h-2.5 rounded-full" style={{ background: "var(--s2)" }} />Saídas</span>
      </div>
      <div className="h-44 -ml-2">
        <ResponsiveContainer>
          <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
            <defs>
              {[["ent", "var(--s3)"], ["sai", "var(--s2)"]].map(([id, c]) => (
                <linearGradient key={id} id={`g-${id}`} x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" style={{ stopColor: c, stopOpacity: 0.5 }} />
                  <stop offset="100%" style={{ stopColor: c, stopOpacity: 0 }} />
                </linearGradient>
              ))}
            </defs>
            <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
            <XAxis dataKey="day" tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={26} />
            <YAxis tick={hidden ? false : axis} tickLine={false} axisLine={false} width={hidden ? 4 : 44} tickFormatter={short} />
            {!hidden && <Tooltip {...tip} labelFormatter={(d) => `Dia ${d}`} formatter={(v: number, k) => [brl(v), k === "entradas" ? "Entradas" : "Saídas"]} />}
            <Area type="monotone" dataKey="entradas" stroke="var(--s3)" strokeWidth={2.4} fill="url(#g-ent)" dot={false} isAnimationActive={animOn()} animationDuration={900} />
            <Area type="monotone" dataKey="saidas" stroke="var(--s2)" strokeWidth={2.4} fill="url(#g-sai)" dot={false} isAnimationActive={animOn()} animationDuration={900} />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}

/** Mini gráfico sem eixos para os cartões de destaque. */
export function Spark({ data, color = "var(--s1)", id }: { data: number[]; color?: string; id: string }) {
  if (data.length < 2) return <div className="h-10" />;
  return (
    <div className="h-10 -mx-1" aria-hidden>
      <ResponsiveContainer>
        <AreaChart data={data.map((v, i) => ({ i, v }))} margin={{ top: 4, right: 0, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id={`sp-${id}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: color, stopOpacity: 0.5 }} />
              <stop offset="100%" style={{ stopColor: color, stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          <YAxis hide domain={["dataMin", "dataMax"]} />
          <Area type="monotone" dataKey="v" baseValue="dataMin" stroke={color} strokeWidth={2} fill={`url(#sp-${id})`} dot={false} isAnimationActive={animOn()} animationDuration={900} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Saldo projetado mês a mês até o prazo, com a meta como linha de chegada. */
export function ProjectionChart({ data, goal, name = "Saldo projetado" }: { data: { label: string; value: number }[]; goal: number; name?: string }) {
  const hidden = useContext(HideCtx);
  const vals = data.map((d) => d.value);
  const e = escala(Math.min(0, ...vals), Math.max(goal, ...vals) * 1.04);
  return (
    <div className="h-52 -ml-2">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 16, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
          <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} />
          <YAxis domain={[e.ini, e.fim]} ticks={e.ticks} tick={hidden ? false : axis} tickLine={false} axisLine={false} width={hidden ? 4 : 44} tickFormatter={short} />
          {!hidden && <Tooltip {...tip} formatter={(v: number) => [brl(v), name]} />}
          <ReferenceLine y={goal} stroke="var(--meta)" strokeWidth={2} strokeDasharray="6 4"
            label={{ value: hidden ? "Meta" : `Meta ${brl0(goal)}`, position: "insideTopLeft", fill: "var(--ink2)", fontSize: 11 }} />
          <Line dataKey="value" stroke="var(--meu)" strokeWidth={2.5} isAnimationActive={animOn()} animationDuration={900}
            dot={{ r: 4, fill: "var(--meu)", stroke: "var(--card)", strokeWidth: 2 }} activeDot={{ r: 6 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Seu dinheiro na conta nos próximos 30 dias. Abaixo de zero fica vermelho. */
export function ForecastChart({ data }: { data: { label: string; value: number }[] }) {
  const hidden = useContext(HideCtx);
  const min = Math.min(0, ...data.map((d) => d.value));
  return (
    <div className="h-44 -ml-2">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
          <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} interval={6} />
          <YAxis domain={[min, "auto"]} tick={hidden ? false : axis} tickLine={false} axisLine={false} width={hidden ? 4 : 44} tickFormatter={short} />
          {!hidden && <Tooltip {...tip} formatter={(v: number) => [brl(v), "Seu na conta"]} />}
          <ReferenceLine y={0} stroke={min < 0 ? "var(--alert)" : "var(--ink3)"} strokeDasharray={min < 0 ? "4 4" : undefined} />
          <Line type="monotone" dataKey="value" stroke={min < 0 ? "var(--alert)" : "var(--meu)"} strokeWidth={2.5} dot={false} isAnimationActive={animOn()} animationDuration={900} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Crédito do pai ao longo do tempo; abaixo de zero = ele te deve. */
export function FatherChart({ data }: { data: { label: string; value: number }[] }) {
  const hidden = useContext(HideCtx);
  if (data.length < 2) return null;
  return (
    <div className="h-36 -ml-2">
      <ResponsiveContainer>
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <defs>
            <linearGradient id="g-pai" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" style={{ stopColor: "var(--pai)", stopOpacity: 0.45 }} />
              <stop offset="100%" style={{ stopColor: "var(--pai)", stopOpacity: 0 }} />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
          <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={24} />
          <YAxis tick={hidden ? false : axis} tickLine={false} axisLine={false} width={hidden ? 4 : 44} tickFormatter={short} />
          {!hidden && <Tooltip {...tip} formatter={(v: number) => [brl(v), "Crédito do pai"]} />}
          <ReferenceLine y={0} stroke="var(--ink3)" />
          <Area type="stepAfter" dataKey="value" baseValue={0} stroke="var(--pai)" strokeWidth={2.5} fill="url(#g-pai)" dot={false} isAnimationActive={animOn()} animationDuration={900} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Linha simples com linha de meta opcional. `dom` ajusta o eixo ao que importa (peso não começa em zero). */
export function TrendChart({ data, goal, name, fmt, goalLabel, dom, eixo, pontos = true }: {
  data: { label: string; value: number | null; extra?: number | null }[]; goal?: number; name: string; fmt?: (v: number) => string;
  goalLabel?: string; dom?: [number | "auto", number | "auto"]; eixo?: (v: number) => string; pontos?: boolean;
}) {
  const hidden = useContext(HideCtx);
  const f = fmt ?? ((v: number) => String(v));
  const vals = data.flatMap((d) => [d.value, d.extra]).filter((v): v is number => typeof v === "number");
  const lo = Math.min(...vals, goal ?? Infinity), hi = Math.max(...vals, goal ?? -Infinity);
  const e = escala(dom?.[0] === 0 ? 0 : lo, hi, eixo && [5, 10, 15, 30, 60, 120, 300]);
  return (
    <div className="h-48 -ml-2">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 12, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
          <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" minTickGap={28} />
          <YAxis domain={[e.ini, e.fim]} ticks={e.ticks} tick={hidden ? false : axis} tickLine={false} axisLine={false}
            width={hidden ? 4 : 46} tickFormatter={eixo ?? ((v: number) => (Math.abs(v) >= 1000 ? short(v) : v.toLocaleString("pt-BR")))} />
          {!hidden && <Tooltip {...tip} formatter={(v: number, k) => [f(v), k === "extra" ? "Plano" : name]} />}
          {goal !== undefined && (
            <ReferenceLine y={goal} stroke="var(--meta)" strokeWidth={2} strokeDasharray="6 4"
              label={{ value: hidden ? "Meta" : `${goalLabel ?? "Meta"} ${f(goal)}`, position: goal - e.ini < (e.fim - e.ini) * 0.2 ? "insideBottomLeft" : "insideTopLeft", fill: "var(--ink2)", fontSize: 11 }} />
          )}
          <Line dataKey="extra" stroke="var(--ink3)" strokeWidth={1.5} strokeDasharray="4 3" dot={false} connectNulls isAnimationActive={animOn()} animationDuration={900} />
          <Line dataKey="value" stroke="var(--meu)" strokeWidth={2.5} connectNulls isAnimationActive={animOn()} animationDuration={900}
            dot={pontos ? { r: 3.5, fill: "var(--meu)", stroke: "var(--card)", strokeWidth: 2 } : false} activeDot={{ r: 5.5 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Barras simples (treinos por semana, volume). */
export function BarsChart({ data, name, color = "var(--meu)" }: { data: { label: string; value: number }[]; name: string; color?: string }) {
  const hidden = useContext(HideCtx);
  return (
    <div className="h-40 -ml-2">
      <ResponsiveContainer>
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="25%">
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="3 5" />
          <XAxis dataKey="label" tick={axis} tickLine={false} axisLine={false} interval="preserveStartEnd" />
          <YAxis tick={hidden ? false : axis} tickLine={false} axisLine={false} width={hidden ? 4 : 40} tickFormatter={(v: number) => (v >= 1000 ? short(v) : String(v))} allowDecimals={false} />
          {!hidden && <Tooltip {...tip} cursor={{ fill: "var(--fill)" }} formatter={(v: number) => [v.toLocaleString("pt-BR"), name]} />}
          <Bar dataKey="value" fill={color} radius={[6, 6, 0, 0]} isAnimationActive={animOn()} animationDuration={900} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Gráfico pequeno de um exercício: a carga em cada treino, sem eixos. */
export function MiniTrend({ data, unit, nome = "Carga" }: { data: { label: string; value: number }[]; unit: string; nome?: string }) {
  const hidden = useContext(HideCtx);
  const vals = data.map((d) => d.value);
  const lo = Math.min(...vals), hi = Math.max(...vals), pad = (hi - lo || 1) * 0.25;
  return (
    <div className="h-20 -mx-1">
      <ResponsiveContainer>
        <LineChart data={data} margin={{ top: 8, right: 10, bottom: 4, left: 10 }}>
          <XAxis dataKey="label" hide />
          <YAxis domain={[lo - pad, hi + pad]} hide />
          {!hidden && <Tooltip {...tip} formatter={(v: number) => [`${v.toLocaleString("pt-BR")} ${unit}`, nome]} />}
          <Line dataKey="value" stroke="var(--meu)" strokeWidth={2.5} isAnimationActive={animOn()} animationDuration={900} dot={{ r: 3.5, fill: "var(--meu)", stroke: "var(--card)", strokeWidth: 2 }} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}

/** Colunas em 3D (CSS puro): crescem ao aparecer. `fmt` formata o valor escrito embaixo de cada coluna. */
export function Bars3D({ data, name, fmt, color, explica }: { data: { label: string; nome?: string; value: number; color?: string }[]; name: string; fmt?: (v: number) => string; color?: string; explica?: string }) {
  const hidden = useContext(HideCtx);
  const [sel, setSel] = useState<number | null>(null);
  const anim = useAnim();
  const [cresceu, setCresceu] = useState(!anim);
  useEffect(() => { const t = setTimeout(() => setCresceu(true), 80); return () => clearTimeout(t); }, []);
  if (!data.length) return null;
  const max = escala(0, Math.max(1, ...data.map((d) => d.value))).fim;
  const H = 140, D = 16, W = Math.max(14, Math.min(34, Math.floor(250 / data.length)));
  const f = (v: number) => (fmt ? fmt(v) : v.toLocaleString("pt-BR"));
  const escolhida = sel !== null ? data[sel] : null;
  return (
    <div>
    <div className="text-[13px] text-ink2 mb-1">{explica ?? `${name}. A altura de cada barra é o valor; toque numa barra para ver o nome e o número.`}</div>
    <div className="relative">
    {/* régua: o topo é um número redondo, a linha do meio é a metade */}
    <div className="absolute left-0 right-0 pointer-events-none text-[10px] text-ink3" style={{ top: 16, height: H }} aria-hidden>
      <div className="absolute left-0 right-0 border-t border-dashed border-line"><span className="bg-card pr-1">{hidden ? "" : f(max)}</span></div>
      <div className="absolute left-0 right-0 border-t border-dashed border-line" style={{ top: "50%" }}><span className="bg-card pr-1">{hidden ? "" : f(max / 2)}</span></div>
    </div>
    <div className="w-full overflow-hidden" style={{ perspective: 1000 }} role="img" aria-label={`Gráfico 3D de ${name}`}>
      <div className={`flex items-end justify-around gap-1 pt-4 pb-1 ${data.length < 6 ? "pl-9" : ""}`} style={{ transform: "rotateX(-16deg) rotateY(-22deg) scale(.94)", transformStyle: "preserve-3d" }}>
        {data.map((d, i) => {
          const h = cresceu ? Math.max(4, Math.round((d.value / max) * H)) : 2;
          const cor = d.color ?? color ?? SERIES[i % SERIES.length];
          const base: React.CSSProperties = { position: "absolute", backfaceVisibility: "hidden", transition: anim ? `all .9s cubic-bezier(.2,.8,.2,1) ${i * 60}ms` : undefined };
          return (
            <div key={d.label + i} onClick={() => setSel(sel === i ? null : i)} className="flex flex-col items-center min-w-0 cursor-pointer" style={{ width: W + D, transformStyle: "preserve-3d", opacity: sel === null || sel === i ? 1 : 0.45 }}>
              <div style={{ height: H + 4, display: "flex", alignItems: "flex-end", transformStyle: "preserve-3d" }}>
                <div style={{ position: "relative", width: W, height: h, transformStyle: "preserve-3d", transition: anim ? `height .9s cubic-bezier(.2,.8,.2,1) ${i * 60}ms` : undefined }}>
                  <div style={{ ...base, left: 0, top: 0, width: W, height: h, background: cor, transform: `translateZ(${D / 2}px)` }} />
                  <div style={{ ...base, left: (W - D) / 2, top: 0, width: D, height: h, background: `color-mix(in srgb, ${cor} 62%, #000)`, transform: `rotateY(90deg) translateZ(${W / 2}px)` }} />
                  <div style={{ ...base, left: 0, top: (h - D) / 2, width: W, height: D, background: `color-mix(in srgb, ${cor} 78%, #fff)`, transform: `rotateX(90deg) translateZ(${h / 2}px)` }} />
                </div>
              </div>
              <span className="text-[10px] text-ink3 mt-1.5 truncate max-w-full">{d.label}</span>
              {!hidden && <span className="text-[10px] text-ink2 whitespace-nowrap">{data.length >= 6 ? short(d.value) : f(d.value)}</span>}
            </div>
          );
        })}
      </div>
    </div>
    </div>
    <div className="text-[14px] mt-1 min-h-[20px]" aria-live="polite">
      {escolhida && <><b>{escolhida.nome ?? escolhida.label}</b>: {hidden ? "••••" : f(escolhida.value)}</>}
    </div>
    </div>
  );
}
