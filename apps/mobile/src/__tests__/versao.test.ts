import { parseVersao, situacaoVersao, type Versao } from "../lib/versao";

const v = (commit: string): Versao => ({ versao: commit.slice(0, 7), commit, data: "", mudancas: ["Algo mudou"] });

describe("aviso de versão (padrão SysOrdem)", () => {
  it("aceita só o formato publicado pelo servidor", () => {
    expect(parseVersao({ versao: "abc1234", commit: "abc1234ff", data: "x", mudancas: ["a", 3] })).toEqual({
      versao: "abc1234",
      commit: "abc1234ff",
      data: "x",
      mudancas: ["a"],
    });
    expect(parseVersao({ versao: "x" })).toBeNull();
    expect(parseVersao("<html>")).toBeNull();
  });

  it("mostra 'atualizado' até a pessoa clicar em Entendi", () => {
    expect(situacaoVersao(v("aaa"), null, null)).toBe("atualizado");
    expect(situacaoVersao(v("aaa"), v("aaa"), "aaa")).toBeNull();
  });

  it("oferece 'Atualizar agora' quando o servidor tem versão mais nova", () => {
    expect(situacaoVersao(v("aaa"), v("bbb"), "aaa")).toBe("nova");
  });

  it("sem versão publicada (desenvolvimento) não mostra nada", () => {
    expect(situacaoVersao(null, null, null)).toBeNull();
  });
});
