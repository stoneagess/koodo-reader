/**
 * Non-blocking, fail-fast filesystem existence checks.
 *
 * Why this exists
 * ---------------
 * `fs.existsSync()` runs on the renderer's main thread. When the path lives on
 * a volume that is registered but not answering -- a removed USB disk, a
 * disconnected network share, a signed-out WebDAV drive, a cloud-sync
 * placeholder -- Windows does not fail fast: it waits for the device. Measured
 * on this machine: one `existsSync("F:\\...")` held the UI for 21044ms. Because
 * book records keep their original import path, a single such call inside a
 * React commit froze the whole window ("first search hangs, later searches are
 * fast", since afterwards the OS caches the negative answer).
 *
 * Three layers, none of which knows any particular drive, server or platform
 *
 *   1. Never trust a path by location -- trust the *call site*. Anything that
 *      is not the app's own data folder goes through `existsAsync()`, which
 *      always runs the wait off the UI thread. This layer is universal: an
 *      unknown `Z:`/`\\nas\books`/`/mnt/nas` costs latency, never a freeze.
 *
 *   2. Circuit breaker learned at runtime (`fsPath.getVolumeKey` /
 *      `getParentKey`). A path that times out suspends its volume bucket and,
 *      independently, its parent directory bucket. Volumes are recognised from
 *      the *shape* of the path (drive letter, UNC share, macOS `/Volumes`,
 *      Linux `/mnt` `/media` `/run/media`, autofs `/net`, extended-length
 *      `\\?\` forms) -- never from a list of drive letters -- so future
 *      devices and shares are covered without code changes. Paths whose shape
 *      is not recognised fall back to the parent-directory bucket, so even an
 *      unclassifiable path stops re-paying the timeout.
 *
 *   3. Back-pressure. Node's libuv pool has 4 threads by default; N hanging
 *      `access()` calls would starve *all* other async fs work in the app
 *      (opening a book, loading covers). Volumes already known to be healthy
 *      bypass the queue; the others are probed at most
 *      `MAX_PENDING_PER_BUCKET` at a time *per volume* (a global limit would
 *      put a healthy volume behind a dead one -- measured). Requests for the
 *      same path in flight share one probe.
 *
 * Residual cost, accepted on purpose: a timed-out probe keeps its thread until
 * the OS gives up (up to ~20s on Windows) because `fs.promises` has no
 * cancellation. With the back-pressure limit and the 3 minute volume
 * suspension this stays at a couple of threads per incident, never per file.
 */

import { getParentKey, getVolumeKey } from "./fsPath";

declare var window: any;

/** Positive answers are stable; negatives are re-checked sooner. */
const POSITIVE_TTL = 60 * 1000;
const NEGATIVE_TTL = 15 * 1000;
/** How long a volume that timed out is skipped without touching the FS. */
const BAD_VOLUME_TTL = 3 * 60 * 1000;
/** Shorter, because a directory can recover on its own (share re-mounted). */
const BAD_DIR_TTL = 60 * 1000;
/** A volume that answered recently is probed immediately, without queueing. */
const GOOD_VOLUME_TTL = 5 * 60 * 1000;
/**
 * Upper bound for a single probe; the UI never waits for this, only the row.
 */
const TIMEOUT = 6000;
/**
 * Concurrency guards. libuv's thread pool has 4 threads by default and every
 * `access()` occupies one while it waits, so a dead volume must never be able
 * to spawn dozens of them. The limit is *per bucket* (a volume, or the parent
 * directory when the path shape is unknown) -- a global limit would make a
 * healthy volume queue behind a dead one, which is exactly what we measured.
 */
const MAX_PENDING_PER_BUCKET = 2;
const MAX_PENDING_TOTAL = 8;

type Entry = { value: boolean; expiresAt: number };

const pathCache = new Map<string, Entry>();
const badVolumes = new Map<string, number>();
const badDirs = new Map<string, number>();
const goodVolumes = new Map<string, number>();
const inflight = new Map<string, Promise<boolean>>();

let pendingTotal = 0;
const buckets = new Map<string, { pending: number; waiters: (() => void)[] }>();

const acquireSlot = (bucketKey: string): Promise<void> => {
  let bucket = buckets.get(bucketKey);
  if (!bucket) {
    bucket = { pending: 0, waiters: [] };
    buckets.set(bucketKey, bucket);
  }
  if (
    bucket.pending < MAX_PENDING_PER_BUCKET &&
    pendingTotal < MAX_PENDING_TOTAL
  ) {
    bucket.pending++;
    pendingTotal++;
    return Promise.resolve();
  }
  // The releasing side transfers its slot instead of decrementing, so the
  // counters stay correct while queued requests trickle through.
  return new Promise<void>((resolve) => {
    (bucket as { pending: number; waiters: (() => void)[] }).waiters.push(
      resolve
    );
  });
};

const releaseSlot = (bucketKey: string) => {
  const bucket = buckets.get(bucketKey);
  if (!bucket) {
    return;
  }
  const next = bucket.waiters.shift();
  if (next) {
    next();
    return;
  }
  if (bucket.pending > 0) {
    bucket.pending--;
  }
  if (pendingTotal > 0) {
    pendingTotal--;
  }
  if (bucket.pending === 0 && bucket.waiters.length === 0) {
    buckets.delete(bucketKey);
  }
};

const getFs = (): any => {
  try {
    if (typeof window === "undefined" || !window) {
      return null;
    }
    // 2.4.x runs with contextIsolation + sandbox: the renderer has no
    // `window.require`. The preload bridge exposes async file operations via
    // `window.electronAPI.fs.promises`; `stat` is enough for existence checks.
    const electronAPI = (window as any).electronAPI;
    if (
      electronAPI &&
      electronAPI.fs &&
      electronAPI.fs.promises &&
      typeof electronAPI.fs.promises.stat === "function"
    ) {
      return {
        promises: {
          access: (target: string) =>
            electronAPI.fs.promises.stat(target).then(() => undefined),
        },
      };
    }
    if (typeof window.require === "function") {
      const fs = window.require("fs");
      if (fs && fs.promises) {
        return fs;
      }
    }
    return null;
  } catch (error) {
    return null;
  }
};

const isFresh = (map: Map<string, number>, key: string): boolean => {
  if (!key) {
    return false;
  }
  const expiresAt = map.get(key);
  return !!expiresAt && expiresAt > Date.now();
};

const pruneIfNeeded = () => {
  if (pathCache.size < 4000) {
    return;
  }
  const now = Date.now();
  pathCache.forEach((entry, key) => {
    if (entry.expiresAt <= now) {
      pathCache.delete(key);
    }
  });
};

const remember = (key: string, value: boolean, ttl: number): boolean => {
  pruneIfNeeded();
  pathCache.set(key, { value, expiresAt: Date.now() + ttl });
  return value;
};

const suspend = (map: Map<string, number>, key: string, ttl: number) => {
  if (!key) {
    return;
  }
  // Never shorten an existing suspension.
  if (!isFresh(map, key)) {
    map.set(key, Date.now() + ttl);
  }
};

const suspendedUntil = (volume: string, parent: string): number => {
  const volumeUntil = volume && isFresh(badVolumes, volume)
    ? (badVolumes.get(volume) as number)
    : 0;
  const dirUntil =
    parent && parent !== volume && isFresh(badDirs, parent)
      ? (badDirs.get(parent) as number)
      : 0;
  return Math.max(volumeUntil, dirUntil);
};

const probe = async (
  fs: any,
  key: string,
  original: string,
  volume: string,
  parent: string
): Promise<boolean> => {
  if (!fs.promises || typeof fs.promises.access !== "function") {
    // Extremely old runtime: keep the old behaviour rather than changing it.
    try {
      const value = !!fs.existsSync(original);
      return remember(key, value, value ? POSITIVE_TTL : NEGATIVE_TTL);
    } catch (error) {
      return remember(key, false, NEGATIVE_TTL);
    }
  }

  const healthy = isFresh(goodVolumes, volume);
  const bucketKey = volume || parent || key;
  let slotHeld = false;
  if (!healthy) {
    await acquireSlot(bucketKey);
    slotHeld = true;
    // While this request was queued, the first probe of the same volume may
    // have timed out and suspended it. Re-check, otherwise the whole queue
    // would re-issue a hanging call one after another.
    const queuedSuspension = suspendedUntil(volume, parent);
    if (queuedSuspension > Date.now()) {
      // The slot is released exactly once by the finally block below.
      return remember(
        key,
        false,
        Math.max(1000, queuedSuspension - Date.now())
      );
    }
  }

  let timer: any = null;
  try {
    const outcome = await Promise.race([
      Promise.resolve()
        .then(() => fs.promises.access(original))
        .then(() => "ok" as const)
        .catch(() => "error" as const),
      new Promise<"timeout">((resolve) => {
        timer = setTimeout(() => resolve("timeout"), TIMEOUT);
      }),
    ]);

    if (outcome === "ok") {
      if (volume) {
        goodVolumes.set(volume, Date.now() + GOOD_VOLUME_TTL);
        badVolumes.delete(volume);
      }
      if (parent) {
        badDirs.delete(parent);
      }
      return remember(key, true, POSITIVE_TTL);
    }

    if (outcome === "error") {
      // The volume answered (ENOENT / EACCES / ...): this is a real answer,
      // not a stall, so nothing gets suspended.
      return remember(key, false, NEGATIVE_TTL);
    }

    // Timeout: the volume is not answering. Skip it for a while instead of
    // paying TIMEOUT once per book on it. Without a recognised volume the
    // directory bucket is the widest known unit, so the cached negative must
    // not outlive it.
    const suspensionTtl = volume ? BAD_VOLUME_TTL : BAD_DIR_TTL;
    suspend(badVolumes, volume, BAD_VOLUME_TTL);
    suspend(badDirs, parent, BAD_DIR_TTL);
    if (volume) {
      goodVolumes.delete(volume);
    }
    return remember(key, false, suspensionTtl);
  } finally {
    if (timer) {
      clearTimeout(timer);
    }
    if (slotHeld) {
      releaseSlot(bucketKey);
    }
  }
};

/**
 * Existence check that never blocks the caller. Returns `false` while the
 * target is unreachable, which the UI already renders as "offline".
 */
export const existsAsync = (target: string): Promise<boolean> => {
  const fs = getFs();
  if (!fs || !target) {
    return Promise.resolve(false);
  }
  const key = target.toLowerCase();

  const cached = pathCache.get(key);
  if (cached && cached.expiresAt > Date.now()) {
    return Promise.resolve(cached.value);
  }

  const volume = getVolumeKey(key);
  const parent = getParentKey(key);

  const suspended = suspendedUntil(volume, parent);
  if (suspended > Date.now()) {
    return Promise.resolve(remember(key, false, suspended - Date.now()));
  }

  const running = inflight.get(key);
  if (running) {
    return running;
  }

  const task = probe(fs, key, target, volume, parent).then(
    (value) => {
      inflight.delete(key);
      return value;
    },
    () => {
      inflight.delete(key);
      return false;
    }
  );
  inflight.set(key, task);
  return task;
};

/**
 * Forget only the *negative* knowledge: suspended volumes/directories and
 * cached "not there" answers, while keeping positive answers. Cheap to call on
 * every window focus -- it returns immediately when nothing is suspended, and
 * makes a re-plugged USB disk / reconnected share visible again without
 * waiting out the suspension or restarting the app.
 */
export const retrySuspended = () => {
  if (badVolumes.size === 0 && badDirs.size === 0) {
    return;
  }
  badVolumes.clear();
  badDirs.clear();
  pathCache.forEach((entry, key) => {
    if (!entry.value) {
      pathCache.delete(key);
    }
  });
};

/**
 * Drop cached answers. Call when the user does something that implies external
 * volumes may have changed (importing, reconnecting a drive, manual refresh):
 * without it a re-plugged disk stays "offline" until the suspension expires.
 */
export const forgetExists = (target?: string) => {
  if (!target) {
    pathCache.clear();
    badVolumes.clear();
    badDirs.clear();
    goodVolumes.clear();
    return;
  }
  const key = target.toLowerCase();
  pathCache.delete(key);
  const volume = getVolumeKey(key);
  const parent = getParentKey(key);
  if (volume) {
    badVolumes.delete(volume);
    goodVolumes.delete(volume);
  }
  if (parent) {
    badDirs.delete(parent);
  }
};

// Re-check suspended volumes when the window regains focus so a re-plugged
// USB disk / reconnected share becomes visible without restarting the app.
if (typeof window !== "undefined" && typeof window.addEventListener === "function") {
  window.addEventListener("focus", () => retrySuspended());
}
