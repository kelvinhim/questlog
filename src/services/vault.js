/**
 * Client-Side AES-GCM 256-bit Encrypted Personal Key Vault (Web Crypto API).
 *
 * Allows syncing Todoist / Gemini API keys safely across MacBook & iPhone Safari
 * via the user's UID-isolated Firestore document (`users/{uid}/questlog/vault`)
 * WITHOUT hardcoding any secrets in GitHub and WITHOUT deploying a Cloudflare Worker.
 */

const ITERATIONS = 150000;

function toBase64(bytes) {
  let binary = "";
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i += 1) {
    binary += String.fromCharCode(arr[i]);
  }
  return btoa(binary);
}

function fromBase64(b64) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function deriveKey(passphrase, saltBytes) {
  if (!window.crypto?.subtle) {
    throw new Error("此瀏覽器環境不支援 Web Crypto 加密（需使用 HTTPS 或 localhost）。");
  }
  const enc = new TextEncoder();
  const baseKey = await window.crypto.subtle.importKey(
    "raw",
    enc.encode(passphrase),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: saltBytes,
      iterations: ITERATIONS,
      hash: "SHA-256",
    },
    baseKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/** Encrypts a JSON-serializable secrets object into an opaque envelope */
export async function encryptSecrets(secretsObj, passphrase) {
  if (!passphrase || passphrase.length < 4) {
    throw new Error("保險庫密碼至少需要 4 個字元。");
  }
  const salt = window.crypto.getRandomValues(new Uint8Array(16));
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const key = await deriveKey(passphrase, salt);
  const plaintext = new TextEncoder().encode(JSON.stringify(secretsObj));
  const cipherBuffer = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    plaintext
  );
  return {
    v: 1,
    alg: "AES-256-GCM",
    kdf: "PBKDF2-SHA256",
    iter: ITERATIONS,
    salt: toBase64(salt),
    iv: toBase64(iv),
    ciphertext: toBase64(cipherBuffer),
    updatedAt: new Date().toISOString(),
  };
}

/** Decrypts an envelope back into the secrets object */
export async function decryptSecrets(envelope, passphrase) {
  if (!envelope?.ciphertext || !envelope?.iv || !envelope?.salt) {
    throw new Error("雲端保險庫格式無效或尚未建立。");
  }
  if (!passphrase) {
    throw new Error("請輸入保險庫密碼。");
  }
  try {
    const salt = fromBase64(envelope.salt);
    const iv = fromBase64(envelope.iv);
    const cipherBytes = fromBase64(envelope.ciphertext);
    const key = await deriveKey(passphrase, salt);
    const plainBuffer = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      cipherBytes
    );
    const jsonStr = new TextDecoder().decode(plainBuffer);
    return JSON.parse(jsonStr);
  } catch {
    throw new Error("解密失敗：保險庫密碼不正確，或資料已損毀。");
  }
}

const SYNC_PREFIX = "QLKEY1:";

/**
 * Encrypts all app connection settings (Firebase + Todoist + Gemini + preferences)
 * into a single portable AES-256-GCM string (`QLKEY1:...`) safe to store in Apple Notes / iCloud / Password Manager.
 */
export async function encodeSyncBundle(configObj, passphrase) {
  const envelope = await encryptSecrets(configObj, passphrase);
  const payload = JSON.stringify({
    s: envelope.salt,
    i: envelope.iv,
    c: envelope.ciphertext,
  });
  const bytes = new TextEncoder().encode(payload);
  return `${SYNC_PREFIX}${toBase64(bytes)}`;
}

/**
 * Decrypts a portable `QLKEY1:...` sync bundle back into the full settings object.
 */
export async function decodeSyncBundle(bundleText, passphrase) {
  const raw = String(bundleText || "").trim();
  if (!raw.startsWith(SYNC_PREFIX)) {
    throw new Error("同步碼格式不正確（應以 QLKEY1: 開頭）。");
  }
  let parsed;
  try {
    const bytes = fromBase64(raw.slice(SYNC_PREFIX.length).trim());
    parsed = JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new Error("同步碼內容損毀或不完整，請確認已完整複製。");
  }
  return decryptSecrets(
    {
      salt: parsed.s,
      iv: parsed.i,
      ciphertext: parsed.c,
    },
    passphrase
  );
}

