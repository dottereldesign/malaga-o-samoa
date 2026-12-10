import { spawn } from "node:child_process";
import { fileURLToPath } from "node:url";
import { createServer } from "vite";

const root = fileURLToPath(new URL("../", import.meta.url));
const host = "127.0.0.1";
const port = 5176;
const base = "/malaga-o-samoa/";
const url = `http://${host}:${port}${base}`;

if (process.argv.includes("--serve")) {
  const server = await createServer({ root, server: { host, port, strictPort: true, open: base } });
  await server.listen();
} else {
  const response = await fetch(url, { signal: AbortSignal.timeout(2000) }).catch(() => null);
  const html = response?.ok ? await response.text() : "";
  if (html.includes("@vite/client") && html.includes("Malaga o Samoa")) {
    spawn("explorer.exe", [url], { detached: true, stdio: "ignore" }).unref();
  } else {
    spawn(process.execPath, [fileURLToPath(import.meta.url), "--serve"], {
      cwd: root, detached: true, windowsHide: true, stdio: "ignore",
    }).unref();
  }
}
