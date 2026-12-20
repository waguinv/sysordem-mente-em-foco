# Versão web do app (Expo), servida pelo nginx em mentefoco.sysordemsaude.com.br.
# Uso: docker build -f infra/docker/web.Dockerfile --target dist --output type=local,dest=<pasta> .
FROM node:26-slim AS build
RUN npm install -g pnpm@12.18.0
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml .npmrc ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/mobile/package.json apps/mobile/
RUN pnpm install --frozen-lockfile --filter "@mef/mobile..."
COPY packages/shared packages/shared
COPY apps/mobile apps/mobile
ARG EXPO_PUBLIC_COMMIT=""
# Mesmo domínio do site: a API fica em /api/v1 (o nginx repassa).
ENV EXPO_PUBLIC_API_URL=/api/v1 EXPO_PUBLIC_COMMIT=${EXPO_PUBLIC_COMMIT} EXPO_NO_TELEMETRY=1 CI=1
RUN pnpm --filter @mef/shared build && cd apps/mobile && npx expo export --platform web --output-dir /dist

FROM scratch AS dist
COPY --from=build /dist /
