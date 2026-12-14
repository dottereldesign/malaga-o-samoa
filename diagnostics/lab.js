import {mkdir, readFile, readdir, rename, writeFile, unlink} from "node:fs/promises";
import path from "node:path";
import {databasePath} from "./storage.js";

export const labDirectory = () => path.join(path.dirname(databasePath()), "lab", "lighthouse");
export const rendererDirectory = () => path.join(path.dirname(databasePath()), "lab", "renderer");

async function rendererFiles(directory) {
  try {
    return (await readdir(directory)).filter(name=>/^\d{4}-\d\d-\d\dT\d\d-\d\d-\d\d\.\d{3}Z\.json$/.test(name)).sort().reverse();
  } catch (error) {
    if (error.code==="ENOENT") return [];
    throw error;
  }
}

export async function rendererReport(directory=rendererDirectory()) {
  const [latest] = await rendererFiles(directory);
  if (!latest) return null;
  const report=JSON.parse(await readFile(path.join(directory,latest),"utf8"));
  if (report.schema!==1 || report.scenario!=="renderer-compare" || !Array.isArray(report.summary)) return null;
  return report;
}

export async function saveRendererReport(directory,report) {
  const file=await persistReport(directory,report);
  const expired=(await rendererFiles(directory)).slice(10);
  for(const name of expired) {
    // Only remove this harness's own timestamped captures. Never read file paths from reports.
    for(const image of await readdir(directory)) {
      if(image.startsWith(name.slice(0,-5)+"-") && /-(classic|gpu)-(overview|island|saved)\.png$/.test(image))
        await unlink(path.join(directory,image));
    }
    await unlink(path.join(directory,name));
  }
  return file;
}
export async function persistReport(directory, report) {
  await mkdir(directory, {recursive:true});
  const file = path.join(directory, report.at.replaceAll(":", "-") + ".json");
  await writeFile(file + ".tmp", JSON.stringify(report, null, 2));
  await rename(file + ".tmp", file);
  return file;
}
export async function labReports(directory = labDirectory()) {
  let names;
  try { names = await readdir(directory); }
  catch (error) { if (error.code === "ENOENT") return []; throw error; }
  const reports = [];
  for (const name of names.filter(name => name.endsWith(".json")).sort().reverse()) {
    const report = JSON.parse(await readFile(path.join(directory, name), "utf8"));
    if (report.schema !== 1 || !report.rows?.length) continue;
    if (!reports.length) reports.push(report);
    else if (report.release !== reports[0].release && report.profile === reports[0].profile) {
      reports.push(report);
      break;
    }
  }
  return reports;
}
