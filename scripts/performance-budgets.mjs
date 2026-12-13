import {readFile} from "node:fs/promises";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

// Production bytes before compression. Keep these deterministic gates
// separate from timing probes affected by the host and graphics driver.
export const limits = {core:4_500_000, javascript:1_300_000, offline:17_000_000};

export function checkBuild({groups,sizes}) {
  const bytes = files => files.reduce((total,file) => total + sizes[file],0);
  const measured = {
    core:bytes(groups.core),
    javascript:bytes(Object.keys(sizes).filter(file=>file.endsWith(".js"))),
    offline:bytes(Object.values(groups).flat()),
  };
  for (const [name,max] of Object.entries(limits)) {
    if (!(measured[name]>0 && measured[name]<=max)) throw Error(name+" bytes "+measured[name]+" outside budget of "+max);
  }
  return measured;
}

export function labFailures(rows) {
  const failures = [];
  function check(name,field,max,count=1) {
    const values = rows.filter(row=>row.name===name).map(row=>row[field]).sort((a,b)=>a-b);
    if (values.length!==count || !values.every(Number.isFinite)) {
      failures.push(name+" missing "+field+" observations");
      return;
    }
    const median = values[Math.floor(count/2)];
    if (median>max) failures.push(name+" "+field+" "+median+" exceeds "+max);
  }
  check("First visit","lcp",4000,3);
  check("Returning visit","lcp",2000,3);
  check("Search accommodation","cls",.1);
  check("Search accommodation","nextFrameMs",200);
  for (const name of ["Island switch","Saved to map"]) check(name,"frameP95Ms",150);
  return failures;
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  const script = await readFile(join(process.env.MALAGA_BUILD_DIR || "dist","sw.js"),"utf8");
  const manifest = JSON.parse(script.match(/^const manifest = (.*);$/m)[1]);
  console.log("Production byte budgets",checkBuild(manifest));
}
