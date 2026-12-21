export interface VaultHeader {
  version: number;
  kdf: 'PBKDF2-SHA256';
  iterations: number;
  saltB64: string;
  checkB64: string;
  builtAt: string;
  docCount: number;
  chatCount: number;
}

const SAVED_PASS_KEY = 'feichu-study-vault-pass-v1';

let activeKey: CryptoKey | null = null;
let cachedHeader: VaultHeader | null = null;
const jsonCache = new Map<string, unknown>();
const textCache = new Map<string, string>();
const blobUrlCache = new Map<string, string>();

function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i += 1) {
    out[i] = bin.charCodeAt(i);
  }
  return out;
}

export async function loadVaultHeader(): Promise<VaultHeader> {
  if (cachedHeader) return cachedHeader;
  const base = import.meta.env.BASE_URL;
  const res = await fetch(`${base}vault/header.json`, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`无法读取加密库索引 (HTTP ${res.status})`);
  }
  cachedHeader = (await res.json()) as VaultHeader;
  return cachedHeader;
}

async function deriveKey(passphrase: string, salt: Uint8Array, iterations: number): Promise<CryptoKey> {
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    'raw',
    enc.encode(passphrase),
    'PBKDF2',
    false,
    ['deriveKey'],
  );
  return window.crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: salt as unknown as BufferSource,
      iterations,
      hash: 'SHA-256',
    },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['decrypt'],
  );
}

async function decryptBytes(key: CryptoKey, raw: Uint8Array): Promise<Uint8Array> {
  if (raw.byteLength < 29) {
    throw new Error('加密数据长度异常');
  }
  const iv = raw.slice(0, 12);
  const cipher = raw.slice(12);
  const plainBuf = await window.crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: iv as unknown as BufferSource },
    key,
    cipher as unknown as BufferSource,
  );
  return new Uint8Array(plainBuf);
}

export async function unlockVaultWithPassphrase(
  passphrase: string,
  rememberOnDevice: boolean,
): Promise<VaultHeader> {
  const header = await loadVaultHeader();
  const salt = b64ToBytes(header.saltB64);
  const candidateKey = await deriveKey(passphrase.trim(), salt, header.iterations);
  const checkRaw = b64ToBytes(header.checkB64);
  try {
    const plainBytes = await decryptBytes(candidateKey, checkRaw);
    const decoded = JSON.parse(new TextDecoder().decode(plainBytes)) as { ok?: boolean; app?: string };
    if (!decoded.ok || decoded.app !== 'feichu-study-studio') {
      throw new Error('校验标识不匹配');
    }
  } catch {
    throw new Error('登录口令不正确，请重新输入');
  }
  activeKey = candidateKey;
  try {
    if (rememberOnDevice) {
      window.localStorage.setItem(SAVED_PASS_KEY, passphrase.trim());
    } else {
      window.localStorage.removeItem(SAVED_PASS_KEY);
    }
  } catch {
    // ignore storage errors
  }
  return header;
}

export async function tryAutoUnlockVault(): Promise<VaultHeader | null> {
  try {
    const saved = window.localStorage.getItem(SAVED_PASS_KEY);
    if (!saved) return null;
    return await unlockVaultWithPassphrase(saved, true);
  } catch {
    try {
      window.localStorage.removeItem(SAVED_PASS_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

export function isVaultUnlocked(): boolean {
  return activeKey !== null;
}

export function lockVault(): void {
  activeKey = null;
  jsonCache.clear();
  textCache.clear();
  blobUrlCache.forEach((u) => {
    try {
      URL.revokeObjectURL(u);
    } catch {
      // ignore
    }
  });
  blobUrlCache.clear();
  try {
    window.localStorage.removeItem(SAVED_PASS_KEY);
  } catch {
    // ignore
  }
}

function resolveVaultUrl(vaultRelPath: string): string {
  const base = import.meta.env.BASE_URL;
  const clean = vaultRelPath.replace(/^\/+/, '');
  if (clean.startsWith('vault/')) return `${base}${clean}`;
  return `${base}vault/${clean}`;
}

export async function fetchEncryptedBytes(vaultRelPath: string): Promise<Uint8Array> {
  if (!activeKey) {
    throw new Error('私有学习库尚未解锁');
  }
  const url = resolveVaultUrl(vaultRelPath);
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`加密资源读取失败 (HTTP ${res.status}): ${vaultRelPath}`);
  }
  const buf = new Uint8Array(await res.arrayBuffer());
  return decryptBytes(activeKey, buf);
}

export async function fetchEncryptedJson<T>(vaultRelPath: string): Promise<T> {
  if (jsonCache.has(vaultRelPath)) {
    return jsonCache.get(vaultRelPath) as T;
  }
  const bytes = await fetchEncryptedBytes(vaultRelPath);
  const parsed = JSON.parse(new TextDecoder().decode(bytes)) as T;
  jsonCache.set(vaultRelPath, parsed);
  return parsed;
}

export async function fetchEncryptedText(vaultRelPath: string): Promise<string> {
  if (textCache.has(vaultRelPath)) {
    return textCache.get(vaultRelPath)!;
  }
  const bytes = await fetchEncryptedBytes(vaultRelPath);
  const text = new TextDecoder().decode(bytes);
  textCache.set(vaultRelPath, text);
  return text;
}

export async function fetchEncryptedBlobUrl(
  vaultRelPath: string,
  mimeType: string = 'application/octet-stream',
): Promise<string> {
  const key = `${vaultRelPath}::${mimeType}`;
  const existing = blobUrlCache.get(key);
  if (existing) return existing;
  const bytes = await fetchEncryptedBytes(vaultRelPath);
  const blob = new Blob([bytes as unknown as BlobPart], { type: mimeType });
  const blobUrl = URL.createObjectURL(blob);
  blobUrlCache.set(key, blobUrl);
  return blobUrl;
}

export function guessMimeType(fileNameOrExt: string): string {
  const low = fileNameOrExt.toLowerCase();
  if (low.endsWith('.pdf')) return 'application/pdf';
  if (low.endsWith('.jpg') || low.endsWith('.jpeg')) return 'image/jpeg';
  if (low.endsWith('.png')) return 'image/png';
  if (low.endsWith('.svg')) return 'image/svg+xml';
  if (low.endsWith('.txt') || low.endsWith('.md')) return 'text/plain; charset=utf-8';
  if (low.endsWith('.json')) return 'application/json; charset=utf-8';
  if (low.endsWith('.docx')) {
    return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  }
  if (low.endsWith('.pptx')) {
    return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
  }
  return 'application/octet-stream';
}

export async function triggerEncryptedDownload(
  vaultRelPath: string,
  downloadName: string,
): Promise<void> {
  const url = await fetchEncryptedBlobUrl(vaultRelPath, guessMimeType(downloadName));
  const a = document.createElement('a');
  a.href = url;
  a.download = downloadName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}
