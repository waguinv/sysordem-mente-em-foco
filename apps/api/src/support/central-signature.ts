import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Assinatura do contrato de suporte SysOrdem (os dois sentidos):
 *   X-SysOrdem-Timestamp: <unix seconds>
 *   X-SysOrdem-Signature: sha256=<hex(HMAC_SHA256(secret, "<timestamp>.<corpo bruto>"))>
 * Janela anti-replay de 300 s, comparação em tempo constante.
 */
export const JANELA_SEGUNDOS = 300;

export function assinar(segredo: string, timestamp: number, corpo: string): string {
  return `sha256=${createHmac("sha256", segredo).update(`${timestamp}.${corpo}`).digest("hex")}`;
}

export function conferirAssinatura(
  segredo: string,
  timestampCabecalho: string | undefined,
  assinaturaCabecalho: string | undefined,
  corpo: string,
  agoraSegundos: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!timestampCabecalho || !assinaturaCabecalho || !/^\d{1,12}$/.test(timestampCabecalho)) return false;
  const ts = Number(timestampCabecalho);
  if (Math.abs(agoraSegundos - ts) > JANELA_SEGUNDOS) return false;
  const esperado = Buffer.from(assinar(segredo, ts, corpo));
  const recebido = Buffer.from(assinaturaCabecalho);
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}
