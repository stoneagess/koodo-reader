/**
 * Regression tests for src/utils/file/fsSafe.ts + fsPath.ts.
 *
 *   node scripts/test-fs-safe.js
 *
 * The modules are compiled with the project's own TypeScript into a temp
 * directory outside the repo, then exercised against a fake `fs` so that
 * "volume does not answer" can be simulated deterministically. A real timeout
 * costs 6s, so the whole run takes ~13s on purpose -- the value is proving the
 * *cost model* (one timeout per volume, not one per file), which is the whole
 * point of the module.
 */
const assert = require("assert");
const os = require("os");
const path = require("path");
const fs = require("fs");
const { execFileSync } = require("child_process");

const repoRoot = path.join(__dirname, "..");
const outDir = fs.mkdtempSync(path.join(os.tmpdir(), "fs-safe-test-"));

execFileSync(
  process.execPath,
  [
    path.join(repoRoot, "node_modules", "typescript", "bin", "tsc"),
    path.join(repoRoot, "src", "utils", "file", "fsPath.ts"),
    path.join(repoRoot, "src", "utils", "file", "fsSafe.ts"),
    "--outDir",
    outDir,
    "--module",
    "commonjs",
    "--target",
    "es2019",
    "--moduleResolution",
    "node",
    "--skipLibCheck",
  ],
  { stdio: "inherit" }
);

/* ------------------------------------------------------------------ *
 * fake fs: paths matching a HANG prefix never settle (dead volume),
 * MISSING reject with ENOENT, everything else resolves after 1ms.
 * ------------------------------------------------------------------ */
let accessCalls = [];
let HANG = [];
let MISSING = new Set();

const fakeFs = {
  promises: {
    access: (target) => {
      accessCalls.push(target);
      const lower = target.toLowerCase();
      if (HANG.some((prefix) => lower.startsWith(prefix))) {
        return new Promise(() => {});
      }
      if (MISSING.has(lower)) {
        const error = new Error("ENOENT");
        error.code = "ENOENT";
        return Promise.reject(error);
      }
      return new Promise((resolve) => setTimeout(resolve, 1));
    },
  },
  existsSync: () => {
    throw new Error("the synchronous fallback must not be used");
  },
};

global.window = { require: () => fakeFs };

const { getVolumeKey, getParentKey } = require(path.join(outDir, "fsPath.js"));
const { existsAsync, forgetExists, retrySuspended } = require(
  path.join(outDir, "fsSafe.js")
);

const reset = (hang = []) => {
  accessCalls = [];
  HANG = hang;
  MISSING = new Set();
  forgetExists();
};

let failures = 0;
const test = async (name, fn) => {
  try {
    await fn();
    console.log("  PASS  " + name);
  } catch (error) {
    failures++;
    console.log("  FAIL  " + name + "\n        " + error.message);
  }
};

(async () => {
  console.log("\n[1] volume / parent classification (no drive list involved)");
  const volumeCases = [
    ["C:\\Users\\a.txt", "c:"],
    ["f:/books/a.txt", "f:"],
    ["F:", "f:"],
    ["\\\\nas\\books\\a.txt", "\\\\nas\\books"],
    ["\\\\?\\C:\\x\\a.txt", "c:"],
    ["\\\\?\\UNC\\nas\\books\\a.txt", "\\\\nas\\books"],
    ["\\\\.\\C:\\x\\a.txt", "c:"],
    ["/Volumes/SSD/a.txt", "/volumes/ssd"],
    ["/Volumes/My NAS/books/a.txt", "/volumes/my nas"],
    ["/mnt/nas/books/a.txt", "/mnt/nas"],
    ["/media/villard/USB/a.txt", "/media/villard/usb"],
    ["/run/media/villard/USB/a.txt", "/run/media/villard/usb"],
    ["/net/host/share/a.txt", "/net/host/share"],
    ["/home/u/books/a.txt", ""],
    ["books/a.txt", ""],
    ["/Volumes", ""],
  ];
  for (const [input, expected] of volumeCases) {
    await test("volume " + JSON.stringify(input), () => {
      assert.strictEqual(getVolumeKey(input), expected);
    });
  }
  const parentCases = [
    ["c:\\books\\a.txt", "c:\\books"],
    ["c:\\a.txt", ""],
    ["/mnt/nas/books/a.txt", "/mnt/nas/books"],
    ["/data/a.txt", "/data"],
  ];
  for (const [input, expected] of parentCases) {
    await test("parent " + JSON.stringify(input), () => {
      assert.strictEqual(getParentKey(input), expected);
    });
  }

  console.log("\n[2] same path is probed once for N concurrent callers");
  await test("dedupe", async () => {
    reset();
    const results = await Promise.all(
      Array.from({ length: 20 }, () => existsAsync("C:\\data\\same.txt"))
    );
    assert.deepStrictEqual(new Set(results), new Set([true]));
    assert.strictEqual(accessCalls.length, 1, "got " + accessCalls.length);
  });

  console.log("\n[3] a missing file is a real answer, the volume stays usable");
  await test("ENOENT does not suspend the volume", async () => {
    reset();
    MISSING = new Set(["c:\\data\\gone.txt"]);
    assert.strictEqual(await existsAsync("C:\\data\\gone.txt"), false);
    assert.strictEqual(await existsAsync("C:\\data\\present.txt"), true);
    assert.strictEqual(accessCalls.length, 2);
  });

  console.log("\n[4] dead volume: one timeout, then every path on it is free");
  await test("breaker keyed on the volume", async () => {
    reset(["f:\\"]);
    const startedAt = Date.now();
    const checks = Array.from({ length: 12 }, (_, i) =>
      existsAsync("F:\\Software\\pb\\T-Book\\book" + i + ".txt")
    );
    // healthy work must not queue behind a dead volume
    const healthyStart = Date.now();
    const healthy = await existsAsync("C:\\data\\present.txt");
    const healthyMs = Date.now() - healthyStart;
    const results = await Promise.all(checks);
    const totalMs = Date.now() - startedAt;

    assert.deepStrictEqual(new Set(results), new Set([false]));
    assert.strictEqual(healthy, true);
    assert.ok(
      accessCalls.filter((p) => p.startsWith("F:\\")).length <= 2,
      "queued probes must not re-issue hanging calls, got " +
        accessCalls.filter((p) => p.startsWith("F:\\")).length
    );
    assert.ok(totalMs < 9000, "took " + totalMs + "ms");
    console.log(
      "        12 dead-drive checks: " +
        totalMs +
        "ms, healthy probe: " +
        healthyMs +
        "ms, fs calls on the dead drive: " +
        accessCalls.filter((p) => p.startsWith("F:\\")).length
    );

    const before = accessCalls.length;
    const laterStart = Date.now();
    assert.strictEqual(await existsAsync("F:\\elsewhere\\x.txt"), false);
    const laterMs = Date.now() - laterStart;
    assert.strictEqual(accessCalls.length, before, "must not touch the fs");
    assert.ok(laterMs < 50, "took " + laterMs + "ms");
    console.log("        later check: " + laterMs + "ms, 0 fs calls");

    // a brand new letter behaves identically -> not a hardcoded F:/G: list
    reset(["z:\\"]);
    assert.strictEqual(await existsAsync("Z:\\a\\b.txt"), false);
    const beforeZ = accessCalls.length;
    assert.strictEqual(await existsAsync("Z:\\c\\d.txt"), false);
    assert.strictEqual(accessCalls.length, beforeZ);
  });

  console.log("\n[5] an unclassifiable path falls back to the parent bucket");
  await test("breaker keyed on the parent directory", async () => {
    reset(["/data/books/"]);
    assert.strictEqual(getVolumeKey("/data/books/a.txt"), "");
    assert.strictEqual(await existsAsync("/data/books/a.txt"), false);
    const before = accessCalls.length;
    assert.strictEqual(await existsAsync("/data/books/b.txt"), false);
    assert.strictEqual(
      accessCalls.length,
      before,
      "second file in the same dead directory must be free"
    );
    // an unrelated, healthy directory is still probed and answered
    assert.strictEqual(await existsAsync("/data/other/c.txt"), true);
    assert.ok(accessCalls.length > before);
  });

  console.log("\n[6] forgetExists() re-enables a suspended volume");
  await test("re-plugged drive is seen again", async () => {
    reset(["f:\\"]);
    assert.strictEqual(await existsAsync("F:\\a\\b.txt"), false);
    HANG = [];
    assert.strictEqual(await existsAsync("F:\\a\\b2.txt"), false, "suspended");
    forgetExists("F:\\a\\b2.txt");
    assert.strictEqual(await existsAsync("F:\\a\\b2.txt"), true);
  });

  console.log("\n[7] retrySuspended() revives negatives but keeps positives");
  await test("window focus re-check", async () => {
    reset(["f:\\"]);
    assert.strictEqual(await existsAsync("F:\\a\\b.txt"), false);
    assert.strictEqual(await existsAsync("C:\\kept.txt"), true);
    const callsBefore = accessCalls.length;
    HANG = [];
    retrySuspended();
    assert.strictEqual(await existsAsync("F:\\a\\b.txt"), true);
    assert.strictEqual(accessCalls.length, callsBefore + 1);
    assert.strictEqual(await existsAsync("C:\\kept.txt"), true);
    assert.strictEqual(accessCalls.length, callsBefore + 1, "positive cached");
  });

  fs.rmSync(outDir, { recursive: true, force: true });
  console.log(failures ? "\n" + failures + " FAILED\n" : "\nall passed\n");
  process.exit(failures ? 1 : 0);
})();
