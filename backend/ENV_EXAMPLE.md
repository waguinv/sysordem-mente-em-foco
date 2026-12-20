# Variáveis de ambiente (exemplo; não são valores reais)

NODE_ENV=development
PORT=3000
DATABASE_URL=postgresql://app:local_dev_password@localhost:5432/mente_em_foco
JWT_ACCESS_SECRET=replace_with_long_random_secret
JWT_REFRESH_SECRET=replace_with_another_long_random_secret
FIELD_ENCRYPTION_KEY=replace_with_32_byte_base64_key
FIELD_ENCRYPTION_KEY_VERSION=1
AI_PROVIDER=mock
AI_API_KEY=
AI_MODEL=
N8N_BASE_URL=http://localhost:5678
N8N_WEBHOOK_SECRET=replace_with_long_random_secret
PUSH_PROVIDER=expo
SENTRY_DSN=
APP_PUBLIC_API_URL=http://localhost:3000/api/v1
# Produção: APP_PUBLIC_API_URL=https://mentefoco.sysordemsaude.com.br/api/v1

# Central SysOrdem (ver docs/INTEGRACAO_CENTRAL.md)
SUPPORT_CENTRAL_URL=https://<endereco-da-central>/api
SUPPORT_CENTRAL_SECRET=replace_with_same_secret_configured_in_central
SUPPORT_INSTANCE_ID=mef-dev
CENTRAL_ADMIN_SECRET=replace_with_32plus_char_secret
CENTRAL_ADMIN_PORT=replace_with_internal_port

# Lojas (validação de compras e avisos oficiais; chaves reais só no servidor)
APPLE_BUNDLE_ID=
APPLE_ISSUER_ID=
APPLE_KEY_ID=
APPLE_PRIVATE_KEY_PATH=
GOOGLE_PLAY_PACKAGE_NAME=
GOOGLE_SERVICE_ACCOUNT_JSON_PATH=

# Só se Redis for adotado no futuro:
# REDIS_URL=redis://localhost:6379

Nunca usar os valores de exemplo em produção. Não versionar `.env`. Em produção, os segredos ficam no arquivo `.env.producao` do servidor, com `chmod 600`, e devem ter cópia guardada fora do servidor.
