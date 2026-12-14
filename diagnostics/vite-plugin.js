import {readFile} from "node:fs/promises";
import {query,queryArgs} from "./storage.js";
import {validEvent,uuid} from "./schema.js";
import {labReports,rendererReport} from "./lab.js";
import {guideRelease} from "../scripts/guide-release.mjs";
import path from "node:path";

const loopback = address => address==="::1" || address==="127.0.0.1" || address==="::ffff:127.0.0.1";
const staticFiles = new Map([
  ["command",["dashboard.html","text/html"]],
  ["command.js",["dashboard.js","text/javascript"]],
  ["command.css",["dashboard.css","text/css"]],
]);
export function localDiagnostics() {
  let pending=0, started=0, used=0;
  function install(server) {
    const checkout = guideRelease();
    const timer=setInterval(()=>query("purge").catch(()=>{}),3600000);
    timer.unref();
    server.httpServer?.once("close",()=>clearInterval(timer));
    const prefix=server.config.base+"__diagnostics/";
    server.middlewares.use(async(req,res,next)=>{
      if (!req.url?.startsWith(prefix)) return next();
      res.setHeader("cache-control","no-store");
      res.setHeader("x-content-type-options","nosniff");
      res.setHeader("referrer-policy","no-referrer");
      res.setHeader("cross-origin-resource-policy","same-origin");
      res.setHeader("content-security-policy","default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'");
      res.setHeader("content-type","application/json; charset=utf-8");
      const reply=(status,body)=>{res.statusCode=status;res.end(JSON.stringify(body));};
      let url;
      try {url=new URL(req.url,(req.socket.encrypted?"https://":"http://")+req.headers.host);} catch {return reply(400,{error:"invalid_host"});}
      if (!loopback(req.socket.remoteAddress) || !["localhost","127.0.0.1","[::1]"].includes(url.hostname) ||
          (req.headers.origin && req.headers.origin!==url.origin) || req.headers["sec-fetch-site"]==="cross-site")
        return reply(403,{error:"loopback_only"});
      const route=url.pathname.slice(prefix.length);
      if (staticFiles.has(route) && req.method==="GET") {
        const [file,type]=staticFiles.get(route);
        try {const data=await readFile(new URL(file,import.meta.url));res.setHeader("content-type",type+"; charset=utf-8");res.end(data);}
        catch {reply(503,{error:"dashboard_unavailable"});}
        return;
      }
      if (pending>=4) {res.setHeader("retry-after","5");return reply(429,{error:"busy"});}
      pending++;
      try {
        if (route==="v1/events" && req.method==="POST") {
          if (!req.headers["content-type"]?.startsWith("application/json")) return reply(415,{error:"expected_json"});
          if (Number(req.headers["content-length"])>24576) return reply(413,{error:"batch_too_large"});
          if (Date.now()-started>=60000) {started=Date.now();used=0;}
          if (++used>60) {res.setHeader("retry-after","60");return reply(429,{error:"rate_limited"});}
          const chunks=[];let size=0;
          for await (const part of req){size+=part.length;if(size>24576)return reply(413,{error:"batch_too_large"});chunks.push(part);}
          let batch;try {batch=JSON.parse(Buffer.concat(chunks).toString("utf8"));}catch{return reply(400,{error:"invalid_json"});}
          if (!batch || Object.keys(batch).length!==1 || !Array.isArray(batch.events) || !batch.events.length || batch.events.length>25 || !batch.events.every(e=>validEvent(e))) return reply(400,{error:"invalid_batch"});
          return reply(200,await query("ingest",{},batch.events));
        }
        if (req.method!=="GET") return reply(405,{error:"method_not_allowed"});
        if (route==="v1/lab") {
          const current = server.config.isProduction
            ? JSON.parse(await readFile(path.resolve(server.config.root, server.config.build.outDir, "guide-release.json"), "utf8")).commit
            : checkout;
          const renderer=await rendererReport().catch(()=>null);
          return reply(200,{current,reports:await labReports(),renderer:renderer && {
            at:renderer.at,build:renderer.build,profile:renderer.profile,status:renderer.status,
            summary:renderer.summary,quick:renderer.quick,dirty:renderer.dirty,failures:renderer.failures,
          }});
        }
        const id=route.startsWith("v1/incidents/")?route.slice(13):null;
        const op=id!==null?"incident":({"v1/summary":"summary","v1/health":"health","v1/errors":"errors","v1/slow-interactions":"slow"})[route];
        if (!op || (id!==null && !uuid.test(id))) return reply(404,{error:"not_found"});
        let args;try {args=queryArgs(url.searchParams);}catch{return reply(400,{error:"invalid_filter"});}
        if(id) args.id=id;
        const report=await query(op,args);
        reply(report.status==="unknown_incident"?404:200,report);
      }catch{if(!res.writableEnded)reply(503,{error:"local_collector_unavailable"});}
      finally{pending--;}
    });
  }
  return {name:"malaga-local-diagnostics",configureServer:install,configurePreviewServer:install};
}
