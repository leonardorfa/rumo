/**
 * Trava do app: Face ID pelo próprio iPhone (WebAuthn) e PIN como reserva.
 * É uma tranca local, não login de servidor: nada sai do aparelho.
 */


export async function hashPin(pin: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(pin));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const rand = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const toB64 = (b: ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromB64 = (s: string) => {
  const b = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};

export const faceIdSupported = () =>
  typeof window !== "undefined" && !!window.PublicKeyCredential && window.isSecureContext;

/** Cadastra o Face ID deste aparelho. Devolve o id da credencial. */
export async function registerFaceId(): Promise<string> {
  const cred = (await navigator.credentials.create({
    publicKey: {
      challenge: rand(32),
      rp: { name: "Órbita" },
      user: { id: rand(16), name: "orbita", displayName: "Órbita" },
      pubKeyCredParams: [{ type: "public-key", alg: -7 }, { type: "public-key", alg: -257 }],
      authenticatorSelection: { authenticatorAttachment: "platform", userVerification: "required", residentKey: "preferred" },
      timeout: 60000,
      attestation: "none",
    },
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error("Não consegui cadastrar o Face ID.");
  return toB64(cred.rawId);
}

export const PIN_MIN = 4, PIN_MAX = 8;
/** Só tranca se existir algo que abra: PIN salvo ou Face ID. Ligada sem nenhum dos dois, o app abre. */
export const travaValida = (l: { on: boolean; pinHash: string; credId: string }) => l.on && !!(l.pinHash || l.credId);
/** O que fazer enquanto o PIN é digitado: abrir, esperar mais números ou acusar erro (só no tamanho máximo ou no botão). */
export const avaliarPin = (digitos: number, confere: boolean, confirmado = false): "abre" | "espera" | "erro" =>
  digitos >= PIN_MIN && confere ? "abre" : digitos >= PIN_MAX || confirmado ? "erro" : "espera";

/** Pede o Face ID. true = reconheceu. */
export async function verifyFaceId(credId: string): Promise<boolean> {
  try {
    const got = await navigator.credentials.get({
      publicKey: {
        challenge: rand(32),
        allowCredentials: credId ? [{ type: "public-key", id: fromB64(credId) }] : [],
        userVerification: "required",
        timeout: 60000,
      },
    });
    return !!got;
  } catch {
    return false; // cancelou ou não reconheceu: cai no PIN
  }
}
