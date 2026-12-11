import { mkdir, readFile, writeFile } from "node:fs/promises";
import { SourceMap } from "node:module";
import path from "node:path";
import { databasePath } from "./storage.js";

import { bundleName } from "./schema.js";
const releaseName = /^(?:local|[a-f0-9]{7,40})$/;
const directory = () => process.env.MALAGA_SOURCEMAPS_DIR || path.join(path.dirname(databasePath()), "symbols");

// Keep only repository source paths. Mappings contain no source code, names or local paths.
function scrub(map) {
  const sources = map.sources.map(source => {
    const relative = source.replaceAll("\\","/").match(/(?:^|\/)(src\/[A-Za-z0-9_./-]+)$/)?.[1];
    return relative && !relative.split("/").includes("..") ? relative : "[dependency]";
  });
  return {version:3, sources, names:map.names.map(()=>""), mappings:map.mappings};
}

export function privateSymbols(release) {
  if (!releaseName.test(release)) throw Error("Invalid local release identifier.");
  return {
    name:"malaga-private-symbols", enforce:"post",
    transformIndexHtml(html) { return html.replaceAll("__GUIDE_STATIC_RELEASE__", release); },
    generateBundle: {
      order:"post",
      async handler(_, bundle) {
        const jobs=[];
        for (const [file,asset] of Object.entries(bundle)) {
          if (!file.endsWith(".map")) continue;
          delete bundle[file];
          const name=path.basename(file,".map");
          if (asset.type!=="asset" || !bundleName.test(name)) continue;
          const symbols=scrub(JSON.parse(String(asset.source)));
          jobs.push((async()=>{
            const dir=path.join(directory(), release);
            await mkdir(dir,{recursive:true,mode:0o700});
            await writeFile(path.join(dir,name+".map"),JSON.stringify(symbols),{mode:0o600});
          })());
        }
        await Promise.all(jobs);
      }
    }
  };
}

export async function symbolicate(release, bundle, line, column) {
  if (!releaseName.test(release) || !bundleName.test(bundle) ||
      ![line,column].every(n=>Number.isSafeInteger(n)&&n>=1&&n<=10000000))
    throw Error("Use symbolicate <release> <bundle.js> <line> <column>.");
  let map;
  try { map=JSON.parse(await readFile(path.join(directory(),release,bundle+".map"),"utf8")); }
  catch (error) { if(error.code==="ENOENT")return {status:"missing_symbols"};throw error; }
  const point=new SourceMap(map).findEntry(line-1,column-1);
  if (!point.originalSource || point.originalSource==="[dependency]" || point.generatedLine!==line-1) return {status:"unmapped"};
  return {status:"ok",source:point.originalSource,line:point.originalLine+1,column:point.originalColumn+1};
}
