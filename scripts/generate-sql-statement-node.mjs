// Regenerate src/assets/lib/sqlStatement.node.js from kookit-extra.min.mjs.
// The main process only needs SqlStatement; importing the full ESM bundle
// pulls in cloud SDKs and blocks startup/IPC. Run: node scripts/generate-sql-statement-node.mjs
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { SqlStatement } from "../src/assets/lib/kookit-extra.min.mjs";

const serialize = (value, indent = 0) => {
  if (typeof value === "function") return value.toString();
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((item) => serialize(item, indent)).join(", ")}]`;
  const pad = " ".repeat(indent + 2);
  const entries = Object.entries(value).map(
    ([key, item]) => `${pad}${JSON.stringify(key)}: ${serialize(item, indent + 2)}`
  );
  return `{\n${entries.join(",\n")}\n${" ".repeat(indent)}}`;
};

const header = `// Auto-generated from kookit-extra.min.mjs (SqlStatement).
// Main-process only: pure SQL strings plus self-contained functions. Keeping
// this dependency-free avoids loading the cloud SDK graph (~1.2s synchronous)
// on every DB IPC. Regenerate with scripts/generate-sql-statement-node.mjs.
`;
// Closure helpers referenced by sqlToJson/jsonToSqlite in the minified bundle.
// Keep in sync with kookit-extra.min.mjs when regenerating.
const helpers = `const we = ["published", "modified", "identifier", "language", "subject", "rights", "isbn", "layout"];
const Ee = ["text", "markdown", "html"];
const Se = (e) => (Ee.includes(e) ? e : "text");
`;
const body = `${helpers}const SqlStatement = ${serialize(SqlStatement)};\n\nmodule.exports = { SqlStatement };\n`;
const target = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  "../src/assets/lib/sqlStatement.node.js"
);
writeFileSync(target, header + body, "utf8");
console.log("wrote", target, "bytes", (header + body).length);
