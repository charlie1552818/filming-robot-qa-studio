/**
 * Encrypts the entire 「飞触学习」 dataset, legacy QA datasets, 10 PPT slide JPGs,
 * 6 vector SVG mindmaps, and all local Feichu original files using Web-Crypto-compatible
 * PBKDF2-SHA256 (210,000 iterations) + AES-256-GCM into frontend/public/vault/*.enc.
 *
 * Also verifies round-trip decryption using Node WebCrypto (crypto.webcrypto.subtle)
 * and removes temporary unencrypted cache + legacy plaintext files from public/.
 */

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const FRONTEND_DIR = path.resolve(__dirname, '..');
const REPO_DIR = path.resolve(FRONTEND_DIR, '..');
const PUBLIC_DIR = path.join(FRONTEND_DIR, 'public');
const VAULT_DIR = path.join(PUBLIC_DIR, 'vault');
const CACHE_DIR = path.join(__dirname, '.cache');
const PASS_FILE = path.join(REPO_DIR, '.vault-passphrase');

const ITERATIONS = 210_000;

function loadOrCreatePassphrase() {
  if (fs.existsSync(PASS_FILE)) {
    const p = fs.readFileSync(PASS_FILE, 'utf8').trim();
    if (p.length >= 6) return p;
  }
  const envPass = (process.env.FEICHU_VAULT_PASS || '').trim();
  if (envPass.length >= 6) {
    fs.writeFileSync(PASS_FILE, `${envPass}\n`, 'utf8');
    return envPass;
  }
  throw new Error(
    `Missing vault passphrase: create gitignored ${PASS_FILE} or set FEICHU_VAULT_PASS (>= 6 chars).`,
  );
}

function encryptBuffer(keyBuf, plainBuf) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', keyBuf, iv);
  const enc = Buffer.concat([cipher.update(plainBuf), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, enc, tag]);
}

function encryptFileTo(keyBuf, srcPath, destEncPath) {
  fs.mkdirSync(path.dirname(destEncPath), { recursive: true });
  const raw = fs.readFileSync(srcPath);
  const out = encryptBuffer(keyBuf, raw);
  fs.writeFileSync(destEncPath, out);
  return out.byteLength;
}

function encryptJsonTo(keyBuf, obj, destEncPath) {
  fs.mkdirSync(path.dirname(destEncPath), { recursive: true });
  const raw = Buffer.from(JSON.stringify(obj), 'utf8');
  const out = encryptBuffer(keyBuf, raw);
  fs.writeFileSync(destEncPath, out);
  return out.byteLength;
}

async function bundleTsExport(entryTsRel, outMjsPath) {
  const esbuildBin = path.join(
    FRONTEND_DIR,
    'node_modules',
    '.bin',
    process.platform === 'win32' ? 'esbuild.cmd' : 'esbuild',
  );
  const entryAbs = path.join(FRONTEND_DIR, entryTsRel);
  execFileSync(
    esbuildBin,
    [entryAbs, '--bundle', '--format=esm', `--outfile=${outMjsPath}`],
    { stdio: 'pipe', shell: process.platform === 'win32' },
  );
  return import(pathToFileURL(outMjsPath).href);
}

async function verifyWebCryptoDecrypt(passphrase, header, encBytes) {
  const subtle = crypto.webcrypto.subtle;
  const enc = new TextEncoder();
  const salt = Buffer.from(header.saltB64, 'base64');
  const baseKey = await subtle.importKey('raw', enc.encode(passphrase), 'PBKDF2', false, ['deriveKey']);
  const aesKey = await subtle.deriveKey(
    { name: 'PBKDF2', salt, iterations: header.iterations, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
  const checkRaw = Buffer.from(header.checkB64, 'base64');
  const checkPlain = await subtle.decrypt({ name: 'AES-GCM', iv: checkRaw.subarray(0, 12) }, aesKey, checkRaw.subarray(12));
  const checkObj = JSON.parse(new TextDecoder().decode(checkPlain));
  if (!checkObj.ok || checkObj.app !== 'feichu-study-studio') {
    throw new Error('Header check token failed verification');
  }
  const plainBuf = await subtle.decrypt({ name: 'AES-GCM', iv: encBytes.subarray(0, 12) }, aesKey, encBytes.subarray(12));
  return JSON.parse(new TextDecoder().decode(plainBuf));
}

async function main() {
  if (!fs.existsSync(path.join(CACHE_DIR, 'study-bundle.json'))) {
    throw new Error('Missing .cache/study-bundle.json — run build_feichu_vault.py first.');
  }

  const passphrase = loadOrCreatePassphrase();
  const salt = crypto.randomBytes(16);
  const keyBuf = crypto.pbkdf2Sync(passphrase, salt, ITERATIONS, 32, 'sha256');

  // 1. Load legacy QA JSONs & TypeScript data modules BEFORE cleaning public/
  const readJsonSafe = (p) => (fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, 'utf8')) : {});
  const qaSeedDir = path.join(REPO_DIR, 'local_private_sources', 'qa_seed');
  fs.mkdirSync(qaSeedDir, { recursive: true });

  const legacyPublicJsons = [
    'demo-summary.json',
    'microsoft-forks-bundle.json',
    'edge-benchmark-evidence.json',
    'two-minute-soak-report.json',
    'w2-fault-audit-summary.json',
  ];

  // Snapshot legacy public JSONs to gitignored local_private_sources/qa_seed so future re-encrypts work!
  for (const fname of legacyPublicJsons) {
    const pubPath = path.join(PUBLIC_DIR, fname);
    const seedPath = path.join(qaSeedDir, fname);
    if (fs.existsSync(pubPath)) {
      fs.copyFileSync(pubPath, seedPath);
    }
  }
  const pubSlidesDir = path.join(PUBLIC_DIR, 'slides');
  const seedSlidesDir = path.join(qaSeedDir, 'slides');
  if (fs.existsSync(pubSlidesDir)) {
    fs.mkdirSync(seedSlidesDir, { recursive: true });
    for (const f of fs.readdirSync(pubSlidesDir)) {
      if (f.endsWith('.jpg') || f.endsWith('.png')) {
        fs.copyFileSync(path.join(pubSlidesDir, f), path.join(seedSlidesDir, f));
      }
    }
  }

  const mentorMod = await bundleTsExport('src/data/mentorCheckinData.ts', path.join(CACHE_DIR, 'mentor.mjs'));
  const reportMod = await bundleTsExport('src/data/reportReferenceData.ts', path.join(CACHE_DIR, 'report.mjs'));

  const remappedSlides = (reportMod.REPORT_SLIDES || []).map((s) => ({
    ...s,
    imagePath: typeof s.imagePath === 'string'
      ? `vault/slides/${path.basename(s.imagePath)}.enc`
      : s.imagePath,
  }));

  const qaBundle = {
    studioDataset: readJsonSafe(path.join(qaSeedDir, 'demo-summary.json')),
    forksBundle: readJsonSafe(path.join(qaSeedDir, 'microsoft-forks-bundle.json')),
    edgeBenchmark: readJsonSafe(path.join(qaSeedDir, 'edge-benchmark-evidence.json')),
    soakReport: readJsonSafe(path.join(qaSeedDir, 'two-minute-soak-report.json')),
    w2FaultSummary: readJsonSafe(path.join(qaSeedDir, 'w2-fault-audit-summary.json')),
    mentorCheckinReport: mentorMod.MENTOR_CHECKIN_REPORT,
    w2PlainDescriptions: mentorMod.W2_CASE_PLAIN_DESCRIPTIONS,
    reportSlides: remappedSlides,
    glossaryTerms: reportMod.GLOSSARY_TERMS || [],
    dataProvenanceTable: reportMod.DATA_PROVENANCE_TABLE || [],
    allSlideQas: reportMod.ALL_SLIDE_QAS || [],
  };

  // 2. Recreate public/vault/ cleanly
  if (fs.existsSync(VAULT_DIR)) {
    fs.rmSync(VAULT_DIR, { recursive: true, force: true });
  }
  fs.mkdirSync(path.join(VAULT_DIR, 'mindmaps'), { recursive: true });
  fs.mkdirSync(path.join(VAULT_DIR, 'files'), { recursive: true });
  fs.mkdirSync(path.join(VAULT_DIR, 'slides'), { recursive: true });

  const studyObj = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, 'study-bundle.json'), 'utf8'));
  const corpusObj = JSON.parse(fs.readFileSync(path.join(CACHE_DIR, 'corpus-bundle.json'), 'utf8'));

  let totalVaultBytes = 0;
  totalVaultBytes += encryptJsonTo(keyBuf, studyObj, path.join(VAULT_DIR, 'study-bundle.enc'));
  totalVaultBytes += encryptJsonTo(keyBuf, corpusObj, path.join(VAULT_DIR, 'corpus-bundle.enc'));
  totalVaultBytes += encryptJsonTo(keyBuf, qaBundle, path.join(VAULT_DIR, 'qa-bundle.enc'));

  // 3. Encrypt 6 MindMap SVGs
  const mmStageDir = path.join(CACHE_DIR, 'mindmaps');
  let mmCount = 0;
  for (const f of fs.readdirSync(mmStageDir)) {
    if (f.endsWith('.svg')) {
      totalVaultBytes += encryptFileTo(keyBuf, path.join(mmStageDir, f), path.join(VAULT_DIR, 'mindmaps', `${f}.enc`));
      mmCount += 1;
    }
  }

  // 4. Encrypt all original archive files
  const filesStageDir = path.join(CACHE_DIR, 'files');
  let fileCount = 0;
  for (const f of fs.readdirSync(filesStageDir)) {
    totalVaultBytes += encryptFileTo(keyBuf, path.join(filesStageDir, f), path.join(VAULT_DIR, 'files', `${f}.enc`));
    fileCount += 1;
  }

  // 5. Encrypt all 10 PPT slide JPGs
  let slideCount = 0;
  if (fs.existsSync(seedSlidesDir)) {
    for (const f of fs.readdirSync(seedSlidesDir)) {
      if (f.endsWith('.jpg') || f.endsWith('.png')) {
        totalVaultBytes += encryptFileTo(keyBuf, path.join(seedSlidesDir, f), path.join(VAULT_DIR, 'slides', `${f}.enc`));
        slideCount += 1;
      }
    }
  }

  // 6. Write vault/header.json (contains ONLY salt + encrypted check token + counts — zero plaintext data!)
  const checkToken = encryptBuffer(
    keyBuf,
    Buffer.from(JSON.stringify({ ok: true, app: 'feichu-study-studio', v: 2 }), 'utf8'),
  );
  const chatCount = Array.isArray(studyObj?.materialsManifest?.files)
    ? studyObj.materialsManifest.files.filter((f) => f.category === '本地聊天记录').length
    : 6;
  const header = {
    version: 2,
    kdf: 'PBKDF2-SHA256',
    iterations: ITERATIONS,
    saltB64: salt.toString('base64'),
    checkB64: checkToken.toString('base64'),
    builtAt: new Date().toISOString(),
    docCount: fileCount,
    chatCount,
  };
  fs.writeFileSync(path.join(VAULT_DIR, 'header.json'), JSON.stringify(header, null, 2), 'utf8');

  // 7. Verify round-trip decryption via genuine Web Crypto API!
  const encStudyBytes = fs.readFileSync(path.join(VAULT_DIR, 'study-bundle.enc'));
  const roundTrip = await verifyWebCryptoDecrypt(passphrase, header, encStudyBytes);
  if (!roundTrip?.studyIndex?.chapters || roundTrip.studyIndex.chapters.length !== 6) {
    throw new Error('Round-trip WebCrypto check failed on study-bundle.enc');
  }
  const encQaBytes = fs.readFileSync(path.join(VAULT_DIR, 'qa-bundle.enc'));
  const roundTripQa = await verifyWebCryptoDecrypt(passphrase, header, encQaBytes);
  if (!roundTripQa?.reportSlides || roundTripQa.reportSlides.length < 10) {
    throw new Error('Round-trip WebCrypto check failed on qa-bundle.enc');
  }

  // 8. Remove old plaintext JSONs & slides from public/ so gh-pages serves ZERO plaintext private files!
  for (const fname of legacyPublicJsons) {
    const p = path.join(PUBLIC_DIR, fname);
    if (fs.existsSync(p)) fs.rmSync(p, { force: true });
  }
  if (fs.existsSync(pubSlidesDir)) {
    fs.rmSync(pubSlidesDir, { recursive: true, force: true });
  }

  // 9. Remove unencrypted staging cache
  fs.rmSync(CACHE_DIR, { recursive: true, force: true });

  console.log('[OK] Encrypted vault built and WebCrypto-verified!');
  console.log(`     Vault dir: ${VAULT_DIR}`);
  console.log(`     MindMaps: ${mmCount}, Archive files: ${fileCount}, Slides: ${slideCount}`);
  console.log(`     Total encrypted vault size: ${(totalVaultBytes / (1024 * 1024)).toFixed(2)} MB`);
  console.log(`     Passphrase saved locally (gitignored) in: ${PASS_FILE}`);
}

main().catch((err) => {
  console.error('[ERR]', err);
  process.exit(1);
});
