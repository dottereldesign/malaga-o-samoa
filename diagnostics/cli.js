import { commands, query, queryArgs } from "./storage.js";

import { symbolicate } from "./symbols.js";
import {labReports,rendererReport} from "./lab.js";

const [operation = "summary", ...arguments_] = process.argv.slice(2);
try {
  if (operation === "renderer") {
    console.log(JSON.stringify(await rendererReport(),null,2));
  } else if (operation === "lab") {
    console.log(JSON.stringify(await labReports(),null,2));
  } else if (operation === "symbolicate") {
    const [release, bundle, line, column] = arguments_;
    if (arguments_.length !== 4) throw Error("Use symbolicate <release> <bundle.js> <line> <column>.");
    const result=await symbolicate(release,bundle,Number(line),Number(column));
    console.log(JSON.stringify(result));
    process.exitCode=result.status==="ok"?0:2;
  } else await showReport();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
async function showReport() {
  if (!commands.includes(operation)) throw new Error("Use summary, slow, errors, health or incident <id>.");
  const id = operation === "incident" ? arguments_.shift() : null;
  let jsonLines = false;
  const params = new URLSearchParams();
  while (arguments_.length) {
    const key = arguments_.shift();
    if (key === "--json") continue;
    if (key === "--jsonl" && operation === "incident") {
      jsonLines = true;
      continue;
    }
    if (!key.startsWith("--") || !arguments_.length) throw new Error("Invalid query arguments.");
    params.set(key.slice(2), arguments_.shift());
  }
  const args = queryArgs(params);
  if (id) args.id = id;
  const report = await query(operation, args);
  if (jsonLines && report.status === "ok") {
    for (const entry of report.timeline) console.log(JSON.stringify(entry));
  } else {
    console.log(JSON.stringify(report, null, 2));
  }
  if (report.status === "unknown_incident") process.exitCode = 2;
}
