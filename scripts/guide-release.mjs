import {execFileSync} from "node:child_process";

export function guideRelease() {
  if (process.env.GITHUB_SHA) return process.env.GITHUB_SHA;
  try { return execFileSync("git",["rev-parse","--short=12","HEAD"],{encoding:"utf8"}).trim(); }
  catch { return "local"; }
}
