import { argon2, randomBytes, timingSafeEqual } from "node:crypto";

/**
 * Hash de senha com argon2id do próprio Node (node:crypto), sem dependência nativa externa.
 * Parâmetros conforme recomendação OWASP para argon2id (m=19 MiB, t=2, p=1).
 * Formato guardado: $argon2id$v=19$m=19456,t=2,p=1$<salt base64>$<hash base64>
 */
const PARAMS = { memory: 19456, passes: 2, parallelism: 1, tagLength: 32 } as const;

function derivar(senha: string, salt: Buffer, p: { memory: number; passes: number; parallelism: number; tagLength: number }): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    argon2("argon2id", { message: senha, nonce: salt, ...p }, (err, chave) => (err ? reject(err) : resolve(chave)));
  });
}

export async function gerarHashSenha(senha: string): Promise<string> {
  const salt = randomBytes(16);
  const hash = await derivar(senha, salt, PARAMS);
  return `$argon2id$v=19$m=${PARAMS.memory},t=${PARAMS.passes},p=${PARAMS.parallelism}$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export async function conferirSenha(senha: string, guardado: string): Promise<boolean> {
  const m = /^\$argon2id\$v=19\$m=(\d+),t=(\d+),p=(\d+)\$([^$]+)\$([^$]+)$/.exec(guardado);
  if (!m) return false;
  const [, mem, t, p, saltB64, hashB64] = m;
  const esperado = Buffer.from(hashB64!, "base64");
  const obtido = await derivar(senha, Buffer.from(saltB64!, "base64"), {
    memory: Number(mem),
    passes: Number(t),
    parallelism: Number(p),
    tagLength: esperado.length,
  });
  return obtido.length === esperado.length && timingSafeEqual(obtido, esperado);
}

/** Hash usado para comparar senha de conta inexistente no mesmo tempo (evita descobrir e-mails pelo tempo). */
export const HASH_FALSO =
  "$argon2id$v=19$m=19456,t=2,p=1$AAAAAAAAAAAAAAAAAAAAAA==$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";
