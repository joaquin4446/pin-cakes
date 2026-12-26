import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";
import net from "node:net";

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const host = "127.0.0.1";
const port = Number(process.env.PINCAKES_TEST_UI_PORT || "3001");
const apiPort = Number(process.env.PINCAKES_TEST_API_PORT || "8001");
const uiEnabled = process.env.PINCAKES_TEST_ORDER_UI_ENABLED === "true";
const databaseIsolated = process.env.PINCAKES_TEST_DATABASE_ISOLATED === "true";
const apiUrl = process.env.PINCAKES_TEST_API_BASE_URL || "";
const authUrl = process.env.PINCAKES_TEST_AUTH_API_BASE_URL || "";
const requestedHost = process.env.PINCAKES_TEST_UI_HOST || "";

function isLoopbackHttpUrl(value) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

function assertConfiguration() {
  if (process.env.NODE_ENV === "production") throw new Error("Test UI refuses production mode.");
  if (!uiEnabled || !databaseIsolated) throw new Error("Test UI is disabled or TEST database isolation is not explicitly asserted.");
  if (requestedHost !== host) throw new Error(`PINCAKES_TEST_UI_HOST must be ${host}.`);
  if (!isLoopbackHttpUrl(apiUrl) || !isLoopbackHttpUrl(authUrl)) throw new Error("TEST and auth API URLs must be explicit loopback HTTP URLs.");
  if (new URL(apiUrl).host !== `${host}:${apiPort}` || new URL(authUrl).host !== `${host}:${apiPort}`) throw new Error("TEST/auth API URLs must target the configured TEST API loopback port.");
  if (!Number.isInteger(port) || port < 1024 || port > 65535) throw new Error("PINCAKES_TEST_UI_PORT must be a valid unprivileged port.");
}

function assertPortIsFree() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.once("error", (error) => reject(new Error(`Cannot verify exclusive loopback bind for ${host}:${port}: ${error.message}`)));
    server.listen({ host, port, exclusive: true }, () => server.close((error) => error ? reject(error) : resolve()));
  });
}

try {
  assertConfiguration();
  await assertPortIsFree();
} catch (error) {
  console.error(`TEST laboratory startup refused: ${error.message}`);
  process.exit(1);
}

const nextBin = process.platform === "win32" ? "node_modules/next/dist/bin/next" : "node_modules/.bin/next";
const child = spawn(process.execPath, [nextBin, "dev", "--webpack", "--hostname", host, "--port", String(port)], {
  cwd: projectRoot,
  env: {
    ...process.env,
    NODE_ENV: "development",
    PINCAKES_TEST_UI_HOST: host,
    PINCAKES_TEST_API_PORT: String(apiPort),
    PINCAKES_TEST_API_BASE_URL: apiUrl,
    PINCAKES_TEST_AUTH_API_BASE_URL: authUrl,
    PINCAKES_TEST_ORDER_UI_ENABLED: "true",
    PINCAKES_TEST_DATABASE_ISOLATED: "true",
    NEXT_PUBLIC_PINCAKES_TEST_API_BASE_URL: apiUrl,
    NEXT_PUBLIC_PINCAKES_TEST_AUTH_API_BASE_URL: authUrl,
    NEXT_PUBLIC_PINCAKES_TEST_SESSION: "true",
  },
  stdio: "inherit",
  windowsHide: true,
});

let stopping = false;
function stop(signal = "SIGTERM") {
  if (stopping) return;
  stopping = true;
  if (child.exitCode === null && child.signalCode === null) child.kill(signal);
}
process.on("SIGINT", () => stop("SIGINT"));
process.on("SIGTERM", () => stop("SIGTERM"));
child.on("error", (error) => {
  console.error(`Could not launch Next.js TEST: ${error.message}`);
  process.exitCode = 1;
});
child.on("exit", (code, signal) => {
  if (!stopping && signal) process.exitCode = 1;
  else process.exitCode = code ?? 1;
});
