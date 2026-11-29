"use client";

import { useState } from "react";
import { isFathers } from "@/lib/categories";
import { monthName } from "@/lib/format";
import { fatherFlow, ofMonth } from "@/lib/stats";
import { fatherBalance, fatherDelete, fatherPending, fatherMove, fatherSet, monthKey, syncFather, update, useData } from "@/lib/store";
import type { Tx } from "@/lib/types";
import { FatherChart } from "./charts";
import { Brilho } from "./Destaques";
import { TxList, TxSheet } from "./Tx";
import { Button, Card, Money, MonthSwitcher, Section, Segmented, Sheet, Title, toast } from "./ui";

type Mode = "in" | "out" | "set" | null;
const MODE_TEXT = {
  in: { title: "Ele me passou dinheiro", hint: "Seu pai te mandou dinheiro. Isso aumenta o que você deve a ele." },
  out: { title: "Paguei algo dele", hint: "Você pagou uma coisa dele com o seu dinheiro. Isso diminui o que você deve a ele; se passar, ele passa a te dever." },
  set: { title: "Definir saldo", hint: "Valor exato do crédito agora. Negativo = ele te deve." },
};

export default function Pai({ month, setMonth }: { month: string; setMonth: (m: string) => void }) {
  const d = useData();
  const bal = fatherBalance(d);
  const pend = fatherPending(d);
  const [mode, setMode] = useState<Mode>(null);
  const [open, setOpen] = useState<Tx | null>(null);
  const monthTxs = ofMonth(d.txs, month);
  const flow = fatherFlow(monthTxs);
  // Gasto do pai já desconta do crédito sozinho. Só sobra botão para o que é
  // antigo, de antes disso existir, e ainda não está no crédito.
  const noCredito = new Set(d.father.map((e) => e.txId));
  const soltas = monthTxs.filter((t) => isFathers(t.category) && !t.card && !noCredito.has(t.id));
  const sobraSolta = soltas.reduce((s, t) => s + t.amount, 0);
  const history = [...d.father].reverse();

  return (
    <div>
      <Title>Pai</Title>

      {pend.length > 0 && (
        <Card className="mb-3">
          <div className="font-semibold">Falta acertar com o crédito dele</div>
          <div className="text-[13px] text-ink2 mb-2">
            {pend.length} lançamento{pend.length === 1 ? "" : "s"} do pai ainda fora do crédito (<Money v={pend.reduce((s, t) => s + t.amount, 0)} signed />). Enquanto isso o “meu dinheiro” não reflete o que ele te deve.
          </div>
          <Button tone="primary" className="w-full" onClick={() => { update((dd) => syncFather(dd, pend)); toast("Lançado no crédito do pai"); }}>Lançar no crédito do pai</Button>
        </Card>
      )}
      <Card>
        <div className="text-ink2 text-[15px]">
          {bal > 0 ? "Você deve ao seu pai" : bal < 0 ? "Seu pai te deve" : "Vocês estão quites"}
        </div>
        <Money v={Math.abs(bal)} className="block text-[40px] leading-tight font-bold text-pai" />
        <div className="text-[13px] text-ink3">
          {bal > 0 ? "Esse valor está na sua conta, mas é dele." : bal < 0 ? "Esse valor soma ao seu dinheiro." : "Crédito zerado."}
        </div>
        <div className="grid grid-cols-2 gap-2 mt-4 text-[14px] [&>button]:!px-2 [&>button:last-child]:col-span-2">
          <Button onClick={() => setMode("in")}>Ele me passou</Button>
          <Button onClick={() => setMode("out")}>Paguei por ele</Button>
          <Button onClick={() => setMode("set")}>Definir</Button>
        </div>
      </Card>

      <div className="flex items-center justify-between mt-6 mb-2 px-1">
        <h2 className="text-[20px] font-semibold">No extrato</h2>
        <MonthSwitcher month={month} onChange={setMonth} max={monthKey()} />
      </div>
      <Card>
        <div className="grid grid-cols-3 gap-2 mb-2">
          {[
            { k: "Entrou do pai", v: flow.entrou, cor: "var(--s3)", i: <path d="M12 19V5M6 11l6-6 6 6" /> },
            { k: "Saiu em nome dele", v: flow.saiu, cor: "var(--s2)", i: <path d="M12 5v14M6 13l6 6 6-6" /> },
            { k: flow.sobrou >= 0 ? "Ficou com você" : "Você cobriu", v: Math.abs(flow.sobrou), cor: "var(--pai)", i: <path d="M5 20V10M12 20V4M19 20v-7" /> },
          ].map((x) => (
            <div key={x.k} className="rounded-2xl border border-line bg-fill p-2.5 min-w-0 text-center flex flex-col items-center gap-1">
              <Brilho cor={x.cor} tam={30}>{x.i}</Brilho>
              <div className="text-[11px] text-ink3 leading-tight">{x.k}</div>
              <Money v={x.v} className="font-bold text-[clamp(12px,3.5vw,14px)] max-w-full truncate" />
            </div>
          ))}
        </div>
        {!!flow.repasse && <Row label="Repasses (entra e sai)" v={flow.repasse} signed />}
        {soltas.length > 0 ? (
          <Button className="w-full mt-3" onClick={() => {
            update((dd) => syncFather(dd, soltas));
            toast(`${soltas.length} lançamento(s) no crédito do pai`);
          }}>
            Lançar no crédito do pai
          </Button>
        ) : null}
        <p className="text-[13px] text-ink3 mt-2">
          {soltas.length > 0
            ? <>Tem {soltas.length} lançamento(s) deste mês fora do crédito (<Money v={sobraSolta} signed />). São de antes: o que entra agora já desconta sozinho.</>
            : "Tudo deste mês já está no crédito do pai."}
        </p>
      </Card>
      {monthTxs.some((t) => isFathers(t.category)) && (
        <div className="mt-3">
          <TxList txs={monthTxs.filter((t) => isFathers(t.category))} onOpen={setOpen} />
        </div>
      )}

      <Section>Histórico do crédito</Section>
      <Card>
        <FatherChart data={d.father.map((e) => ({ label: e.date.slice(8, 10) + "/" + e.date.slice(5, 7), value: e.balanceAfter }))} />
        {history.length === 0 && <div className="text-ink2">Nenhum lançamento ainda.</div>}
        <div className="divide-y divide-line">
          {history.slice(0, 30).map((e) => (
            <button key={e.id} className="w-full flex items-center gap-3 py-2.5 text-left"
              onClick={() => confirm(`Apagar “${e.description}”?`) && update((dd) => fatherDelete(dd, e.id))}>
              <span className="flex-1 min-w-0">
                <span className="line-clamp-2 leading-snug break-words">{e.description}</span>
                <span className="block text-[13px] text-ink3">{new Date(e.date + "T12:00:00").toLocaleDateString("pt-BR")} · saldo <Money v={e.balanceAfter} /></span>
              </span>
              <Money v={e.amount} signed className={e.amount > 0 ? "text-ok" : ""} />
            </button>
          ))}
        </div>
      </Card>

      {mode && <MoveSheet mode={mode} current={bal} onClose={() => setMode(null)} />}
      <TxSheet tx={open} onClose={() => setOpen(null)} />
    </div>
  );
}

function Row({ label, v, className = "", signed }: { label: string; v: number; className?: string; signed?: boolean }) {
  return (
    <div className="flex justify-between py-1">
      <span className="text-ink2">{label}</span>
      <Money v={v} signed={signed} className={className} />
    </div>
  );
}

function MoveSheet({ mode, current, onClose }: { mode: Exclude<Mode, null>; current: number; onClose: () => void }) {
  const [value, setValue] = useState(mode === "set" ? String(Math.abs(current)).replace(".", ",") : "");
  const [desc, setDesc] = useState("");
  // "Definir" sem sinal de menos: você diz quem deve a quem e o valor
  const [lado, setLado] = useState<"devo" | "deve">(current < 0 ? "deve" : "devo");
  const n = parseFloat(value.replace(/\./g, "").replace(",", "."));

  function save() {
    if (!Number.isFinite(n)) return;
    if (mode === "set") update((d) => fatherSet(d, lado === "deve" ? -Math.abs(n) : Math.abs(n), desc || "Ajuste de saldo"));
    else update((d) => fatherMove(d, mode === "in" ? Math.abs(n) : -Math.abs(n), desc || MODE_TEXT[mode].title));
    toast("Crédito do pai atualizado");
    onClose();
  }

  return (
    <Sheet open onClose={onClose} title={MODE_TEXT[mode].title}>
      <p className="text-ink2 mb-3">{mode === "set" ? "Diga como está agora entre você e seu pai." : MODE_TEXT[mode].hint}</p>
      {mode === "set" && (
        <>
          <Segmented value={lado} onChange={setLado} options={[{ value: "devo", label: "Eu devo a ele" }, { value: "deve", label: "Ele me deve" }]} />
          <p className="text-[13px] text-ink3 px-1 mt-2 mb-3">
            {lado === "deve" ? "Ele me deve: esse valor é seu e entra no “meu dinheiro”, em “a receber”." : "Eu devo a ele: esse valor está na sua conta mas é dele, e não entra no “meu dinheiro”."}
          </p>
        </>
      )}
      <input inputMode="decimal" autoFocus placeholder="Valor em R$" value={value} onChange={(e) => setValue(e.target.value)} className="mb-2 text-[20px]" />
      <input placeholder="Descrição (opcional)" value={desc} onChange={(e) => setDesc(e.target.value)} className="mb-4" />
      <Button tone="primary" className="w-full" disabled={!Number.isFinite(n)} onClick={save}>Salvar</Button>
    </Sheet>
  );
}
