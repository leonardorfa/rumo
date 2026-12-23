"use client";

import { moneyParts, useData } from "@/lib/store";
import { Money } from "./ui";

/** De onde vem o "meu dinheiro" que as metas contam: conta, CDB, cripto e o que te devem. */
export function Partes() {
  const m = moneyParts(useData());
  const itens: [string, number, string][] = [["Disponível", m.disponivel, "barra-meu"], ["CDB líquido", m.cdb, "s2"]];
  if (m.cripto > 0) itens.push(["Cripto", m.cripto, "s6"]);
  if (m.doPai > 0) itens.push(["Pai te deve", m.doPai, "barra-pai"]);
  if (m.pessoas > 0) itens.push(["Outros te devem", m.pessoas, "barra-devem"]);
  return (
    <div className="mt-2 pt-2 border-t border-line text-[13px] text-ink2 flex flex-col gap-0.5">
      {itens.map(([t, v, q]) => (
        <div key={t} className="flex justify-between gap-2"><span className="flex items-center gap-1.5"><i className="w-2 h-2 rounded-full" style={{ background: `var(--${q})` }} aria-hidden />{t}</span><Money v={v} /></div>
      ))}
    </div>
  );
}
