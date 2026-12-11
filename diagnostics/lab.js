import {mkdir, readFile, readdir, rename, writeFile} from "node:fs/promises";
import path from "node:path";
import {databasePath} from "./storage.js";

export const labDirectory = () => path.join(path.dirname(databasePath()), "lab", "lighthouse");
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
