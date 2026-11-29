"use client";

import type { MetaResumo } from "@/lib/metas";

import { useState } from "react";
import { siteDaLoja, urlDoLogo } from "@/lib/lojas";
import { catName, typeOf } from "@/lib/categories";
import { useData } from "@/lib/store";
import { Icone, type NomeIcone } from "./Icones";

// ícone e cor de cada categoria de fábrica
const MAPA: Record<string, [NomeIcone, string]> = {
  income_salary: ["dinheiro", "var(--ok)"], income_fathers: ["usuario", "var(--pai)"], income_refund: ["repetir", "var(--ok)"], income_other: ["importar", "var(--ok)"],
  fixed_spotify: ["nota", "var(--s3)"], fixed_claude: ["estrela", "var(--s6)"], fixed_smartfit: ["halter", "var(--s1)"], fixed_streaming: ["tela", "var(--s5)"], fixed_recurring: ["repetir", "var(--s2)"],
  var_bar: ["copo", "var(--s6)"], var_show: ["ingresso", "var(--s5)"], var_barber: ["tesoura", "var(--s1)"], var_care: ["gota", "var(--s5)"], var_church: ["banco", "var(--s2)"],
  var_friends: ["pessoas", "var(--s2)"], var_shopping: ["sacola", "var(--s4)"], var_clothes: ["sacola", "var(--s5)"], var_tech: ["tela", "var(--s1)"],
  var_food: ["comida", "var(--s3)"], var_delivery: ["comida", "var(--alert)"], var_transport: ["carro", "var(--s4)"], var_fuel: ["bomba", "var(--s6)"], var_car: ["carro", "var(--s2)"],
  var_health: ["saude", "var(--alert)"], var_home: ["casa", "var(--s1)"], var_house_fix: ["casa", "var(--s6)"], var_education: ["livro", "var(--s2)"], var_digital: ["tela", "var(--s4)"],
  var_travel: ["aviao", "var(--s1)"], var_pets: ["pata", "var(--s6)"], var_gifts: ["presente", "var(--s5)"], var_tax: ["banco", "var(--ink3)"], var_insurance: ["escudo", "var(--s3)"],
  var_bank: ["cartao", "var(--ink3)"], var_emergency: ["atencao", "var(--alert)"], var_annual: ["calendario", "var(--s2)"],
  savings_cdb: ["banco", "var(--ok)"], savings_invest: ["barras", "var(--ok)"],
  pay_card: ["cartao", "var(--s4)"], passthrough: ["troca", "var(--ink3)"], fathers_expense: ["usuario", "var(--pai)"], lend_out: ["pessoas", "var(--s6)"], income_debt: ["dinheiro", "var(--ok)"],
  uncategorized: ["interrogacao", "var(--ink3)"],
};

/** Quadradinho com o ícone da categoria (nas suas categorias, o emoji que você escolheu). */
export function IconeCategoria({ cat, tam = 40 }: { cat: string; tam?: number }) {
  const d = useData();
  const minha = d.config.customCats.find((c) => c.key === cat);
  const tipo = typeOf(cat);
  const [icone, cor] = MAPA[cat] ?? [tipo === "income" ? "dinheiro" : "sacola", "var(--s2)"];
  return (
    <span aria-hidden title={catName(cat, d.config.customCats)} className="ic-quadro shrink-0" style={{ width: tam, height: tam, ["--cor" as string]: cor }}>
      {minha?.icon ? <span style={{ fontSize: tam * 0.5, lineHeight: 1 }}>{minha.icon}</span> : <Icone n={icone} tam={tam * 0.55} />}
    </span>
  );
}

/** Logo da loja quando o app a reconhece; sem logo (ou sem internet), o ícone da categoria. */
export default function Marca({ descricao, cat, tam = 40 }: { descricao: string; cat: string; tam?: number }) {
  const d = useData();
  const site = d.config.prefs.logos === false ? null : siteDaLoja(d, descricao);
  const [falhou, setFalhou] = useState<string | null>(null);
  if (!site || falhou === site) return <IconeCategoria cat={cat} tam={tam} />;
  return (
    <span aria-hidden className="shrink-0 grid place-items-center overflow-hidden bg-white rounded-[12px]" style={{ width: tam, height: tam }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={urlDoLogo(site)} alt="" width={tam} height={tam} loading="lazy" decoding="async" referrerPolicy="no-referrer"
        className="w-full h-full object-contain p-[12%]"
        onError={() => setFalhou(site)}
        // quando o serviço não conhece o site, devolve um globo de 16 px
        onLoad={(e) => { if (e.currentTarget.naturalWidth < 24) setFalhou(site); }} />
    </span>
  );
}

/** O ícone de uma meta: o emoji que você escolheu ou o desenho do tipo. */
export function IconeMeta({ m, tam = 40 }: { m: MetaResumo; tam?: number }) {
  const meu = m.goal?.icon && m.goal.icon !== "🎯" ? m.goal.icon : "";
  return (
    <span className="ic-quadro" style={{ ["--cor" as string]: m.cor, width: tam, height: tam }} aria-hidden>
      {meu ? <span style={{ fontSize: tam * 0.48 }}>{meu}</span> : <Icone n={m.icone} tam={Math.round(tam * 0.52)} />}
    </span>
  );
}
