import "dotenv/config";

import { criarApp } from "./app.factory.js";
import { carregarEnv } from "./config/env.js";

const env = carregarEnv();
const app = await criarApp(env);
await app.listen(env.PORT);
