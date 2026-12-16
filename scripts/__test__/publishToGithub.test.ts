import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { execFileSync } from "node:child_process";
import * as path from "node:path";
import * as fs from "node:fs";
import { tmpdir } from 'node:os';
import { pathToFileURL } from "node:url";

const SCRIPT_PATH = path.join(process.cwd(), "scripts", "publishToGithub.mjs");
const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "package.json"), "utf-8"));
const VERSION = pkg.version;
let fixtureRoot = '';
let DIST_DIR = '';
let runSequence = 0;

const execCalls: { cmd: string }[] = [];

vi.mock("node:child_process", () => {
  return {
    execFileSync: (cmd: string, args: string[]) => {
      const fullCmd = `${cmd} ${args.join(" ")}`;
      execCalls.push({ cmd: fullCmd });

      if (fullCmd.includes("release view")) {
        throw new Error("release not found");
      }
      if (fullCmd.includes("release create") || fullCmd.includes("release upload")) {
        return "";
      }
      return "";
    },
  };
});

function setupDistFixture() {
  fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.writeFileSync(path.join(DIST_DIR, `ai-interviewer-v${VERSION}-mac.dmg`), "fake-dmg");
  fs.writeFileSync(path.join(DIST_DIR, `ai-interviewer-v${VERSION}-mac.zip`), "fake-zip");
  fs.writeFileSync(path.join(DIST_DIR, `ai-interviewer-v${VERSION}-mac.zip.blockmap`), "fake-blockmap");
}

function cleanupDistFixture() {
  if (fixtureRoot) fs.rmSync(fixtureRoot, { recursive: true, force: true });
}

async function runPublish() {
  const url = pathToFileURL(SCRIPT_PATH);
  url.searchParams.set("t", String(++runSequence));
  const mod = await import(url.href);
  return mod;
}

describe("publishToGithub", () => {
  let stdoutSpy: ReturnType<typeof vi.spyOn>;
  let stderrSpy: ReturnType<typeof vi.spyOn>;
  let cwdSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    execCalls.length = 0;
    fixtureRoot = fs.mkdtempSync(path.join(tmpdir(), 'interviewer-publish-test-'));
    DIST_DIR = path.join(fixtureRoot, 'dist', `v${VERSION}`);
    fs.writeFileSync(path.join(fixtureRoot, 'package.json'), JSON.stringify({ version: VERSION }));
    cwdSpy = vi.spyOn(process, 'cwd').mockReturnValue(fixtureRoot);
    setupDistFixture();
    stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    stderrSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  });

  afterEach(() => {
    stdoutSpy.mockRestore();
    stderrSpy.mockRestore();
    cwdSpy.mockRestore();
    cleanupDistFixture();
    fixtureRoot = '';
  });

  it("fails when dist directory does not exist", async () => {
    // 只移除临时产物，保留进程启动所需的工作目录与版本元数据。
    fs.rmSync(DIST_DIR, { recursive: true });
    // Use vi.importActual to get the real child_process module
    const cp = await vi.importActual<typeof import("node:child_process")>("node:child_process");
    const result = cp.spawnSync(process.execPath, [SCRIPT_PATH], {
      cwd: process.cwd(),
      encoding: "utf8",
      stdio: "pipe",
    });
    expect(result.status).toBe(1);
    expect(result.stderr).toContain(`dist/v${VERSION}`);
  });

  it("creates release then uploads files separately", async () => {
    expect(DIST_DIR.startsWith(fixtureRoot)).toBe(true);
    await runPublish();

    const createCall = execCalls.find((c) => c.cmd.includes("release create"));
    expect(createCall).toBeDefined();
    expect(createCall!.cmd).toContain(`v${VERSION}`);
    expect(createCall!.cmd).not.toContain(".dmg");
    expect(createCall!.cmd).not.toContain(".zip");

    const uploadCalls = execCalls.filter((c) => c.cmd.includes("release upload"));
    expect(uploadCalls).toHaveLength(2);
    expect(uploadCalls[0].cmd).toContain(`ai-interviewer-v${VERSION}-mac.dmg`);
    expect(uploadCalls[1].cmd).toContain(`ai-interviewer-v${VERSION}-mac.zip`);
  });

  it("skips blockmap files in release upload", async () => {
    await runPublish();

    const uploadCalls = execCalls.filter((c) => c.cmd.includes("release upload"));
    for (const call of uploadCalls) {
      expect(call.cmd).not.toContain("blockmap");
    }
  });

  it("checks if release exists before creating", async () => {
    await runPublish();

    const viewCall = execCalls.find((c) => c.cmd.includes("release view"));
    expect(viewCall).toBeDefined();
    expect(viewCall!.cmd).toContain(`v${VERSION}`);
  });
});
