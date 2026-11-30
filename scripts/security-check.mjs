import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');

const SINK_RULES = [
  { name: 'dangerouslySetInnerHTML', re: /\bdangerouslySetInnerHTML\b/g },
  { name: 'innerHTML', re: /\.innerHTML\s*=/g },
  { name: 'outerHTML', re: /\.outerHTML\s*=/g },
  { name: 'document.write', re: /\bdocument\.write\s*\(/g },
  { name: 'eval', re: /\beval\s*\(/g },
  { name: 'new Function', re: /\bnew\s+Function\s*\(/g },
  { name: 'child_process', re: /from\s+['"](?:node:)?child_process['"]|require\s*\(\s*['"](?:node:)?child_process['"]\s*\)/g },
];

const SECRET_RULES = [
  { name: 'Google API key', re: /\bAIza[0-9A-Za-z_-]{35}\b/g },
  { name: 'Hardcoded Postgres URI with credentials', re: /postgres(?:ql)?:\/\/[^:\s'"`]+:[^@\s'"`]+@[^\s'"`]+/gi },
  { name: 'Private key block', re: /-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----/g },
];

function walkFiles(dir) {
  const results = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(fullPath));
    } else if (/\.(ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) {
      results.push(fullPath);
    }
  }
  return results;
}

const findings = [];

if (!fs.existsSync(SRC_DIR)) {
  console.error('[security-check] Direktori src/ tidak ditemukan.');
  process.exit(1);
}

for (const filePath of walkFiles(SRC_DIR)) {
  const relPath = path.relative(ROOT, filePath);
  const content = fs.readFileSync(filePath, 'utf-8');
  const lines = content.split(/\r?\n/);

  lines.forEach((line, idx) => {
    for (const rule of [...SINK_RULES, ...SECRET_RULES]) {
      rule.re.lastIndex = 0;
      if (rule.re.test(line)) {
        findings.push(`${relPath}:${idx + 1} — Terdeteksi pola berisiko (${rule.name})`);
      }
    }
  });
}

const nextConfigPath = path.join(ROOT, 'next.config.ts');
if (!fs.existsSync(nextConfigPath)) {
  findings.push('next.config.ts tidak ditemukan.');
} else {
  const nextConfig = fs.readFileSync(nextConfigPath, 'utf-8');
  if (!/poweredByHeader\s*:\s*false/.test(nextConfig)) {
    findings.push('next.config.ts harus menyertakan poweredByHeader: false.');
  }
  if (!nextConfig.includes('Content-Security-Policy')) {
    findings.push('next.config.ts harus mengonfigurasi header Content-Security-Policy.');
  }
}

const proxyPath = path.join(SRC_DIR, 'proxy.ts');
if (!fs.existsSync(proxyPath)) {
  findings.push('src/proxy.ts tidak ditemukan (lapisan proteksi API tidak aktif).');
}

if (findings.length > 0) {
  console.error('[security-check] Gagal dengan temuan berikut:');
  for (const f of findings) {
    console.error(`  - ${f}`);
  }
  process.exit(1);
}

console.log('[security-check] Lulus: 0 sink berbahaya, 0 secret hardcoded, CSP & proxy terkonfigurasi.');
