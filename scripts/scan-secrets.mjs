#!/usr/bin/env node
/**
 * Lightweight secret scanner for CI and pre-commit use.
 * Fails when a likely real credential is found in source-controlled files.
 *
 * It deliberately ignores obvious test fixtures so the repository can keep
 * fake keys in unit tests without failing the build.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const MAX_FILE_BYTES = 2 * 1024 * 1024;

const IGNORED_DIRS = new Set([
  ".git",
  "node_modules",
  "dist",
  "dist-electron",
  "release",
  "artifacts",
  "coverage",
  ".smoke-profile",
  ".smoke-debug",
]);

const IGNORED_FILES = new Set(["package-lock.json", "smoke.log"]);

const PATTERNS = [
  { name: "OpenRouter key", re: /sk-or-v1-[A-Za-z0-9]{24,}/g },
  { name: "Groq key", re: /gsk_[A-Za-z0-9]{32,}/g },
  { name: "Google API key", re: /AIza[0-9A-Za-z_-]{30,}/g },
  { name: "Token Harbor key", re: /thk_[A-Za-z0-9]{20,}/g },
  { name: "Anthropic key", re: /sk-ant-[A-Za-z0-9_-]{24,}/g },
  { name: "OpenAI key", re: /sk-[A-Za-z0-9]{32,}/g },
  { name: "AWS access key", re: /AKIA[0-9A-Z]{16}/g },
  { name: "GitHub token", re: /gh[pousr]_[A-Za-z0-9]{30,}/g },
  { name: "Private key block", re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
  { name: "Generic bearer literal", re: /Bearer\s+[A-Za-z0-9._-]{40,}/g },
];

const FIXTURE_MARKERS = [
  "supersecret",
  "test-secret",
  "test_secret",
  "1234567890",
  "1234567890123456",
  "000000",
  "abcdefghijklmnop",
  "xxxxxxxx",
  "rotated-999",
  "plaintextleak",
  "keepme",
  "ignored",
  "pending-",
  "original-",
  "example",
];

function listFiles() {
  try {
    const output = execFileSync("git", ["ls-files", "-z"], {
      cwd: root,
      encoding: "buffer",
      stdio: ["ignore", "pipe", "ignore"],
    });
    return output
      .toString("utf8")
      .split("\0")
      .filter(Boolean)
      .map((file) => path.join(root, file));
  } catch {
    return walk(root);
  }
}

function walk(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (IGNORED_DIRS.has(entry.name)) continue;
      out.push(...walk(path.join(dir, entry.name)));
    } else if (entry.isFile()) {
      out.push(path.join(dir, entry.name));
    }
  }
  return out;
}

function isFixture(line) {
  const lower = line.toLowerCase();
  return FIXTURE_MARKERS.some((marker) => lower.includes(marker));
}

const findings = [];
for (const file of listFiles()) {
  if (IGNORED_FILES.has(path.basename(file))) continue;
  if (IGNORED_DIRS.has(path.relative(root, file).split(path.sep)[0])) continue;
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    continue;
  }
  if (!stat.isFile() || stat.size > MAX_FILE_BYTES) continue;
  let content;
  try {
    content = fs.readFileSync(file, "utf8");
  } catch {
    continue;
  }
  if (content.includes("\u0000")) continue; // binary
  const lines = content.split(/\r?\n/);
  for (const pattern of PATTERNS) {
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      pattern.re.lastIndex = 0;
      if (!pattern.re.test(line)) continue;
      if (isFixture(line)) continue;
      findings.push({
        file: path.relative(root, file),
        line: i + 1,
        rule: pattern.name,
        preview: line.trim().slice(0, 120).replace(/[A-Za-z0-9]/g, (c, index) => (index < 8 ? c : "*")),
      });
    }
  }
}

if (findings.length) {
  console.error(`\n[secrets] ${findings.length} possível(is) segredo(s) encontrado(s):\n`);
  for (const finding of findings) {
    console.error(`  ${finding.file}:${finding.line}  [${finding.rule}]  ${finding.preview}`);
  }
  console.error("\nRemova o segredo, rotacione a chave e tente novamente. Nada foi publicado.\n");
  process.exit(1);
}

console.log("[secrets] nenhum segredo detectado nos arquivos versionados.");