import { isElectron } from "react-device-detect";
declare var window: any;

/**
 * Non-blocking existence checks.
 *
 * `fs.existsSync()` is synchronous and runs on the renderer's main thread.
 * When the path lives on a disconnected drive, an unplugged USB disk or an
 * unreachable network share, Windows does not fail fast: it waits for the
 * device to answer and the call can block for ~20s (measured on this machine:
 * 21044ms for a path on a removed `F:` volume). Because book records keep the
 * original import path, a single `existsSync(book.path)` inside a React commit
 * froze the whole UI for that long -- the "first search hangs, later searches
 * are fast" symptom (after the first hit the OS caches the negative result).
 *
 * Everything that may point outside the app's own data folder must therefore
 * go through `existsAsync()`:
 *   - it uses `fs.promises.access`, so the wait happens on the libuv thread
 *     pool instead of the UI thread;
 *   - results are cached briefly, so repeated checks (list rendering, loops)
 *     are free;
 *   - a drive/UNC root that times out is marked unavailable for a while, so a
 *     disconnected volume costs one timeout at most instead of one per file.
 */

const CACHE_TTL = 60 * 1000;
const ROOT_TTL = 5 * 60 * 1000;
const TIMEOUT = 6000;

type CacheEntry = { value: boolean; time: number };

const existsCache = new Map<string, CacheEntry>();
const unavailableRoots = new Map<string, number>();

const getRoot = (target: string): string => {
  // Windows drive root, e.g. "f:\"
  const drive = /^[a-zA-Z]:[\\/]/.exec(target);
  if (drive) {
    return drive[0].toLowerCase();
  }
  // UNC share root, e.g. "\\server\share"
  if (target.startsWith("\\\\")) {
    const parts = target.split(/[\\/]+/).filter((item) => item);
    return "\\\\" + parts.slice(0, 2).join("\\").toLowerCase();
  }
  return "";
};

export const existsAsync = async (target: string): Promise<boolean> => {
  if (!isElectron || !target) {
    return false;
  }
  const key = target.toLowerCase();
  const cached = existsCache.get(key);
  if (cached && Date.now() - cached.time < CACHE_TTL) {
    return cached.value;
  }
  const root = getRoot(key);
  if (root) {
    const expiresAt = unavailableRoots.get(root);
    if (expiresAt && expiresAt > Date.now()) {
      existsCache.set(key, { value: false, time: Date.now() });
      return false;
    }
  }
  const fs = window.require("fs");
  if (!fs.promises || !fs.promises.access) {
    // Extremely old runtime: fall back to the synchronous call rather than
    // changing behaviour.
    const value = fs.existsSync(target);
    existsCache.set(key, { value, time: Date.now() });
    return value;
  }
  let timer: any = null;
  const probe = fs.promises
    .access(target)
    .then(() => true)
    .catch(() => false);
  const timeout = new Promise<"timeout">((resolve) => {
    timer = setTimeout(() => resolve("timeout"), TIMEOUT);
  });
  const result = await Promise.race([probe, timeout]);
  if (timer) {
    clearTimeout(timer);
  }
  if (result === "timeout") {
    if (root) {
      unavailableRoots.set(root, Date.now() + ROOT_TTL);
    }
    existsCache.set(key, { value: false, time: Date.now() });
    return false;
  }
  existsCache.set(key, { value: result, time: Date.now() });
  return result;
};

/** Drop cached results for a path (or for everything when called without one). */
export const forgetExists = (target?: string) => {
  if (!target) {
    existsCache.clear();
    unavailableRoots.clear();
    return;
  }
  const key = target.toLowerCase();
  existsCache.delete(key);
  const root = getRoot(key);
  if (root) {
    unavailableRoots.delete(root);
  }
};
