import path from "node:path";
import { pathToFileURL } from "node:url";
import { createApp } from "./app.js";
import { SERVER_PORT } from "./config/constants.js";
import { logger } from "./config/logger.js";

const invokedDirectly =
  process.argv[1] !== undefined &&
  pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url;

if (invokedDirectly) {
  const { httpServer } = createApp();
  httpServer.listen(SERVER_PORT, () => {
    logger.info({ port: SERVER_PORT }, "Gully Auction server listening");
  });
}
