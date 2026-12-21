// Time is advanced from a snapshot. No timers run outside the game page.
export const targets = [0, 12, 60, 180];
export const shells = ["bloom", "sun", "moon"];
export const needs = ["food", "joy", "shell", "energy"];
const hour = 3600000;
export const napLength = hour;
export const rewardDelay = 4 * hour;
export const rewards = {feed:1, clean:1, play:2};
export const timeUntilStar = (pet, key) => Math.max(0, (pet.nextStar?.[key] || 0) - pet.at);
const cap = value => Math.min(100, Math.max(0, value));

export function egg(at) {
  return {version:1, at, stage:0, stars:0, rounds:0, form:"", rest:0, nextStar:{},
    food:57, joy:64, shell:63, energy:72};
}
export function validPet(pet) {
  return pet?.version === 1 && Number.isSafeInteger(pet.at) && pet.at >= 0 &&
    Number.isInteger(pet.stage) && pet.stage >= 0 && pet.stage <= 4 &&
    // Earlier hatchlings keep any evolution they earned before rebalancing.
    Number.isSafeInteger(pet.stars) && pet.stars >= [0,0,4,12,26][pet.stage] &&
    (pet.nextStar===undefined || (pet.nextStar && typeof pet.nextStar==="object" &&
      !Array.isArray(pet.nextStar) && Object.entries(pet.nextStar).every(([key,at]) =>
        Object.hasOwn(rewards,key) && Number.isSafeInteger(at) && at>=0 && at<=pet.at+rewardDelay))) &&
    Number.isSafeInteger(pet.rounds) && pet.rounds >= 0 &&
    (pet.stage < 3 ? pet.form === "" : shells.includes(pet.form)) &&
    Number.isInteger(pet.rest) && pet.rest >= 0 && pet.rest <= napLength &&
    needs.every(name => Number.isFinite(pet[name]) && pet[name] === cap(pet[name]));
}

export function atTime(saved, at) {
  // Travelling or correcting a clock backwards cannot credit time twice.
  at = Math.max(at, saved.at);
  if (!saved.stage) return {...saved,at};
  const elapsed = at - saved.at;
  const hours = elapsed / hour;
  const asleep = Math.min(elapsed, saved.rest);
  // Long absences are recoverable. A turtle keeps its stars and its form.
  return {...saved, at,
    rest:saved.rest - asleep,
    food:cap(saved.food - hours * 4),
    joy:cap(saved.joy - hours * 3),
    shell:cap(saved.shell - hours * 2.5),
    energy:cap(saved.rest ? saved.energy + (100-saved.energy) * asleep / saved.rest : saved.energy + hours),
  };
}
export const canGrow = pet => pet.stage > 0 && pet.stars >= targets[pet.stage];
export function playBlock(pet) {
  if (pet.food < 14) return "Feed me first.";
  if (pet.energy < 30) return "I need a nap.";
  return "";
}

export function care(saved, action, at, choice) {
  const pet = atTime(saved, at);
  function result(message, key) {
    // A practice game still makes the turtle happy. It cannot move the
    // reward deadline forward or award another set of stars in two tabs.
    const stars = key && !timeUntilStar(pet,key) ? rewards[key] : 0;
    if (stars) {
      pet.nextStar = {...pet.nextStar, [key]:pet.at + rewardDelay};
      pet.stars += stars;
    }
    return {pet, message, stars};
  }
  if (!pet.stage) {
    if (action !== "hatch") return null;
    pet.stage = 1;
    return result("Talofa!");
  }
  if (pet.rest) {
    if (action !== "wake") return null;
    pet.rest = 0;
    return result("Good morning!");
  }
  switch (action) {
    case "feed":
      if (pet.food >= 85) return result("I’m full!");
      pet.food = cap(pet.food + 64);
      pet.shell = cap(pet.shell - 6);
      return result("Yum!", "feed");
    case "clean":
      if (pet.shell >= 90) return result("Already clean!");
      pet.shell = 100;
      pet.joy = cap(pet.joy + 5);
      return result("Squeaky clean!", "clean");
    case "nap":
      if (pet.energy >= 99.5) return result("I’m wide awake!");
      // Recover one point every 36 seconds. Waking early keeps exactly
      // the energy earned so far, including time the guide was closed.
      pet.rest = Math.ceil((100 - pet.energy) * napLength / 100);
      return result("Sweet dreams");
    case "win": {
      // Two tabs can finish the same round. Reward it only once.
      if (choice !== pet.rounds || playBlock(pet)) return null;
      pet.rounds++;
      pet.food = cap(pet.food - 14);
      pet.energy = cap(pet.energy - 30);
      pet.shell = cap(pet.shell - 20);
      pet.joy = cap(pet.joy + 36);
      return result("All pairs found!", "play");
    }
    case "grow":
      if (!canGrow(pet)) return null;
      if (pet.stage === 2) {
        if (!shells.includes(choice)) return null;
        pet.form = choice;
      }
      pet.stage++;
      return result("I evolved!");
    case "wear":
      if (pet.stage !== 4 || !shells.includes(choice)) return null;
      pet.form = choice;
      return result("New shell!");
    default:
      return null;
  }
}

export function shufflePairs(stage=1, random = Math.random) {
  const faces = ["fish","star","shell","flower","heart","energy"].slice(0,stage>=3 ? 6 : stage===2 ? 4 : 3);
  const deck = [...faces,...faces];
  for (let i=deck.length-1; i>0; i--) {
    const other = Math.floor(random() * (i+1));
    [deck[i],deck[other]] = [deck[other],deck[i]];
  }
  return deck;
}
