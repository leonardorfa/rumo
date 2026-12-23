"use client";

import { useState } from "react";
import { apagarCorda, cordaOf, registrarCorda, semanaCorda, sequenciaCorda, setMetaCorda } from "@/lib/corda";
import { localDay } from "@/lib/format";
import { WEEKDAYS } from "@/lib/life";
import { useData } from "@/lib/store";
import { MiniTrend } from "./charts";
import { Ring } from "./Destaques";
import { act, Button, Card, Section } from "./ui";

const dataBR = (iso: string) => iso.split("-").reverse().join("/");
const inteiro = (v: string) => Math.max(0, parseInt(v, 10) || 0);
const tempo = (s: number) => `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`;

/** Campos para anotar a corda (na aba e no botão +). */
export function AnotarCorda({ onSalvo }: { onSalvo?: () => void }) {
  const c = cordaOf(useData());
  const hoje = localDay();
  const [dia, setDia] = useState(hoje);
  const [min, setMin] = useState("");
  const [seg, setSeg] = useState("");
  const [pulos, setPulos] = useState("");
  const total = inteiro(min) * 60 + inteiro(seg);
  const ja = c.log.find((x) => x.date === dia);
  const salvar = () => {
    act("Corda anotada", (dd) => registrarCorda(dd, dia, total, inteiro(pulos)));
    setMin(""); setSeg(""); setPulos("");
    onSalvo?.();
  };
  return (
    <Card>
      <div className="grid grid-cols-3 gap-2">
        <label className="block min-w-0"><span className="block text-[13px] text-ink3 px-1 mb-1">Minutos</span>
          <input inputMode="numeric" className="num text-center !px-1" placeholder={String(c.metaMin)} value={min} onChange={(e) => setMin(e.target.value)} /></label>
        <label className="block min-w-0"><span className="block text-[13px] text-ink3 px-1 mb-1">Segundos</span>
          <input inputMode="numeric" className="num text-center !px-1" placeholder="0" value={seg} onChange={(e) => setSeg(e.target.value)} /></label>
        <label className="block min-w-0"><span className="block text-[13px] text-ink3 px-1 mb-1">Pulos</span>
          <input inputMode="numeric" className="num text-center !px-1" placeholder="opcional" value={pulos} onChange={(e) => setPulos(e.target.value)} /></label>
      </div>
      <label className="block mt-3"><span className="block text-[13px] text-ink3 px-1 mb-1">Dia</span>
        <input type="date" value={dia} max={hoje} onChange={(e) => setDia(e.target.value || hoje)} /></label>
      {ja && <p className="text-[12px] text-ink3 px-1 mt-1">Esse dia já tem {tempo(ja.seg)}: o que você anotar soma.</p>}
      <Button tone="primary" className="w-full mt-3" disabled={!total && !inteiro(pulos)} onClick={salvar}>Salvar</Button>
    </Card>
  );
}

export default function CordaAba() {
  const d = useData();
  const hoje = localDay();
  const c = cordaOf(d);
  const deHoje = c.log.find((x) => x.date === hoje);
  const seq = sequenciaCorda(d, hoje);
  return (
    <>
      <div className="card p-4 mt-1 grid justify-items-center">
        <Ring value={(deHoje?.seg ?? 0) / 60} max={c.metaMin} size={168} stroke={13} cor="var(--s2)">
          <span className="text-[38px] font-extrabold num leading-none">{Math.floor((deHoje?.seg ?? 0) / 60)}</span>
          <span className="text-[12px] text-ink3 mt-1">de {c.metaMin} min<br />hoje</span>
        </Ring>
        <div className="text-[14px] mt-3">{seq ? <><b>{seq}</b> dia{seq === 1 ? "" : "s"} seguido{seq === 1 ? "" : "s"}</> : "Comece sua sequência hoje"}{deHoje?.pulos ? <span className="text-ink3"> · {deHoje.pulos.toLocaleString("pt-BR")} pulos hoje</span> : null}</div>
        <div className="grid grid-cols-7 gap-1 w-full mt-3 text-center">
          {semanaCorda(d, hoje).map((x) => (
            <div key={x.date} className="flex flex-col items-center gap-1">
              <span className={`text-[11px] ${x.date === hoje ? "text-link font-bold" : "text-ink3"}`}>{WEEKDAYS[new Date(x.date + "T12:00:00").getDay()].slice(0, 3)}</span>
              <span className={`w-9 h-9 rounded-full grid place-items-center text-[14px] font-semibold ${x.feito ? "bg-ok text-[#031a14]" : "bg-fill text-ink3"}`}>{x.feito ? "✓" : x.date.slice(8)}</span>
            </div>
          ))}
        </div>
      </div>

      <Section>Anotar</Section>
      <AnotarCorda />

      <Section>Meta por dia</Section>
      <Card>
        <label className="flex items-center justify-between gap-3">
          <span>Minutos de corda</span>
          <select className="!w-32" value={c.metaMin} onChange={(e) => act("Meta salva", (dd) => setMetaCorda(dd, Number(e.target.value)))}>
            {[...new Set([5, 10, 15, 20, 25, 30, 45, 60, c.metaMin])].sort((a, b) => a - b).map((m) => <option key={m} value={m}>{m} min</option>)}
          </select>
        </label>
      </Card>

      {c.log.length > 0 && (
        <>
          <Section>Histórico</Section>
          <Card>
            {c.log.length >= 2 && <MiniTrend data={c.log.slice(-30).map((x) => ({ label: dataBR(x.date).slice(0, 5), value: Math.round(x.seg / 6) / 10 }))} unit="min" nome="Corda" />}
            <div className="divide-y divide-line">
              {[...c.log].reverse().slice(0, 60).map((x) => (
                <div key={x.date} className="flex items-center gap-3 py-2 text-[14px]">
                  <span className="text-ink3">{dataBR(x.date)}</span>
                  <span className="flex-1 text-right num min-w-0"><b>{tempo(x.seg)}</b>{x.pulos ? <span className="text-ink3"> · {x.pulos.toLocaleString("pt-BR")} pulos</span> : null}</span>
                  <button className="toque text-ink3 px-1" aria-label={`Apagar a corda de ${dataBR(x.date)}`} onClick={() => act("Dia apagado", (dd) => apagarCorda(dd, x.date))}>×</button>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </>
  );
}
