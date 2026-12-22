import { localDay } from "./format";
import { catName } from "./categories";
import { exportBackup, fantasiaOn, getData, parseBackup, resetChanges, setData, snapshotNow } from "./store";
import type { Data } from "./types";

const PW_KEY = "pdf-password";

/** Há algo seu no aparelho que um backup substituiria? */
export const temDados = (d: Data) =>
  !!(d.txs.length || d.father.length || d.config.accountBalance || d.goals?.length || d.receivables?.length || d.cripto?.length ||
    d.config.cdb.tranches?.length || d.fit?.workouts.length || d.fit?.routines.length || d.fit?.weights.length || d.fit?.corridas?.length || d.fit?.corda?.log.length);

/** Restaura um .json de backup. Guarda a senha do PDF, se vier junto. */
export async function restoreFile(f: File, confirmReplace = true): Promise<number> {
  const { data, pdfPassword } = parseBackup(await f.text());
  if (confirmReplace && temDados(getData()) && !confirm(`Substituir tudo o que está no aparelho por esse backup (${data.txs.length} transações)?`)) {
    return -1;
  }
  snapshotNow(); // o que estava no aparelho fica guardado em "estados anteriores"
  setData(data);
  resetChanges();
  if (pdfPassword) {
    try {
      localStorage.setItem(PW_KEY, pdfPassword);
    } catch {
      /* sem storage: só perde o atalho da senha */
    }
  }
  return data.txs.length;
}

/** No iPhone abre a folha de compartilhar ("Salvar em Arquivos"); no PC baixa. */
export async function shareFile(file: File): Promise<boolean> {
  try {
    if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file] });
    else {
      const a = document.createElement("a");
      a.href = URL.createObjectURL(file);
      a.download = file.name;
      a.click();
      URL.revokeObjectURL(a.href);
    }
    return true;
  } catch {
    return false; // cancelou a folha de compartilhar
  }
}

export async function saveBackup(): Promise<boolean> {
  if (fantasiaOn()) { alert("Desligue o modo fantasia para salvar o backup: agora o app mostra números inventados."); return false; }
  const d = getData();
  const ok = await shareFile(new File([exportBackup(d)], `orbita-backup-${localDay()}.json`, { type: "application/json" }));
  if (ok) {
    setData({ ...d, lastBackup: new Date().toISOString() });
    resetChanges(); // o backup acabou de guardar tudo
  }
  return ok;
}

/** Planilha com tudo, no formato do Excel brasileiro (; e vírgula decimal). */
export function toCsv(d: Data): string {
  const cell = (v: string) => (/[";\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);
  const linhas = [...d.txs]
    .sort((a, b) => (a.date < b.date ? -1 : 1))
    .map((t) => [
      t.date.split("-").reverse().join("/"),
      t.description,
      t.amount.toFixed(2).replace(".", ","),
      catName(t.category, d.config.customCats),
      t.card ? "cartão" : t.manual ? "manual" : "extrato",
      t.note ?? "",
    ].map(cell).join(";"));
  return "﻿Data;Descrição;Valor;Categoria;Origem;Nota\n" + linhas.join("\n");
}

export const exportCsv = () =>
  fantasiaOn() ? (alert("Desligue o modo fantasia para exportar a planilha."), Promise.resolve(false)) : shareFile(new File([toCsv(getData())], `orbita-${localDay()}.csv`, { type: "text/csv" }));
