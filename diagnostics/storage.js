import { spawn } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { screens, uuid } from "./schema.js";
const script = fileURLToPath(new URL("store.py",import.meta.url));
export function databasePath() {
  return process.env.MALAGA_DIAGNOSTICS_DB || path.join(process.env.LOCALAPPDATA || process.env.XDG_STATE_HOME || path.join(os.homedir(),".local","state"),"Malaga-o-Samoa","diagnostics.sqlite3");
}
export function queryArgs(params) {
  const args = {};
  for (const [key,value] of params) {
    if (key === "since" && /^(?:[1-9]|1[0-9]|2[0-4])h$/.test(value)) args.hours = Number(value.slice(0,-1));
    else if (key === "screen" && screens.includes(value)) args.screen=value;
    else if (key === "pipeline" && ["classic","gpu"].includes(value)) args.pipeline=value;
    else if (key === "release" && /^(local|[a-f0-9]{7,40})$/.test(value)) args.release=value;
    else if (key === "style" && ["kingdom","watercolour","golden-hour","studio"].includes(value)) args.style=value;
    else if (["ocean","land","icons"].includes(key) && /^[1-9]\d?$/.test(value) &&
        Number(value)<={ocean:30,land:20,icons:40}[key]) args[key]=Number(value);
    else if (key === "engine" && ["chromium","gecko","webkit","other"].includes(value)) args.engine=value;
    else throw new Error("Unknown or invalid filter");
  }
  return args;
}
export const commands = ["summary","health","slow","errors","incident"];
export function query(op,args={},events=[]) {
  if (!commands.includes(op) && op!=="ingest" && op!=="purge") throw new Error("Unknown diagnostic operation");
  if (op==="incident" && !uuid.test(args.id)) throw new Error("Invalid incident code");
  return new Promise((resolve,reject) => {
    const child = spawn(process.env.MALAGA_PYTHON || (process.platform==="win32"?"python":"python3"),[script],{stdio:["pipe","pipe","ignore"],windowsHide:true,timeout:20000});
    let out="";
    child.stdout.setEncoding("utf8").on("data",chunk=>{out+=chunk});
    child.on("error",()=>reject(new Error("Local diagnostics requires Python 3 with SQLite. Check MALAGA_PYTHON.")));
    child.on("close",code=>{try {if(code!==0) throw new Error();resolve(JSON.parse(out));}catch{reject(new Error("Local diagnostics database is unavailable."));}});
    child.stdin.on("error",()=>{});
    child.stdin.end(JSON.stringify({path:databasePath(),op,args,events}));
  });
}
