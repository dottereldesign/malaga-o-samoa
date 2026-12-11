import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp, mkdir, readdir, readFile, rm, writeFile} from "node:fs/promises";
import {tmpdir} from "node:os";
import path from "node:path";
import {build} from "vite";
import {randomUUID} from "node:crypto";
import {validEvent} from "../diagnostics/schema.js";
import {privateSymbols, symbolicate} from "../diagnostics/symbols.js";

test("private symbols resolve a shipped JS location while the published assets omit all maps and source",async()=>{
  const folder=await mkdtemp(path.join(tmpdir(),"malaga-symbols-"));
  const previous=process.env.MALAGA_SOURCEMAPS_DIR;
  process.env.MALAGA_SOURCEMAPS_DIR=path.join(folder,"symbols");
  try{
    const outDir=path.join(folder,"dist"),release="1234567";
    const file=path.join(folder,"src","symbol-probe.js");
    await mkdir(path.dirname(file));
    await writeFile(file,"export const readFlag = () => localStorage.getItem('flag');");
    await build({configFile:false,logLevel:"error",publicDir:false,plugins:[privateSymbols(release)],build:{
      outDir,sourcemap:"hidden",rollupOptions:{input:file,
      preserveEntrySignatures:"strict",output:{entryFileNames:"assets/preferences-[hash].js"}}
    }});
    const files=await readdir(path.join(outDir,"assets"));
    assert.equal(files.length,1);
    assert.match(files[0],/^preferences-[\w-]{8}\.js$/);
    const text=await readFile(path.join(outDir,"assets",files[0]),"utf8");
    assert.doesNotMatch(text,/sourceMappingURL/);
    const stored=JSON.parse(await readFile(path.join(process.env.MALAGA_SOURCEMAPS_DIR,release,files[0]+".map"),"utf8"));
    assert.ok(stored.sources.includes("src/symbol-probe.js"));
    assert.equal(stored.sourcesContent,undefined);
    assert.ok(stored.names.every(name=>!name));
    const index=text.indexOf("localStorage");assert.ok(index>=0);
    const lines=text.slice(0,index).split("\n");
    const original=await symbolicate(release,files[0],lines.length,lines.at(-1).length+1);
    assert.equal(original.source,"src/symbol-probe.js");
    assert.ok(original.line>=1);
    assert.equal((await symbolicate("7654321",files[0],1,1)).status,"missing_symbols");
    const event={id:randomUUID(),session:randomUUID(),release,at:Date.now(),screen:"boot",action:"error",result:"failed",fault:"runtime",bundle:files[0],line:1,column:1};
    assert.ok(validEvent(event));
    for(const bad of [{bundle:"../../secret.js"}, {bundle:"https://example.com/"+files[0]}, {bundle:"user.js"}, {line:0}, {column:1.2}, {fault:"promise"}]){
      assert.equal(validEvent({...event,...bad}),false);
    }
  }finally{
    if(previous===undefined)delete process.env.MALAGA_SOURCEMAPS_DIR;else process.env.MALAGA_SOURCEMAPS_DIR=previous;
    await rm(folder,{recursive:true,force:true});
  }
});
test("early browser handler strips sensitive error details and keeps only eligible bundle coordinates", async()=>{
  const {runInNewContext}=await import("node:vm");
  const html=await readFile(new URL("../index.html",import.meta.url),"utf8");
  const source=html.match(/<script>([\s\S]*?)<\/script>/)[1].replaceAll("%BASE_URL%","/app/");
  const listeners={}, win={};
  runInNewContext(source,{window:win,location:new URL("http://localhost/app/"),URL,addEventListener:(type,listener)=>{listeners[type]=listener;},setTimeout:()=>1});
  function fire(filename,lineno=2){
    listeners.error({target:win,filename,lineno,colno:8,message:"Private note",error:{stack:"Private URL"}});
    return JSON.parse(JSON.stringify(win.__guideFaults.pop()));
  }
  assert.deepEqual(fire("http://localhost/app/assets/index-Fi0gk37Z.js?q=private#secret"),{fault:"runtime",bundle:"index-Fi0gk37Z.js",line:2,column:8});
  for(const source of ["https://third-party.test/app/assets/index-Fi0gk37Z.js","http://localhost/src/a.js","http://localhost/app/assets/sub/index-Fi0gk37Z.js"])
    assert.deepEqual(fire(source),{fault:"runtime"});
  assert.deepEqual(fire("http://localhost/app/assets/index-Fi0gk37Z.js",0),{fault:"runtime"});
});
