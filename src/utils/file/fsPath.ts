/**
 * Path classification helpers for `fsSafe`.
 *
 * Deliberately free of imports and of any platform-specific *data* (no drive
 * letters, no server names, no mount names are ever listed here). Everything
 * below is derived from the *shape* of the path, so it keeps working for
 * volumes and shares that do not exist yet.
 *
 * Two kinds of keys are produced:
 *   - volume key  : the widest unit that fails/succeeds as a whole
 *                   (`c:`, `\\nas\books`, `/Volumes/SSD`). Empty string when
 *                   the path does not carry a recognisable boundary.
 *   - parent key  : the immediate directory. Used as a universal fallback
 *                   bucket when the platform/path shape is unknown, so even
 *                   an unclassifiable path still gets a circuit breaker.
 */

/** `c:\...`, `c:/...`, or the bare root `c:` */
const WIN_DRIVE = /^([a-zA-Z]):([\\/]|$)/;
/** `\\server\share\...` (also matches the `\\?\UNC\` form after stripping) */
const WIN_UNC = /^\\\\([^\\/]+)[\\/]+([^\\/]+)/;

/**
 * Well-known automount roots, matched by *convention* rather than by name:
 * any device/share name under them is handled without further knowledge.
 *   /Volumes/<name>                macOS removable + network mounts
 *   /mnt/<name>                    Linux / WSL manual mounts
 *   /media/<user>/<name>           Linux desktop automount
 *   /run/media/<user>/<name>       systemd automount
 *   /net/<host>/<share>            autofs
 */
const POSIX_MOUNT_DEPTH: { prefix: string; depth: number }[] = [
  { prefix: "/volumes/", depth: 2 },
  { prefix: "/mnt/", depth: 2 },
  { prefix: "/media/", depth: 3 },
  { prefix: "/run/media/", depth: 4 },
  { prefix: "/net/", depth: 3 },
];

const takeSegments = (target: string, depth: number): string => {
  const parts = target.split("/").filter((item) => item);
  if (parts.length < depth) {
    // Not deep enough (e.g. "/media" alone): fall back to what is there, but
    // never to a bare "/" -- that would group every POSIX path together.
    if (parts.length <= 1) {
      return "";
    }
    return "/" + parts.slice(0, 2).join("/");
  }
  return "/" + parts.slice(0, depth).join("/");
};

/**
 * Return the volume/share a path belongs to, lower-cased, or "" when the path
 * has no recognisable boundary (relative path, POSIX path outside the known
 * automount roots, ...).
 */
export const getVolumeKey = (target: string): string => {
  if (!target) {
    return "";
  }
  let normalized = target;

  // Windows extended-length / device namespaces. `\\?\UNC\srv\share` has to be
  // mapped back to the plain UNC form *before* the generic UNC rule, otherwise
  // every such share would collapse into the single bucket `\\?\unc`.
  if (/^\\\\\?\\UNC\\/i.test(normalized)) {
    normalized = "\\\\" + normalized.slice(8);
  } else if (/^\\\\[?.]\\/i.test(normalized)) {
    normalized = normalized.slice(4);
  }

  const drive = WIN_DRIVE.exec(normalized);
  if (drive) {
    return drive[1].toLowerCase() + ":";
  }

  const unc = WIN_UNC.exec(normalized);
  if (unc) {
    return ("\\\\" + unc[1] + "\\" + unc[2]).toLowerCase();
  }

  const lower = normalized.toLowerCase().replace(/\\/g, "/");
  for (let index = 0; index < POSIX_MOUNT_DEPTH.length; index++) {
    const rule = POSIX_MOUNT_DEPTH[index];
    if (lower.startsWith(rule.prefix)) {
      return takeSegments(lower, rule.depth);
    }
  }
  return "";
};

/** Immediate parent directory, lower-cased; "" when there is none. */
export const getParentKey = (target: string): string => {
  if (!target) {
    return "";
  }
  const trimmed = target.replace(/[\\/]+$/, "");
  const index = Math.max(
    trimmed.lastIndexOf("\\"),
    trimmed.lastIndexOf("/")
  );
  // `index <= 0` covers "/a", "c:a" and "a" -- nothing usable above them.
  if (index <= 0) {
    return "";
  }
  const parent = trimmed.slice(0, index).replace(/[\\/]+$/, "");
  // A bare root ("c:", "c:\", "/") is already the volume key.
  if (!parent || parent === "/" || /^[a-zA-Z]:$/.test(parent)) {
    return "";
  }
  return parent.toLowerCase();
};
