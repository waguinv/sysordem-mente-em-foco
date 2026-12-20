import { readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

import { TELAS } from "@mef/shared";

const PASTA_ROTAS = join(__dirname, "..", "app");

/** Converte um arquivo de src/app na rota do Expo Router ("suporte/index.tsx" → "/suporte"). */
function rotasDoApp(pasta: string = PASTA_ROTAS): string[] {
  return readdirSync(pasta).flatMap((nome) => {
    const caminho = join(pasta, nome);
    if (statSync(caminho).isDirectory()) return rotasDoApp(caminho);
    if (!/\.tsx$/.test(nome) || nome.startsWith("_") || nome.startsWith("+")) return [];
    const partes = relative(PASTA_ROTAS, caminho).replace(/\.tsx$/, "").split(sep).filter((p) => !/^\(.*\)$/.test(p));
    if (partes[partes.length - 1] === "index") partes.pop();
    return [`/${partes.join("/")}`];
  });
}

describe("catálogo de telas (padrão SysOrdem MEF-MOD-NN)", () => {
  const rotas = rotasDoApp();

  it("toda rota do app tem código no catálogo", () => {
    expect(rotas.length).toBeGreaterThan(0);
    expect(rotas.filter((r) => !TELAS.some((t) => t.rota === r))).toEqual([]);
  });

  it("nenhum código do catálogo aponta para rota que não existe", () => {
    expect(TELAS.filter((t) => t.rota !== null && !rotas.includes(t.rota)).map((t) => t.codigo)).toEqual([]);
  });
});
