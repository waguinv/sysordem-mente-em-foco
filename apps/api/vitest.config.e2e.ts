import { defineConfig } from "vitest/config";

// Testes de integração: precisam do PostgreSQL local (infra/docker-compose.yml) ou do serviço do CI.
// O banco de testes é apagado e recriado a cada execução; só é aceito banco com nome terminado em "_test".
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: "./",
    include: ["test/**/*.e2e-spec.ts"],
    globalSetup: ["./test/global-setup.ts"],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
