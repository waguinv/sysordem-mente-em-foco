import { createHash, randomBytes } from "node:crypto";

/** Token opaco aleatório (refresh, redefinição de senha). O banco guarda só o hash. */
export function novoTokenOpaco(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}
