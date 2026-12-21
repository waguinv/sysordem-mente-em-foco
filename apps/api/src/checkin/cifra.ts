import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

/**
 * Criptografia dos textos livres (observações do check-in) antes de irem ao banco: AES-256-GCM.
 * Formato guardado: "v1:<iv>:<tag>:<cifrado>" (base64). O "v1" é a versão da chave, para permitir trocá-la depois.
 * A chave vem de NOTES_ENCRYPTION_KEY (64 caracteres hexadecimais) e nunca aparece em log.
 */
const VERSAO = "v1";

export class Cifra {
  private readonly chave: Buffer;

  constructor(chaveHex: string) {
    if (!/^[0-9a-f]{64}$/i.test(chaveHex)) throw new Error("Configuração inválida: NOTES_ENCRYPTION_KEY precisa de 64 caracteres hexadecimais");
    this.chave = Buffer.from(chaveHex, "hex");
  }

  cifrar(texto: string): string {
    const iv = randomBytes(12);
    const c = createCipheriv("aes-256-gcm", this.chave, iv);
    const cifrado = Buffer.concat([c.update(texto, "utf8"), c.final()]);
    return [VERSAO, iv.toString("base64"), c.getAuthTag().toString("base64"), cifrado.toString("base64")].join(":");
  }

  decifrar(guardado: string): string {
    const [versao, iv, tag, cifrado] = guardado.split(":");
    if (versao !== VERSAO || !iv || !tag || cifrado === undefined) throw new Error("Texto cifrado em formato desconhecido");
    const d = createDecipheriv("aes-256-gcm", this.chave, Buffer.from(iv, "base64"));
    d.setAuthTag(Buffer.from(tag, "base64"));
    return Buffer.concat([d.update(Buffer.from(cifrado, "base64")), d.final()]).toString("utf8");
  }
}
