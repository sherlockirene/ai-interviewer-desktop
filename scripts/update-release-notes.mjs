import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const root = process.cwd();
const packagePath = resolve(root, "package.json");
const notesPath = resolve(root, "release-notes.json");

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJson(path, value) {
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

function git(args) {
  return execFileSync("git", args, {
    cwd: root,
    encoding: "utf8",
    stdio: ["ignore", "pipe", "ignore"],
  }).trim();
}

function parseReleaseNotes(value) {
  return value
    .split(/\r?\n|[;；]/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function deriveGitReleaseNotes() {
  try {
    const latestTag = git(["describe", "--tags", "--abbrev=0", "--match", "v*"]);
    const lines = git(["log", "--format=%s", `${latestTag}..HEAD`]);
    const changes = parseReleaseNotes(lines)
      .filter((line) => !/^v?\d+\.\d+\.\d+$/.test(line))
      .slice(0, 8);
    if (changes.length > 0) return changes;
  } catch {
    // Git history is unavailable in some release environments.
  }
  return ["版本号更新与发布准备。"];
}

const pkg = readJson(packagePath);
const changes = parseReleaseNotes(process.env.RELEASE_NOTES ?? "").length > 0
  ? parseReleaseNotes(process.env.RELEASE_NOTES ?? "")
  : deriveGitReleaseNotes();
const entry = {
  version: pkg.version,
  date: new Date().toISOString().slice(0, 10),
  changes,
};
const entries = readJson(notesPath).filter((item) => item.version !== entry.version);
writeJson(notesPath, [entry, ...entries]);

try {
  execFileSync("git", ["add", notesPath], { cwd: root });
} catch {
  // Non-git release dry runs can still inspect the generated file.
}
