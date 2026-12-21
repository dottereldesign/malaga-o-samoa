import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

const git = (...args) => execFileSync("git", args, {encoding:"utf8"}).trim();
if (git("branch", "--show-current") !== "main" || git("status", "--porcelain")) {
  throw new Error("Commit your changes on main before publishing.");
}
const source = git("rev-parse", "HEAD");
const dist = resolve("dist");
execFileSync(process.execPath, [process.env.npm_execpath, "run", "build"], {
  stdio: "inherit",
  env: {...process.env, MALAGA_BUILD_DIR: dist, GITHUB_SHA: source, CI: "true"},
});
writeFileSync(join(dist, ".nojekyll"), "");

// Build a commit from dist alone. Keep the source checkout and its index intact.
const temp = mkdtempSync(join(tmpdir(), "malaga-pages-"));
try {
  const gitDir = git("rev-parse", "--absolute-git-dir");
  const site = (...args) => execFileSync("git", [
    "--git-dir", gitDir, "--work-tree", dist, "-c", "core.autocrlf=false", ...args,
  ], {cwd:dist, env:{...process.env, GIT_INDEX_FILE:join(temp,"index")}, encoding:"utf8"}).trim();
  site("add", "--force", "--all", ".");
  const tree = site("write-tree");
  const branch = "refs/heads/gh-pages";
  const parents = [];
  if (git("ls-remote", "--heads", "origin", branch)) {
    git("fetch", "--no-tags", "origin", branch);
    parents.push("-p", git("rev-parse", "FETCH_HEAD"));
  }
  const pages = git("commit-tree", tree, ...parents, "-m", "Publish " + source);
  execFileSync("git", ["push", "--atomic", "origin", source + ":refs/heads/main", pages + ":" + branch], {stdio:"inherit"});
} finally {
  rmSync(temp, {recursive:true, force:true});
}
