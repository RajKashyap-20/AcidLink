import { existsSync } from "node:fs";
import { envFile } from "./src/config/index.js";

if (existsSync(envFile)) process.loadEnvFile(envFile);

const { startServer } = await import("./src/app.js");
await startServer();
