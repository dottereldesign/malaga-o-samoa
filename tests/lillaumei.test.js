import {test} from "node:test";
import assert from "node:assert/strict";
import {atTime, egg, validPet, targets, shells, canGrow, care, napLength, shufflePairs, needs, timeUntilStar, rewardDelay} from "../src/lillaumei/pet.js";
import {day, night, icons} from "../src/lillaumei/pixels.js";

const now = 1800000000000;
function act(pet, name, choice) {
  const next=care(pet,name,pet.at,choice);
  assert.ok(next, name);
  assert.ok(validPet(next.pet),name);
  return next.pet;
}
const baby = () => act(egg(now),"hatch");

test("each shell can evolve through feeding, play, washing and a nap", () => {
  for(const form of shells) {
    let pet=baby();
    for (let count=0;count<46 && pet.stage<4;count++) {
      if (count) pet=atTime(pet,pet.at+rewardDelay);
      pet=act(pet,"feed");
      pet=act(pet,"clean");
      if(pet.energy<30) pet=atTime(act(pet,"nap"),pet.at+napLength);
      pet=act(pet,"win",pet.rounds);
      if (canGrow(pet)) {
        const stage=pet.stage;
        assert.ok(pet.stars>=targets[stage]);
        if(stage===2) assert.equal(care(pet,"grow",now,"other"),null);
        pet=act(pet,"grow",form);
        assert.equal(pet.stage,stage+1);
      }
    }
    assert.equal(pet.stage,4);
    assert.equal(pet.form,form);
    assert.equal(pet.at>=now+44*rewardDelay,true);
    assert.equal(canGrow(pet),false);
    assert.equal(act(pet,"wear","sun").form,"sun");
  }
});

test("hatching, advancing and awarding a pair game are guarded against duplicate taps", () => {
  const pet=baby();
  assert.equal(care(egg(now),"feed",now),null);
  for (const action of ["hatch","grow","wear","wake","unknown"]) assert.equal(care(pet,action,now,"moon"),null);
  const fed=act(pet,"feed");
  assert.equal(act(fed,"feed").stars,1);
  const washed=act(fed,"clean");
  assert.equal(act(washed,"clean").stars,2);
  const won=act(washed,"win",0);
  assert.equal(care(won,"win",now,0),null);
  assert.equal(won.stars,4);
  assert.equal(pet.stars,0);
  for(const [stage, count] of [[1,3],[2,4],[3,6],[4,6]]) {
    for(let i=0;i<50;i++) {
      const deck=shufflePairs(stage);
      assert.equal(deck.length,2*count);
      assert.equal(new Set(deck).size,count);
      for(const card of deck) assert.equal(deck.filter(x=>x===card).length,2);
    }
  }
});

test("sleep resumes from a snapshot, a backwards clock is harmless and long absences are recoverable",()=>{
  const pet=act(baby(),"win",0);
  const asleep=act(pet,"nap");
  assert.equal(care(asleep,"win",now,pet.rounds),null);
  assert.equal(atTime(asleep,0).rest,asleep.rest);
  const halfway=atTime(asleep,now+asleep.rest/2);
  assert.equal(halfway.energy,(100+pet.energy)/2);
  assert.equal(halfway.rest,asleep.rest/2);
  const awake=care(halfway,"wake",halfway.at).pet;
  assert.equal(atTime(asleep,0).at,asleep.at);
  const empty=act({...baby(),energy:0},"nap");
  assert.equal(empty.rest,3600000);
  assert.equal(atTime(empty,now+60000).rest,3540000);
  assert.equal(atTime(empty,now+1800000).energy,50);
  const resume=act(act(atTime(empty,now+1800000),"wake"),"nap");
  assert.equal(resume.rest,1800000);
  assert.equal(atTime(resume,now+3600000).energy,100);
  assert.equal(awake.rest,0);
  assert.equal(awake.energy,halfway.energy);
  assert.equal(atTime(asleep,now+napLength).energy,100);
  const later=atTime(asleep,now+365*24*3600000);
  assert.equal(later.rest,0);
  assert.equal(later.food,0);
  assert.equal(later.stars,2);
  assert.ok(validPet(later));
  assert.equal(care(later,"win",later.at,pet.rounds),null);
  assert.ok(care(later,"feed",later.at).pet.food>0);
});

test("rapid play, naps, clock changes and idle time cannot farm stars",()=>{
  let pet=baby();
  const cycle = () => {
    pet=act(act(pet,"feed"),"clean");
    if(pet.energy<30) pet=atTime(act(pet,"nap"),pet.at+napLength);
    pet=act(pet,"win",pet.rounds);
  };
  cycle();
  assert.equal(pet.stars,4);
  cycle();
  assert.equal(pet.stars,4);
  assert.equal(pet.energy,12);
  assert.equal(care(pet,"win",pet.at,pet.rounds),null);
  assert.equal(timeUntilStar(pet,"play"),4*3600000);
  const back=atTime(pet,now-86400000);
  assert.equal(atTime(back,now).energy,pet.energy);
  pet=atTime(act(pet,"nap"),now+rewardDelay-1);
  cycle();
  assert.equal(pet.stars,4);
  assert.equal(timeUntilStar(pet,"play"),1);
  pet=atTime(pet,now+rewardDelay);
  assert.equal(timeUntilStar(pet,"play"),0);
  pet=act(pet,"win",pet.rounds);
  pet=act(act(pet,"feed"),"clean");
  assert.equal(pet.stars,8);
  pet=atTime(pet,pet.at+180*86400000);
  assert.equal(pet.stars,8);
  cycle();
  assert.equal(pet.stars,12);
  assert.equal(canGrow(pet),true);
});

test("two complete visits per day reach each milestone at a return-friendly pace",()=>{
  const milestones=[];
  let pet=baby();
  for(let visit=0;visit<45;visit++) {
    pet=atTime(pet,now+visit*12*3600000);
    pet=act(act(pet,"feed"),"clean");
    if(pet.energy<30) pet=atTime(act(pet,"nap"),pet.at+napLength);
    pet=act(pet,"win",pet.rounds);
    if (canGrow(pet)) {
      milestones.push([pet.stars,Math.floor(visit/2)+1]);
      pet=act(pet,"grow","moon");
    }
    assert.ok(pet.food>=40,"a regular meal sustains a 12-hour care cycle");
    if(pet.energy<50) pet=act(pet,"nap");
  }
  assert.deepEqual(milestones,[[12,2],[60,8],[180,23]]);
  assert.equal(pet.stage,4);
});

test("unknown saves are left alone and the indexed artwork fits a 4-bit display",()=>{
  for(const patch of [{version:2},{stage:5},{stage:3,stars:1,form:"sun"},{at:-1},{rest:-1},{food:null},
    {energy:999},{nextStar:{feed:now+rewardDelay+1}},{nextStar:{play:-1}},{form:"moon"},{rounds:1.5},{stars:-1}]) assert.equal(validPet({...baby(),...patch}),false);
  assert.equal(needs.length,4);
  for(const palette of [day,night]) assert.equal(new Set(palette).size,16);
  for(const rows of Object.values(icons)) {
    assert.ok(rows.length<=16);
    for(const row of rows) assert.match(row,/^[.0-9a-f]{1,16}$/);
  }
});
