import {test} from "node:test";
import assert from "node:assert/strict";
import {checkBuild,labFailures,limits} from "../scripts/performance-budgets.mjs";

test("byte budgets catch optional growth, core growth and missing sizes",()=>{
  const manifest = {groups:{core:["app.js","land"],art:["image"]},sizes:{"app.js":100,land:200,image:300}};
  assert.deepEqual(checkBuild(manifest),{javascript:100,core:300,offline:600});
  for(const [file,limit] of [["image",limits.offline],["app.js",limits.javascript+1],["land",limits.core],["image",undefined]]) {
    assert.throws(()=>checkBuild({...manifest,sizes:{...manifest.sizes,[file]:limit}}));
  }
});

test("mobile budgets use median navigation timings and reject absent or regressed interactions",()=>{
  const rows = [
    ...["First visit","Returning visit"].flatMap(name=>[1000,8000,1200].map(lcp=>({name,lcp}))),
    {name:"Search accommodation",cls:.05,nextFrameMs:32},
    {name:"Island switch",frameP95Ms:100},{name:"Saved to map",frameP95Ms:67},
  ];
  assert.deepEqual(labFailures(rows),[]);
  rows[6].cls=.26;
  rows[7].frameP95Ms=300;
  rows.pop();
  assert.equal(labFailures(rows).length,3);
});
