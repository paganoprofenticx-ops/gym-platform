// Divide un archivo SQL en sentencias individuales, respetando bloques $$ ... $$.
// Uso: node scripts/split-sql.mjs <archivo.sql> <directorio-salida>
import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync } from "node:fs";
import { join } from "node:path";

const [inputPath, outputDir] = process.argv.slice(2);
if (!inputPath || !outputDir) {
  console.error("Uso: node scripts/split-sql.mjs <archivo.sql> <directorio-salida>");
  process.exit(1);
}

mkdirSync(outputDir, { recursive: true });
for (const name of readdirSync(outputDir)) {
  if (name.startsWith("stmt-") && name.endsWith(".sql")) unlinkSync(join(outputDir, name));
}

const sql = readFileSync(inputPath, "utf8");
const statements = [];
let buffer = "";
let inDollarQuote = false;
let inSingleQuote = false;
let inLineComment = false;
let inBlockComment = false;

for (let i = 0; i < sql.length; i++) {
  const ch = sql[i];
  const next = sql[i + 1];
  const prev = sql[i - 1];

  if (inLineComment) {
    buffer += ch;
    if (ch === "\n") inLineComment = false;
    continue;
  }
  if (inBlockComment) {
    buffer += ch;
    if (ch === "*" && next === "/") {
      buffer += next;
      i++;
      inBlockComment = false;
    }
    continue;
  }
  if (inSingleQuote) {
    buffer += ch;
    if (ch === "'" && next === "'") {
      buffer += next;
      i++;
    } else if (ch === "'") {
      inSingleQuote = false;
    }
    continue;
  }
  if (inDollarQuote) {
    buffer += ch;
    if (ch === "$" && next === "$") {
      buffer += next;
      i++;
      inDollarQuote = false;
    }
    continue;
  }

  if (ch === "-" && next === "-") {
    inLineComment = true;
    buffer += ch + next;
    i++;
    continue;
  }
  if (ch === "/" && next === "*") {
    inBlockComment = true;
    buffer += ch + next;
    i++;
    continue;
  }
  if (ch === "'") {
    inSingleQuote = true;
    buffer += ch;
    continue;
  }
  if (ch === "$" && next === "$") {
    inDollarQuote = true;
    buffer += ch + next;
    i++;
    continue;
  }
  if (ch === ";") {
    const trimmed = buffer.trim();
    if (trimmed) statements.push(trimmed + ";");
    buffer = "";
    continue;
  }
  buffer += ch;
  void prev;
}

const remaining = buffer.trim();
if (remaining) statements.push(remaining + ";");

statements.forEach((statement, index) => {
  const file = join(outputDir, `stmt-${String(index + 1).padStart(3, "0")}.sql`);
  writeFileSync(file, statement, "utf8");
});

console.log(String(statements.length));
