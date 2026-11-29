import { existsSync } from "node:fs";
import { envFile } from "./src/config/index.js";
import { startServer } from "./src/app.js";

if (existsSync(envFile)) process.loadEnvFile(envFile);

await startServer();
