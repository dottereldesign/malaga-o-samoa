import { islandAtLongitude } from "./guide-rules.js";

// Merge nearest neighbours in projected pixels so panning never reshuffles the groups.
export function groupPins(map, pins, capacity = Infinity) {
  const radius = map.getZoom() < 10 ? 66 : 44;
  const groups = pins.map((pin, order) => ({
    order,
    pins: [pin],
    center: map.project(pin.location),
    island: islandAtLongitude(pin.location.lng),
  }));
  // Each row owns its nearest later neighbour. Merging two groups only
  // invalidates rows that pointed at them, plus distances to the new centre.
  // Original pin order breaks exact-distance ties, including coincident pins.
  function consider(group, other) {
    if (group.island !== other.island || group.pins.length + other.pins.length > capacity) return;
    const distance = group.center.distanceTo(other.center);
    if (distance < group.distance ||
        (distance === group.distance && group.neighbour && other.order < group.neighbour.order)) {
      group.distance = distance;
      group.neighbour = other;
    }
  }
  function scanRow(group, index) {
    group.distance = radius;
    group.neighbour = undefined;
    for (let j = index + 1; j < groups.length; j++) consider(group, groups[j]);
  }
  groups.forEach(scanRow);
  while (groups.length > 1) {
    let nearest = radius, target;
    for (const group of groups) {
      if (group.distance < nearest) { nearest = group.distance; target = group; }
    }
    if (!target) break;
    const merged = target.neighbour;
    groups.splice(groups.indexOf(merged), 1);
    target.center = target.center.multiplyBy(target.pins.length).add(merged.center.multiplyBy(merged.pins.length))
      .divideBy(target.pins.length + merged.pins.length);
    target.pins.push(...merged.pins);
    groups.forEach((group, index) => {
      if (group === target || group.neighbour === target || group.neighbour === merged) scanRow(group, index);
      else if (group.order < target.order) consider(group, target);
    });
  }
  return groups;
}
