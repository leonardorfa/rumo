// Reconhece a loja pela descrição do extrato, para mostrar o logo ao lado do gasto.
// Só o endereço do site da marca sai do aparelho (nunca a descrição, o valor ou a data).
import { normalize } from "./classifier";
import type { Data } from "./types";

// [trecho da descrição, site]. A ordem importa: o mais específico vem antes.
const LOJAS: [RegExp, string][] = [
  [/IFOOD|IFD\*/, "ifood.com.br"], [/UBER ?\*?EATS/, "ubereats.com"], [/\bUBER/, "uber.com"], [/\b99 ?(APP|POP|TAXI|\*)|\b99APP/, "99app.com"],
  [/RAPPI/, "rappi.com.br"], [/ZE DELIVERY/, "ze.delivery"],
  [/MC ?DONALD|MEQUI|ARCOS DOURADOS/, "mcdonalds.com.br"], [/BURGER ?KING|\bBK BRASIL/, "burgerking.com.br"], [/SUBWAY/, "subway.com"],
  [/STARBUCKS/, "starbucks.com.br"], [/OUTBACK/, "outback.com.br"], [/HABIB/, "habibs.com.br"], [/GIRAFFAS/, "giraffas.com.br"], [/\bKFC\b/, "kfc.com.br"],
  [/PIZZA ?HUT/, "pizzahut.com.br"], [/DOMINO.?S/, "dominos.com.br"], [/BOB.?S\b/, "bobs.com.br"], [/SPOLETO/, "spoleto.com.br"], [/MADERO/, "restaurantemadero.com.br"],
  [/CACAU ?SHOW/, "cacaushow.com.br"], [/KOPENHAGEN/, "kopenhagen.com.br"], [/OAKBERRY/, "oakberry.com"],
  [/CARREFOUR/, "carrefour.com.br"], [/PAO DE ACUCAR/, "paodeacucar.com"], [/ASSAI/, "assai.com.br"], [/ATACADAO/, "atacadao.com.br"],
  [/DIA A DIA ?(ATACAD|SUPER)/, "superdiaadia.com.br"], [/BIG ?BOX/, "bigbox.com.br"], [/\bHORTIFRUTI/, "hortifruti.com.br"], [/\bOBA ?HORTI/, "redeoba.com.br"],
  [/MERCADO ?LIVRE|MERCADOLIVRE|\bMELI\b/, "mercadolivre.com.br"], [/MERCADO ?PAGO|\bMP ?\*/, "mercadopago.com.br"],
  [/AMAZON ?PRIME|PRIME ?VIDEO/, "primevideo.com"], [/AMAZON|AMZN/, "amazon.com.br"], [/SHOPEE/, "shopee.com.br"], [/SHEIN/, "shein.com"], [/ALIEXPRESS/, "aliexpress.com"], [/TEMU\b/, "temu.com"],
  [/MAGAZINE ?LUIZA|MAGALU/, "magazineluiza.com.br"], [/AMERICANAS/, "americanas.com.br"], [/CASAS ?BAHIA/, "casasbahia.com.br"], [/KABUM/, "kabum.com.br"],
  [/RENNER/, "lojasrenner.com.br"], [/RIACHUELO/, "riachuelo.com.br"], [/\bC ?& ?A\b|\bCEA MODAS/, "cea.com.br"], [/\bZARA\b/, "zara.com"], [/\bNIKE/, "nike.com.br"], [/ADIDAS/, "adidas.com.br"],
  [/CENTAURO/, "centauro.com.br"], [/DECATHLON/, "decathlon.com.br"], [/NETSHOES/, "netshoes.com.br"], [/BOTICARIO/, "boticario.com.br"], [/\bNATURA\b/, "natura.com.br"], [/SEPHORA/, "sephora.com.br"],
  [/LEROY/, "leroymerlin.com.br"], [/KALUNGA/, "kalunga.com.br"], [/PETZ\b/, "petz.com.br"], [/COBASI/, "cobasi.com.br"],
  [/SPOTIFY/, "spotify.com"], [/NETFLIX/, "netflix.com"], [/DISNEY/, "disneyplus.com"], [/HBO ?MAX|\bHBOMAX/, "max.com"], [/GLOBOPLAY/, "globoplay.globo.com"], [/DEEZER/, "deezer.com"], [/YOUTUBE/, "youtube.com"],
  [/APPLE\.COM|APPLE ?BILL|ITUNES/, "apple.com"], [/GOOGLE/, "google.com"], [/MICROSOFT|XBOX/, "microsoft.com"], [/PLAYSTATION|\bPSN\b/, "playstation.com"], [/NINTENDO/, "nintendo.com"], [/STEAM(GAMES|POWERED)?\b/, "steampowered.com"],
  [/ANTHROPIC|CLAUDE\.AI/, "claude.ai"], [/OPENAI|CHATGPT/, "openai.com"], [/CANVA/, "canva.com"], [/ADOBE/, "adobe.com"], [/GITHUB/, "github.com"], [/VERCEL/, "vercel.com"], [/HOSTINGER/, "hostinger.com.br"], [/REGISTRO\.? ?BR/, "registro.br"],
  [/SMART ?FIT/, "smartfit.com.br"], [/BLUE ?FIT/, "bluefit.com.br"], [/WELLHUB|GYMPASS/, "wellhub.com"], [/TOTALPASS/, "totalpass.com"],
  [/DROGASIL/, "drogasil.com.br"], [/DROGA ?RAIA/, "drogaraia.com.br"], [/DROGARIAS? PACHECO/, "drogariaspacheco.com.br"], [/PAGUE ?MENOS/, "paguemenos.com.br"], [/DROGARIA ARAUJO/, "araujo.com.br"], [/DROGARIA SAO PAULO|DROGARIASP/, "drogariasaopaulo.com.br"],
  [/IPIRANGA/, "ipiranga.com.br"], [/\bSHELL\b/, "shell.com.br"], [/PETROBRAS|BR ?MANIA/, "petrobras.com.br"],
  [/LATAM/, "latamairlines.com"], [/VOEGOL|GOL LINHAS/, "voegol.com.br"], [/AZUL ?(LINHAS|VIAGENS)|VOEAZUL/, "voeazul.com.br"], [/BOOKING/, "booking.com"], [/AIRBNB/, "airbnb.com.br"], [/BUSER/, "buser.com.br"],
  [/INGRESSO\.COM|INGRESSOCOM/, "ingresso.com"], [/SYMPLA/, "sympla.com.br"], [/EVENTIM/, "eventim.com.br"], [/CINEMARK/, "cinemark.com.br"], [/KINOPLEX/, "kinoplex.com.br"], [/CINEPOLIS/, "cinepolis.com.br"],
  [/\bVIVO ?(S\.?A|MOVEL|FIBRA|EASY)|TELEFONICA/, "vivo.com.br"], [/\bCLARO ?(S\.?A|PAY|FLEX|MOVEL|NET)|CLARO\*/, "claro.com.br"], [/\bTIM ?(S\.?A|CELULAR|\*)/, "tim.com.br"], [/NEOENERGIA|\bCEB\b/, "neoenergia.com"], [/CAESB/, "caesb.df.gov.br"],
  [/C6 ?BANK|BANCO C6/, "c6bank.com.br"], [/NUBANK|NU PAGAMENTOS/, "nubank.com.br"], [/ITAU/, "itau.com.br"], [/BRADESCO/, "bradesco.com.br"], [/SANTANDER/, "santander.com.br"], [/CAIXA ECONOMICA/, "caixa.gov.br"], [/BANCO DO BRASIL/, "bb.com.br"], [/BANCO INTER\b/, "inter.co"], [/PICPAY/, "picpay.com"], [/PAYPAL/, "paypal.com"],
];

/** Chave usada para lembrar o site que você escolheu para uma loja. */
export const chaveLoja = (descricao: string) => normalize(descricao);
/** Aceita "loja.com.br" ou um endereço completo; devolve só o domínio, ou "" se não for um. */
export function limparSite(v: string): string {
  const s = v.trim().toLowerCase().replace(/^[a-z]+:\/\//, "").replace(/^www\./, "").split(/[/?#\s]/)[0];
  return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(s) ? s : "";
}
/** Site da loja: o que você escolheu para ela, senão o reconhecido pelo nome. null = sem logo. */
export function siteDaLoja(d: Data, descricao: string): string | null {
  const meu = d.config.lojas?.[chaveLoja(descricao)];
  if (meu !== undefined) return meu || null; // "" = você pediu sem logo
  // transferência entre pessoas não é loja: o nome de alguém não pode virar logo
  if (/\bPIX (ENVIADO|RECEBIDO)\b|\bTED\b|TRANSF/i.test(descricao) && !/PAGAMENTOS?|LTDA|S\.?A\b/i.test(descricao)) return null;
  const alvo = descricao.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();
  return LOJAS.find(([re]) => re.test(alvo))?.[1] ?? null;
}
export const urlDoLogo = (site: string) => `https://www.google.com/s2/favicons?domain=${encodeURIComponent(site)}&sz=128`;
/** Escolher (ou apagar) o site de uma loja. `undefined` volta ao automático. */
export function definirSite(d: Data, descricao: string, site: string | undefined): Data {
  const lojas = { ...(d.config.lojas ?? {}) };
  if (site === undefined) delete lojas[chaveLoja(descricao)];
  else lojas[chaveLoja(descricao)] = site;
  return { ...d, config: { ...d.config, lojas } };
}
