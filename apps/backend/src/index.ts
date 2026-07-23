import { buildServer } from "./server.js";
import { loadEnv } from "./env.js";

const env = loadEnv();
const app = await buildServer();

app
  .listen({ port: env.PORT, host: env.HOST })
  .then((address) => {
    console.log(`fourthwall backend listening at ${address}`);
  })
  .catch((error) => {
    console.error(error);
    process.exit(1);
  });
