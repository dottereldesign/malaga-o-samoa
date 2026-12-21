import {execFileSync} from "node:child_process";
import {createServer} from "node:http";
import {cp, mkdtemp, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join, resolve} from "node:path";

// Two independently fingerprinted copies of the production guide. Switching
// the origin removes a lazy chunk that an older tab may still need offline.
export async function updateSite() {
  const dist = resolve("dist");
  const previous = await mkdtemp(join(tmpdir(), "malaga-update-"));
  const chunk = "assets/previous-1a2b3c4d.js";
  const scope = "/malaga-o-samoa/";
  const mime = {html:"text/html", js:"text/javascript", css:"text/css", json:"application/json",
    svg:"image/svg+xml", webp:"image/webp", woff2:"font/woff2", m4a:"audio/mp4", mp3:"audio/mpeg"};
  let published = false, offline = false;
  const server = createServer(async (req, res) => {
    if (offline) return res.destroy();
    const pathname = new URL(req.url, "http://localhost").pathname;
    const file = pathname.slice(scope.length) || "index.html";
    if (!pathname.startsWith(scope) || !/^[\w./-]+$/.test(file) || file.includes("..")) {
      return res.writeHead(404).end();
    }
    try {
      const bytes = await readFile(join(published ? dist : previous, file));
      res.writeHead(200, {"Cache-Control":"no-store",
        "Content-Type":mime[file.split(".").pop()] || "application/octet-stream"});
      res.end(bytes);
    } catch { res.writeHead(404).end(); }
  });
  async function close() {
    server.closeAllConnections();
    if (server.listening) await new Promise(done => server.close(done));
    await rm(previous, {recursive:true, force:true});
  }
  try {
    const html = await readFile(join(dist, "index.html"), "utf8");
    const build = html.match(/name="guide-build" content="([a-f0-9]{16})"/)[1];
    await cp(dist, previous, {recursive:true});
    await writeFile(join(previous,"index.html"), html.replace(build,"__GUIDE_BUILD__"));
    await writeFile(join(previous,chunk), "export default 'previous'");
    execFileSync(process.execPath, ["scripts/offline.mjs", previous]);
    await new Promise((done, fail) => server.once("error", fail).listen(0,"127.0.0.1",done));
    return {
      url:"http://127.0.0.1:" + server.address().port + scope, build, chunk,
      publish() { published = true; },
      disconnect() { offline = true; },
      reconnect() { offline = false; },
      close,
    };
  } catch (error) { await close(); throw error; }
}
