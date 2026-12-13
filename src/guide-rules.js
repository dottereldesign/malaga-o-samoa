export const demoPoint = [-13.829, -171.752];

export function directionsUrl(destination, origin=demoPoint) {
  const params = new URLSearchParams({
    api:"1", origin:origin.join(","), destination:destination.join(","), travelmode:"driving",
  });
  return "https://www.google.com/maps/dir/?"+params;
}

export function normalizeSearch(text) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").replace(/[ʻʼ’‘']/g, "").toLowerCase().trim();
}

export function islandAtLongitude(longitude) {
  return longitude < -172.14 ? "Savaiʻi" : "Upolu";
}

export const membershipFeatures = [
  { name: "Flight Status", benefit: "Flight status", icon: "plane" },
  { name: "Ferry Times", benefit: "Ferry schedules", icon: "ship" },
  { name: "Island Weather", benefit: "Island weather forecasts", icon: "weather" },
  { name: "Tide Times", benefit: "Local tide times", icon: "waves" },
  { name: "Events Calendar", benefit: "Events calendar", icon: "tickets" },
  { name: "Travel Journal", benefit: "Travel journal", icon: "journal" },
];
