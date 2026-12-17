import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { execFileSync } from "node:child_process";
import * as path from "node:path";
import * as fs from "node:fs";
import { tmpdir } from 'node:os';

const SCRIPT_PATH = path.join(process.cwd(), "scripts", "upload-to-oss.mjs");
const pkg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "package.json"), "utf-8"));
const VERSION = pkg.version;
let fixtureRoot: string;
let DIST_DIR: string;

const putCalls: { name: string; content: string }[] = [];
const deleteCalls: string[] = [];
let ossPrefixes: string[] = [];
let ossObjects: string[] = [];
const ossConstructorArgs: Record<string, unknown>[] = [];

vi.mock("ali-oss", () => {
  return {
    default: class MockOSS {
      constructor(opts: Record<string, unknown>) {
        ossConstructorArgs.push(opts);
      }
      async put(name: string, content: Buffer | string) {
        const resolved =
          typeof content === "string" && fs.existsSync(content)
            ? fs.readFileSync(content, "utf-8")
            : content.toString();
        putCalls.push({ name, content: resolved });
        return { name };
      }
      async list(opts: { prefix: string }) {
        // Simulate OSS listing: return prefixes matching the query
        const prefixes = ossPrefixes
          .filter((p) => p.startsWith(opts.prefix))
          .map((p) => ({ prefix: p, name: "" }));
        const objects = ossObjects
          .filter((name) => name.startsWith(opts.prefix))
          .map((name) => ({ name }));
        return { prefixes, objects };
      }
      async delete(name: string) {
        deleteCalls.push(name);
        return {};
      }
    },
  };
});

function setupDistFixture() {
  fs.mkdirSync(DIST_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(DIST_DIR, `ai-interviewer-v${VERSION}-mac.dmg`),
    "fake-dmg-content"
  );
  fs.writeFileSync(
    path.join(DIST_DIR, `ai-interviewer-v${VERSION}-mac.zip`),
    "fake-zip-content"
  );
  fs.writeFileSync(
    path.join(DIST_DIR, `ai-interviewer-v${VERSION}-mac.zip.blockmap`),
    "fake-blockmap"
  );
  fs.writeFileSync(
    path.join(DIST_DIR, `ai-interviewer-v${VERSION}-mac-x64.dmg`),
    "fake-x64-dmg-content"
  );
  fs.writeFileSync(
    path.join(DIST_DIR, `ai-interviewer-v${VERSION}-mac-x64.zip`),
    "fake-x64-zip-content"
  );
  fs.writeFileSync(
    path.join(DIST_DIR, `ai-interviewer-v${VERSION}-mac-x64.zip.blockmap`),
    "fake-x64-blockmap"
  );
}

function cleanupDistFixture() {
  fs.rmSync(fixtureRoot, { recursive: true, force: true });
}

const BASE_ENV = {
  OSS_ACCESS_KEY_ID: "test-key-id",
  OSS_ACCESS_KEY_SECRET: "test-key-secret",
  OSS_BUCKET: "test-bucket",
  OSS_REGION: "cn-hangzhou",
  RELEASE_ARCH: "x64",
  RELEASE_ARTIFACTS_UPLOADED: "1",
  GITHUB_ACTIONS: "true",
  GITHUB_EVENT_NAME: "push",
  GITHUB_REF: `refs/tags/v${VERSION}`,
  GITHUB_REPOSITORY: "sherlockirene/ai-interviewer-desktop",
  GITHUB_WORKFLOW_REF: "",
  RELEASE_RECOVERY_TAG: "",
  RELEASE_RECOVERY_SOURCE_RUN_ID: "",
};

function setEnv(overrides: Record<string, string> = {}) {
  for (const key of Object.keys({ ...BASE_ENV, ...overrides })) {
    delete process.env[key];
  }
  Object.assign(process.env, BASE_ENV, { RELEASE_DIST_DIR: DIST_DIR }, overrides);
}

let importCounter = 0;
async function runUpload() {
  const scriptPath = path.join(process.cwd(), "scripts", "upload-to-oss.mjs");
  const scriptUrl = `file://${scriptPath}?t=${++importCounter}`;
  const mod = await import(scriptUrl);
  return mod;
}

describe("upload-to-oss", () => {
  let stdoutSpy: ReturnType<typeof vi.spyOn>;
  let stderrSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    putCalls.length = 0;
    deleteCalls.length = 0;
    ossPrefixes = [];
    ossObjects = [];
    ossConstructorArgs.length = 0;
    fixtureRoot = fs.mkdtempSync(path.join(tmpdir(), 'oss-release-test-'));
    DIST_DIR = path.join(fixtureRoot, 'dist', `v${VERSION}`);
    setupDistFixture();
    setEnv();
    stdoutSpy = vi.spyOn(process.stdout, "write").mockImplementation(() => true);
    stderrSpy = vi.spyOn(process.stderr, "write").mockImplementation(() => true);
  });

  afterEach(() => {
    stdoutSpy.mockRestore();
    stderrSpy.mockRestore();
    cleanupDistFixture();
    for (const key of Object.keys(BASE_ENV)) {
      delete process.env[key];
    }
    delete process.env.RELEASE_DIST_DIR;
    delete process.env.RELEASE_ARTIFACTS_UPLOADED;
  });

  // ── 校验（execFileSync 独立进程，不受 ESM 缓存影响）──

  it("fails when OSS_ACCESS_KEY_ID is missing", () => {
    try {
      execFileSync("node", [SCRIPT_PATH], {
        cwd: process.cwd(),
        env: { ...process.env, ...BASE_ENV, OSS_ACCESS_KEY_ID: "" },
        encoding: "utf8",
        stdio: "pipe",
      });
      throw new Error("expected script to fail");
    } catch (error: unknown) {
      expect((error as { stderr?: string }).stderr ?? "").toContain(
        "OSS_ACCESS_KEY_ID"
      );
    }
  });

  it("fails when OSS_ACCESS_KEY_SECRET is missing", () => {
    try {
      execFileSync("node", [SCRIPT_PATH], {
        cwd: process.cwd(),
        env: { ...process.env, ...BASE_ENV, OSS_ACCESS_KEY_SECRET: "" },
        encoding: "utf8",
        stdio: "pipe",
      });
      throw new Error("expected script to fail");
    } catch (error: unknown) {
      expect((error as { stderr?: string }).stderr ?? "").toContain(
        "OSS_ACCESS_KEY_SECRET"
      );
    }
  });

  it("refuses OSS publication outside the pushed tag workflow", () => {
    try {
      execFileSync("node", [SCRIPT_PATH], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          ...BASE_ENV,
          OSS_ACCESS_KEY_ID: "",
          OSS_ACCESS_KEY_SECRET: "",
          GITHUB_ACTIONS: "",
        },
        encoding: "utf8",
        stdio: "pipe",
      });
      throw new Error("expected script to fail");
    } catch (error: unknown) {
      expect((error as { stderr?: string }).stderr ?? "").toContain(
        "oss_upload_tag_ci_required"
      );
    }
  });

  it("fails when dist directory does not exist", async () => {
    cleanupDistFixture();
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit called");
    });
    const stderrSpy = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);

    await expect(runUpload()).rejects.toThrow("process.exit called");
    expect(stderrSpy).toHaveBeenCalledWith(
      expect.stringContaining(`dist/v${VERSION}`)
    );

    exitSpy.mockRestore();
    stderrSpy.mockRestore();
  });

  it("fails when dmg or zip is missing", async () => {
    cleanupDistFixture();
    fs.mkdirSync(DIST_DIR, { recursive: true });
    fs.writeFileSync(
      path.join(DIST_DIR, `ai-interviewer-v${VERSION}-mac.dmg`),
      "fake-dmg"
    );
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit called");
    });
    const stderrSpy = vi
      .spyOn(process.stderr, "write")
      .mockImplementation(() => true);

    await expect(runUpload()).rejects.toThrow("process.exit called");
    expect(stderrSpy).toHaveBeenCalledWith(expect.stringContaining("dmg"));

    exitSpy.mockRestore();
    stderrSpy.mockRestore();
  });

  // ── OSS 客户端配置 ──

  it("initializes OSS client with 300s timeout for large file uploads", async () => {
    await runUpload();
    expect(ossConstructorArgs.length).toBeGreaterThanOrEqual(1);
    const opts = ossConstructorArgs[0];
    expect(opts).toHaveProperty("timeout", 300_000);
    expect(opts).toHaveProperty("secure", true);
  });

  it("allows OSS pointer publication from the explicit recovery workflow", async () => {
    setEnv({
      GITHUB_EVENT_NAME: 'workflow_dispatch',
      GITHUB_REF: 'refs/heads/main',
      GITHUB_WORKFLOW_REF:
        'sherlockirene/ai-interviewer-desktop/.github/workflows/retry-oss-release.yml@refs/heads/main',
      RELEASE_RECOVERY_TAG: `v${VERSION}`,
      RELEASE_RECOVERY_SOURCE_RUN_ID: '49973244372',
    });

    await runUpload();

    expect(putCalls.map(call => call.name)).toContain(
      'releases/latest/x64/latest-mac.yml'
    );
  });

  it("rejects workflow dispatch from any other workflow", () => {
    try {
      execFileSync("node", [SCRIPT_PATH], {
        cwd: process.cwd(),
        env: {
          ...process.env,
          ...BASE_ENV,
          OSS_ACCESS_KEY_ID: "",
          OSS_ACCESS_KEY_SECRET: "",
          GITHUB_EVENT_NAME: 'workflow_dispatch',
          GITHUB_REF: 'refs/heads/main',
          GITHUB_WORKFLOW_REF:
            'sherlockirene/ai-interviewer-desktop/.github/workflows/release.yml@refs/heads/main',
          RELEASE_RECOVERY_TAG: `v${VERSION}`,
          RELEASE_RECOVERY_SOURCE_RUN_ID: '49973244372',
        },
        encoding: "utf8",
        stdio: "pipe",
      });
      throw new Error("expected script to fail");
    } catch (error: unknown) {
      expect((error as { stderr?: string }).stderr ?? "").toContain(
        "oss_upload_tag_ci_required"
      );
    }
  });

  // ── 上传逻辑 ──

  it("publishes only pointers when the unified uploader already uploaded artifacts", async () => {
    process.env.RELEASE_ARTIFACTS_UPLOADED = '1';
    await runUpload();
    expect(putCalls.some(call => call.name.endsWith('.zip'))).toBe(false);
    expect(putCalls.some(call => call.name.endsWith('.dmg'))).toBe(false);
    expect(putCalls.map(call => call.name)).toContain('releases/latest/x64/latest-mac.yml');
  });

  it("rejects direct invocation without the unified uploader marker", async () => {
    delete process.env.RELEASE_ARTIFACTS_UPLOADED;
    const exitSpy = vi.spyOn(process, "exit").mockImplementation(() => {
      throw new Error("process.exit called");
    });

    await expect(runUpload()).rejects.toThrow("process.exit called");
    expect(stderrSpy).toHaveBeenCalledWith(
      expect.stringContaining("oss_upload_pipeline_required")
    );
    expect(ossConstructorArgs).toHaveLength(0);
    exitSpy.mockRestore();
  });

  it("uploads latest-mac.yml only to releases/latest/ (zip served from versioned dir)", async () => {
    await runUpload();

    const names = putCalls.map((c) => c.name);
    expect(names).toContain("releases/latest/x64/latest-mac.yml");
    // ZIP + blockmap stay only in the versioned directory, not duplicated in latest/
    expect(names).not.toContain(
      `releases/latest/x64/ai-interviewer-v${VERSION}-mac-x64.zip`
    );
    expect(names).not.toContain(
      `releases/latest/x64/ai-interviewer-v${VERSION}-mac-x64.zip.blockmap`
    );
  });

  it("generates correct latest-mac.yml content referencing ZIP with relative path", async () => {
    await runUpload();

    const latestYml = putCalls.find(
      (c) => c.name === "releases/latest/x64/latest-mac.yml"
    );
    expect(latestYml).toBeDefined();
    expect(latestYml!.content).toContain(`version: ${VERSION}`);
    expect(latestYml!.content).toContain(`../../v${VERSION}/ai-interviewer-v${VERSION}-mac-x64.zip`);
    expect(latestYml!.content).toContain("sha512:");
    expect(latestYml!.content).toContain("size:");
    expect(latestYml!.content).toContain("releaseDate:");
    const sha512 = latestYml!.content.match(/sha512: ([A-Za-z0-9+/=]+)/)?.[1];
    expect(sha512).toHaveLength(88);
  });

  it("preserves the legacy latest feed for Apple Silicon releases", async () => {
    fs.writeFileSync(
      path.join(DIST_DIR, `ai-interviewer-v${VERSION}-mac-arm64.dmg`),
      "fake-arm64-dmg-content"
    );
    fs.writeFileSync(
      path.join(DIST_DIR, `ai-interviewer-v${VERSION}-mac-arm64.zip`),
      "fake-arm64-zip-content"
    );
    setEnv({ RELEASE_ARCH: "arm64" });

    await runUpload();

    const names = putCalls.map((call) => call.name);
    expect(names).toContain("releases/latest/latest-mac.yml");
    expect(names).toContain("releases/metadata-arm64.json");
    expect(names).toContain("releases/metadata.json");
    expect(names).not.toContain("releases/latest/arm64/latest-mac.yml");
    const latestYml = putCalls.find(
      (call) => call.name === "releases/latest/latest-mac.yml"
    );
    expect(latestYml?.content).toContain(
      `../v${VERSION}/ai-interviewer-v${VERSION}-mac-arm64.zip`
    );
  });

  it("generates and uploads metadata.json", async () => {
    await runUpload();

    const metadata = putCalls.find(
      (c) => c.name === "releases/metadata-x64.json"
    );
    expect(metadata).toBeDefined();

    const parsed = JSON.parse(metadata!.content);
    expect(parsed.version).toBe(VERSION);
    expect(parsed.mac.url).toContain("test-bucket");
    expect(parsed.arch).toBe("x64");
    expect(parsed.mac.url).toContain(`ai-interviewer-v${VERSION}-mac-x64.dmg`);
    expect(parsed.mac.fileSize).toBeDefined();
    expect(parsed.date).toBeDefined();
    expect(parsed.changelog).toEqual(expect.arrayContaining([expect.any(String)]));
    expect(parsed.releases).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          version: VERSION,
          changes: expect.arrayContaining([expect.any(String)]),
        }),
      ])
    );
  });

  it("uses OSS_BUCKET and OSS_REGION from env", async () => {
    setEnv({ OSS_BUCKET: "my-bucket", OSS_REGION: "cn-shanghai" });
    await runUpload();

    const metadata = putCalls.find(
      (c) => c.name === "releases/metadata-x64.json"
    );
    const parsed = JSON.parse(metadata!.content);
    expect(parsed.mac.url).toContain("my-bucket");
    expect(parsed.mac.url).toContain("cn-shanghai");
  });

  // ── 旧版本清理 ──

  it("keeps latest 3 versions and deletes older ones", async () => {
    ossPrefixes = [
      "releases/v0.0.1/",
      `releases/v${VERSION}/`,
      "releases/v0.0.3/",
      "releases/v0.0.4/",
    ];
    ossObjects = [
      "releases/v0.0.1/ai-interviewer-v0.0.1-mac-arm64.dmg",
      "releases/v0.0.1/ai-interviewer-v0.0.1-mac-x64.dmg",
      "releases/v0.0.1/ai-interviewer-v0.0.1-mac-x64.zip",
      "releases/v0.0.3/ai-interviewer-v0.0.3-mac-x64.dmg",
      "releases/v0.0.4/ai-interviewer-v0.0.4-mac-x64.dmg",
    ];
    await runUpload();

    expect(deleteCalls).toContain(
      "releases/v0.0.1/ai-interviewer-v0.0.1-mac-x64.dmg"
    );
    expect(deleteCalls).toContain(
      "releases/v0.0.1/ai-interviewer-v0.0.1-mac-x64.zip"
    );
    expect(deleteCalls).not.toContain(
      "releases/v0.0.1/ai-interviewer-v0.0.1-mac-arm64.dmg"
    );
    expect(deleteCalls).not.toContain("releases/v0.0.1/");
    expect(deleteCalls).not.toContain(`releases/v${VERSION}/`);
    expect(deleteCalls).not.toContain("releases/v0.0.3/");
    expect(deleteCalls).not.toContain("releases/v0.0.4/");
  });

  it("does not delete when versions <= keep count", async () => {
    ossPrefixes = [
      "releases/v0.0.1/",
      `releases/v${VERSION}/`,
    ];
    await runUpload();

    expect(deleteCalls).toHaveLength(0);
  });

  it("does not count releases from the other architecture toward retention", async () => {
    ossPrefixes = [
      `releases/v${VERSION}/`,
      "releases/v9.0.0/",
      "releases/v9.0.1/",
      "releases/v9.0.2/",
    ];
    ossObjects = [
      `releases/v${VERSION}/ai-interviewer-v${VERSION}-mac-x64.dmg`,
      "releases/v9.0.0/ai-interviewer-v9.0.0-mac-arm64.dmg",
      "releases/v9.0.1/ai-interviewer-v9.0.1-mac-arm64.dmg",
      "releases/v9.0.2/ai-interviewer-v9.0.2-mac-arm64.dmg",
    ];

    await runUpload();

    expect(deleteCalls).not.toContain(
      `releases/v${VERSION}/ai-interviewer-v${VERSION}-mac-x64.dmg`
    );
  });

  it("respects OSS_KEEP_VERSIONS env var", async () => {
    ossPrefixes = [
      "releases/v0.0.1/",
      "releases/v0.0.2/",
      `releases/v${VERSION}/`,
    ];
    ossObjects = [
      "releases/v0.0.1/ai-interviewer-v0.0.1-mac-x64.dmg",
      "releases/v0.0.2/ai-interviewer-v0.0.2-mac-x64.dmg",
    ];
    setEnv({ OSS_KEEP_VERSIONS: "1" });
    await runUpload();

    expect(deleteCalls).toContain(
      "releases/v0.0.1/ai-interviewer-v0.0.1-mac-x64.dmg"
    );
    expect(deleteCalls).toContain(
      "releases/v0.0.2/ai-interviewer-v0.0.2-mac-x64.dmg"
    );
    expect(deleteCalls).not.toContain(`releases/v${VERSION}/`);
  });

  it("handles no existing versions on OSS", async () => {
    ossPrefixes = [];
    await runUpload();

    expect(deleteCalls).toHaveLength(0);
  });

  it("handles non-semver prefixes gracefully", async () => {
    ossPrefixes = [
      "releases/v0.0.1/",
      "releases/latest/",
      `releases/v${VERSION}/`,
      "releases/metadata.json",
    ];
    await runUpload();

    // Should not try to delete non-version prefixes
    expect(deleteCalls).not.toContain("releases/latest/");
    expect(deleteCalls).not.toContain("releases/metadata.json");
  });
});
