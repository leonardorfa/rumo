"use client";

import { useContext, useState } from "react";
import { catName, isFathers } from "@/lib/categories";
import { normalize } from "@/lib/classifier";
import { brl, brl0, monthName, shiftMonth } from "@/lib/format";
import { resumoPeriodo, type Periodo } from "@/lib/stats";
import { monthKey, useData } from "@/lib/store";
import type { Tx } from "@/lib/types";
import { CumulativeChart, TrendChart } from "./charts";
import { TxList, TxSheet } from "./Tx";
import { Card, HideCtx, Money, MonthSwitcher, Section, Segmented, Title } from "./ui";

export type Filter = "all" | "mine" | "pai" | "card" | "review";

export default function Extrato({ month, setMonth, filter, setFilter }: {
  month: string; setMonth: (m: string) => void; filter: Filter; setFilter: (f: Filter) => void;
}) {
  const d = useData();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("");
  const [open, setOpen] = useState<Tx | null>(null);
  const [periodo, setPeriodo] = useState<Periodo>("mes");
  const hidden = useContext(HideCtx);
  const review = d.txs.filter((t) => t.review).length;

  // Buscando, procura em todos os meses: o que importa é achar.
  const busca = q.trim();
  const todosMeses = filter === "review" || !!busca || !!cat;
  // Compra no cartão não saiu da conta: o que saiu foi o pagamento da fatura. Para não parecer
  // cobrança dupla, as compras ficam só no filtro Cartão (e na busca e na revisão).
  const soConta = filter !== "card" && filter !== "review" && !busca && !cat;
  const passa = (t: Tx) =>
    !(soConta && t.card) && !(filter === "mine" && isFathers(t.category)) && !(filter === "pai" && !isFathers(t.category)) && !(filter === "card" && !t.card);
  const resumo = resumoPeriodo(d.txs.filter(passa), month, periodo);
  const meses = new Set(resumo.meses);
  const doCartao = filter === "review" || filter === "card" ? [] : d.txs.filter((t) => t.card && meses.has(t.date.slice(0, 7)));
  let txs = filter === "review" ? d.txs.filter((t) => t.review) : todosMeses ? d.txs.filter(passa) : resumo.txs;
  if (cat) txs = txs.filter((t) => t.category === cat);
  if (busca) {
    const n = normalize(busca);
    // "40,90" ou "40" também acha pelo valor
    const valor = /^[\d.,]+$/.test(busca) ? busca.replace(/\.(?=\d{3})/g, "").replace(".", ",") : null;
    txs = txs.filter((t) =>
      (n && (normalize(t.description).includes(n) || normalize(t.note ?? "").includes(n))) ||
      (valor !== null && Math.abs(t.amount).toFixed(2).replace(".", ",").includes(valor)));
  }
  const usadas = [...new Set(d.txs.map((t) => t.category))].sort((a, b) => catName(a, d.config.customCats).localeCompare(catName(b, d.config.customCats)));
  const inflow = txs.filter((t) => t.amount > 0).reduce((s, t) => s + t.amount, 0);
  const outflow = txs.filter((t) => t.amount < 0).reduce((s, t) => s + t.amount, 0);

  return (
    <div>
      <Title right={!todosMeses ? <MonthSwitcher month={month} onChange={setMonth} max={monthKey()} /> : undefined}>Extrato</Title>
      {!todosMeses && (
        <div className="mb-3">
          <Segmented<Periodo> value={periodo} onChange={setPeriodo}
            options={[{ value: "mes", label: "Mês" }, { value: "tres", label: "Últimos 3" }, { value: "ano", label: "Ano" }]} />
        </div>
      )}
      <div className="flex gap-2 mb-3">
        <input type="search" placeholder="Nome ou valor" value={q} onChange={(e) => setQ(e.target.value)} className="flex-1 min-w-0" />
        <select value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Categoria" className={`!w-[40%] shrink-0 text-[14px] ${cat ? "!text-link font-semibold" : ""}`}>
          <option value="">Categoria</option>
          {usadas.map((k) => <option key={k} value={k}>{catName(k, d.config.customCats)}</option>)}
        </select>
      </div>
      {(busca || cat) && filter !== "review" && (
        <div className="text-[13px] text-ink3 px-1 -mt-1 mb-2 flex justify-between">
          <span>Em todos os meses · {txs.length} resultado{txs.length === 1 ? "" : "s"}</span>
          <button className="text-link font-semibold" onClick={() => { setQ(""); setCat(""); }}>Limpar</button>
        </div>
      )}
      <Segmented<Filter>
        value={filter}
        onChange={setFilter}
        options={[
          { value: "all", label: "Tudo" },
          { value: "mine", label: "Meus" },
          { value: "pai", label: "Pai" },
          { value: "card", label: "Cartão" },
          { value: "review", label: review ? `Revisar ${review}` : "Revisar" },
        ]}
      />

      {filter === "card" ? (
        <Card className="mt-3">
          <div className="text-[13px] text-ink3">Compras no cartão</div>
          <Money v={-outflow} className="text-[22px] font-bold" />
          <div className="text-[13px] text-ink2 mt-1">
            Elas já estão na fatura. O que sai da conta é o pagamento da fatura, que aparece em Tudo. Aqui você só classifica cada compra.
          </div>
        </Card>
      ) : todosMeses ? (
        txs.length > 0 && (
          <Card className="mt-3 !py-3 flex justify-between gap-3 text-[13px] text-ink3">
            <span>Entrou<Money v={inflow} className="block text-[16px] font-bold text-ok" /></span>
            <span className="text-right">Saiu<Money v={-outflow} className="block text-[16px] font-bold text-ink" /></span>
          </Card>
        )
      ) : (
        <Card className="mt-3">
          <div className="text-[13px] text-ink3">Saiu {periodo === "mes" ? `em ${monthName(month).toLowerCase()}` : periodo === "tres" ? "nos últimos 3 meses" : `em ${month.slice(0, 4)}`}</div>
          <div className="flex items-baseline justify-between gap-2 flex-wrap">
            <Money v={resumo.saidas} count className="text-[28px] leading-tight font-extrabold" />
            {resumo.variacao !== null && !hidden && (
              <span className={`text-[13px] font-semibold ${resumo.variacao > 0 ? "text-alert" : resumo.variacao < 0 ? "text-ok" : "text-ink3"}`}>
                {resumo.variacao > 0 ? "▲ " : resumo.variacao < 0 ? "▼ " : ""}{Math.abs(resumo.variacao)}% vs {periodo === "mes" ? "mês anterior" : periodo === "tres" ? "3 meses antes" : "ano anterior"}
              </span>
            )}
          </div>
          {resumo.saidas > 0 && (
            <div className="mt-2">
              {periodo === "mes"
                ? <CumulativeChart data={resumo.porDia} teto={0} labels={[monthName(month), monthName(shiftMonth(month, -1))]} />
                : <TrendChart name="Saiu" fmt={brl0} data={resumo.porMes.map((x) => ({ label: monthName(x.mes).slice(0, 3), value: x.value }))} />}
            </div>
          )}
          <div className="grid grid-cols-2 gap-3 mt-3 pt-3 border-t border-line text-[13px] text-ink3">
            <span>Entrou<Money v={inflow} className="block text-[16px] font-bold text-ok" /></span>
            <span className="text-right">Resultado<Money v={inflow + outflow} signed className="block text-[16px] font-bold text-ink" /></span>
          </div>
        </Card>
      )}
      {soConta && doCartao.length > 0 && (
        <button onClick={() => setFilter("card")} className="w-full text-left text-[13px] text-ink3 px-1 mt-2">
          {doCartao.length} compra{doCartao.length === 1 ? "" : "s"} no cartão ({brl(-doCartao.reduce((s, t) => s + t.amount, 0))}) não entram nas somas: já estão no pagamento da fatura. <span className="text-link font-semibold">Ver em Cartão ›</span>
        </button>
      )}

      <Section>{filter === "review" ? "Para revisar" : "Movimentações"}</Section>
      <div>
        {txs.length ? (
          <TxList txs={txs} onOpen={setOpen} />
        ) : (
          <Card className="text-ink2">
            {filter === "review" ? "Nada para revisar. Tudo classificado." : todosMeses ? "Nada encontrado." : "Nada nesse período com esse filtro."}
          </Card>
        )}
      </div>
      <TxSheet tx={open} onClose={() => setOpen(null)} />
    </div>
  );
}
