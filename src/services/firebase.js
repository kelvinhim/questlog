/**
 * Firebase Auth + Firestore Sync Service (UID-isolated under users/{uid}/questlog/*).
 * Includes resilient Firebase Config JSON parsing and encrypted vault document I/O.
 */

import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore, doc, getDoc, setDoc } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import {
  getAuth,
  GoogleAuthProvider,
  browserLocalPersistence,
  setPersistence,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  onAuthStateChanged,
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

import { recordDiag, setServiceHealth } from "./diagnostics.js";

const PENDING_REDIRECT_KEY = "ql_pending_redirect_auth";

let db = null;
let auth = null;
let currentUser = null;
let unsubscribeAuth = null;
let onUserChangeHandler = null;
let lastDispatchedUid = undefined;

/**
 * Built-in public Firebase Web Client Config for QuestLog (`questlog-7836f`).
 * Data access is strictly gated by Firebase Google Auth + UID-isolated Firestore Rules
 * (`users/{uid}/questlog/*`) and Authorized Domains. Private Todoist/Gemini keys are NEVER
 * stored in GitHub — they live exclusively in the user's AES-256-GCM encrypted Firestore Vault.
 */
export const DEFAULT_FIREBASE_CONFIG = {
  apiKey: "AIzaSyCxjFvx2Wls-zaJ6vLlggTR8M1jIS4JeqM",
  authDomain: "questlog-7836f.firebaseapp.com",
  projectId: "questlog-7836f",
  storageBucket: "questlog-7836f.firebasestorage.app",
  messagingSenderId: "613929886315",
  appId: "1:613929886315:web:8d8101f660d66b9302472e",
  measurementId: "G-L3BLNFKW4M",
};

export function hasDefaultFirebaseConfig() {
  return Boolean(DEFAULT_FIREBASE_CONFIG?.apiKey && DEFAULT_FIREBASE_CONFIG?.projectId);
}

export function isIOSStandalonePWA() {
  if (typeof window === "undefined") return false;
  const ua = window.navigator?.userAgent || "";
  const isIOS = /iPhone|iPad|iPod/i.test(ua);
  const standalone =
    window.navigator?.standalone === true ||
    window.matchMedia?.("(display-mode: standalone)").matches === true;
  return isIOS && standalone;
}

/**
 * Tolerantly parses Firebase config even if pasted as `const firebaseConfig = { apiKey: "..." };`
 */
export function parseFirebaseConfig(raw) {
  if (!raw) return null;
  if (typeof raw === "object") return raw;
  let text = String(raw).trim();
  if (!text) return null;

  // Strip JS assignment wrapper if pasted directly from Firebase Console
  text = text.replace(/^(?:export\s+)?(?:const|let|var)\s+\w+\s*=\s*/i, "");
  text = text.replace(/;\s*$/, "").trim();

  try {
    return JSON.parse(text);
  } catch {
    // Try quoting unquoted JS object keys and converting single quotes to double quotes
    const normalized = text
      .replace(/([{,]\s*)([A-Za-z0-9_]+)\s*:/g, '$1"$2":')
      .replace(/'([^'\\]*(\\.[^'\\]*)*)'/g, '"$1"')
      .replace(/,\s*([}\]])/g, "$1");
    return JSON.parse(normalized);
  }
}

export function getFirebaseStatus() {
  return {
    initialized: Boolean(db && auth),
    user: currentUser,
  };
}

async function dispatchUserChange(user) {
  const nextUid = user ? user.uid : null;
  currentUser = user || null;
  if (user) {
    setServiceHealth("firebase", "ok", `已登入 ${user.email || user.displayName || user.uid.slice(0, 8)}`);
  } else {
    setServiceHealth("firebase", "warn", "未登入 Google");
  }
  if (lastDispatchedUid === nextUid) return;
  lastDispatchedUid = nextUid;
  await onUserChangeHandler?.(currentUser);
}

function clearPendingRedirectFlag() {
  try {
    sessionStorage.removeItem(PENDING_REDIRECT_KEY);
  } catch {
    // ignore storage errors
  }
}

function hasPendingRedirectFlag() {
  try {
    const ts = Number(sessionStorage.getItem(PENDING_REDIRECT_KEY) || 0);
    return ts > 0 && Date.now() - ts < 10 * 60 * 1000;
  } catch {
    return false;
  }
}

export async function initFirebaseService(rawConfig, onUserChange) {
  onUserChangeHandler = onUserChange || null;
  lastDispatchedUid = undefined;

  const effectiveRaw = rawConfig && String(rawConfig).trim() ? rawConfig : DEFAULT_FIREBASE_CONFIG;
  if (!effectiveRaw) {
    setServiceHealth("firebase", "idle", "未設定（本機模式）");
    await dispatchUserChange(null);
    return false;
  }

  const t0 = performance.now();
  try {
    const fbCfg = parseFirebaseConfig(effectiveRaw);
    if (!fbCfg?.apiKey || !fbCfg?.projectId) {
      throw new Error("缺少 apiKey 或 projectId 欄位。");
    }

    const app = getApps().length ? getApps()[0] : initializeApp(fbCfg);
    db = getFirestore(app);
    auth = getAuth(app);

    // Use localStorage persistence so iOS Safari / Standalone PWA sessions survive cleanly without IndexedDB stalls
    setPersistence(auth, browserLocalPersistence).catch((err) => {
      recordDiag({
        source: "Firebase · Persistence",
        ok: false,
        summary: `設定本機登入保存失敗：${err.code || err.message}`,
      });
    });

    const ms = Math.round(performance.now() - t0);
    recordDiag({
      source: "Firebase · Init",
      ok: true,
      ms,
      summary: `已連接專案 ${fbCfg.projectId}${isIOSStandalonePWA() ? " (iOS PWA · 彈窗登入模式)" : ""}`,
    });
    setServiceHealth("firebase", "warn", `已初始化 (${fbCfg.projectId}) · 等待登入`);

    // Consume any pending redirect auth result (only if user explicitly used fallback redirect)
    const hadPendingRedirect = hasPendingRedirectFlag();
    getRedirectResult(auth)
      .then(async (res) => {
        clearPendingRedirectFlag();
        if (res?.user) {
          recordDiag({
            source: "Firebase · Redirect Auth",
            ok: true,
            summary: `跳轉登入完成 (${res.user.email || res.user.uid.slice(0, 8)})`,
          });
          await dispatchUserChange(res.user);
        } else if (hadPendingRedirect && !auth.currentUser) {
          recordDiag({
            source: "Firebase · Redirect Auth",
            ok: false,
            summary:
              "Safari 跨網域私隱保護 (ITP) 攔截咗跳轉登入結果，請改按「使用 Google 帳號登入」（彈窗模式）。",
          });
        }
      })
      .catch((err) => {
        clearPendingRedirectFlag();
        recordDiag({
          source: "Firebase · Redirect Auth",
          ok: false,
          summary: `${err.code || "redirect_err"}: ${err.message}`,
        });
      });

    if (unsubscribeAuth) unsubscribeAuth();
    unsubscribeAuth = onAuthStateChanged(auth, async (user) => {
      await dispatchUserChange(user);
    });
    return true;
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    setServiceHealth("firebase", "err", err.message);
    recordDiag({
      source: "Firebase · Config",
      ok: false,
      ms,
      summary: `Config 解析失敗：${err.message}`,
    });
    throw err;
  }
}

export async function toggleGoogleAuth({ preferRedirect = false } = {}) {
  if (!auth) {
    throw new Error("請先喺「系統設定」貼入 Firebase Config。");
  }
  const t0 = performance.now();
  if (currentUser) {
    await signOut(auth);
    await dispatchUserChange(null);
    recordDiag({
      source: "Firebase · Auth",
      ok: true,
      ms: Math.round(performance.now() - t0),
      summary: "已登出 Google 帳號",
    });
    return { signedIn: false };
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  // Only use redirect when explicitly requested.
  // On GitHub Pages (*.github.io) with firebaseapp.com authDomain, Apple Safari ITP blocks
  // third-party redirect storage — Firebase officially recommends signInWithPopup() instead!
  if (preferRedirect) {
    try {
      sessionStorage.setItem(PENDING_REDIRECT_KEY, String(Date.now()));
    } catch {
      // ignore storage errors
    }
    recordDiag({
      source: "Firebase · Auth",
      ok: true,
      summary: "正在嘗試備用跳轉登入（如 Safari ITP 清除狀態，請改用彈窗登入）...",
    });
    await signInWithRedirect(auth, provider);
    return { redirecting: true };
  }

  try {
    // MUST remain the very first await so iOS Safari / Standalone PWA honors the user click gesture!
    const res = await signInWithPopup(auth, provider);
    recordDiag({
      source: "Firebase · Auth",
      ok: true,
      ms: Math.round(performance.now() - t0),
      summary: `Google 彈窗登入成功 (${res.user.email || res.user.uid.slice(0, 8)})`,
    });
    await dispatchUserChange(res.user);
    return { signedIn: true, user: res.user };
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    if (err.code === "auth/popup-closed-by-user" || err.code === "auth/cancelled-popup-request") {
      recordDiag({
        source: "Firebase · Auth",
        ok: true,
        ms,
        summary: "用戶已關閉或取消 Google 登入視窗",
      });
      return { cancelled: true };
    }
    if (err.code === "auth/popup-blocked") {
      const msg =
        "Google 登入彈窗被 Safari 阻擋：請喺 iPhone「設定」→「Safari」暫時關閉「阻擋彈出式視窗」，或點擊「允許」彈窗後再按登入。（GitHub Pages 跨網域下必須用彈窗登入，跳轉模式會被 Safari ITP 清除登入狀態）";
      recordDiag({
        source: "Firebase · Auth",
        ok: false,
        ms,
        summary: msg,
      });
      throw new Error(msg);
    }
    if (err.code === "auth/unauthorized-domain") {
      const host = typeof window !== "undefined" ? window.location.hostname : "此網域";
      const msg = `Firebase 未授權網域「${host}」：請到 Firebase Console → Authentication → Settings → Authorized domains 加入 ${host}。`;
      recordDiag({
        source: "Firebase · Auth",
        ok: false,
        ms,
        summary: msg,
      });
      throw new Error(msg);
    }
    const msg = `${err.code || "auth_error"}: ${err.message}`;
    recordDiag({
      source: "Firebase · Auth",
      ok: false,
      ms,
      summary: msg,
    });
    throw new Error(`Google 登入失敗：${msg}`);
  }
}

function getDocRef(docName) {
  if (!db || !currentUser) return null;
  return doc(db, "users", currentUser.uid, "questlog", docName);
}

export async function loadMainStateFromCloud() {
  const ref = getDocRef("main");
  if (!ref) return null;
  const t0 = performance.now();
  try {
    const snap = await getDoc(ref);
    const ms = Math.round(performance.now() - t0);
    if (snap.exists()) {
      recordDiag({
        source: "Firestore · Read",
        ok: true,
        ms,
        summary: "已載入個人雲端存檔",
      });
      return { exists: true, data: snap.data() };
    }
    recordDiag({
      source: "Firestore · Read",
      ok: true,
      ms,
      summary: "首次登入，準備建立雲端存檔",
    });
    return { exists: false, data: null };
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    const msg = `${err.code || "firestore_error"}: ${err.message}`;
    setServiceHealth("firebase", "err", msg);
    recordDiag({
      source: "Firestore · Read",
      ok: false,
      ms,
      summary: msg,
    });
    throw new Error(`Firestore 讀取失敗：${msg}`);
  }
}

export async function saveMainStateToCloud(stateObj) {
  const ref = getDocRef("main");
  if (!ref) return false;
  const t0 = performance.now();
  try {
    await setDoc(ref, stateObj);
    const ms = Math.round(performance.now() - t0);
    recordDiag({
      source: "Firestore · Write",
      ok: true,
      ms,
      summary: "個人存檔已同步上雲端",
    });
    return true;
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    const msg = `${err.code || "firestore_error"}: ${err.message}`;
    setServiceHealth("firebase", "err", msg);
    recordDiag({
      source: "Firestore · Write",
      ok: false,
      ms,
      summary: msg,
    });
    throw new Error(`Firestore 同步失敗：${msg}`);
  }
}

export async function saveVaultEnvelopeToCloud(envelope) {
  const ref = getDocRef("vault");
  if (!ref) {
    throw new Error("請先登入 Google 帳號先可以同步加密保險庫。");
  }
  const t0 = performance.now();
  try {
    await setDoc(ref, envelope);
    const ms = Math.round(performance.now() - t0);
    recordDiag({
      source: "Vault · Upload",
      ok: true,
      ms,
      summary: "已以 AES-256-GCM 加密上傳個人保險庫",
    });
    setServiceHealth("vault", "ok", "已加密同步至 Firestore");
    return true;
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    const msg = `${err.code || "vault_error"}: ${err.message}`;
    setServiceHealth("vault", "err", msg);
    recordDiag({
      source: "Vault · Upload",
      ok: false,
      ms,
      summary: msg,
    });
    throw new Error(`保險庫上傳失敗：${msg}`);
  }
}

export async function loadVaultEnvelopeFromCloud() {
  const ref = getDocRef("vault");
  if (!ref) {
    throw new Error("請先登入 Google 帳號先可以讀取加密保險庫。");
  }
  const t0 = performance.now();
  try {
    const snap = await getDoc(ref);
    const ms = Math.round(performance.now() - t0);
    if (!snap.exists()) {
      recordDiag({
        source: "Vault · Fetch",
        ok: true,
        ms,
        summary: "雲端暫未建立保險庫",
      });
      return null;
    }
    recordDiag({
      source: "Vault · Fetch",
      ok: true,
      ms,
      summary: "已讀取雲端加密保險庫密文",
    });
    return snap.data();
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    const msg = `${err.code || "vault_error"}: ${err.message}`;
    setServiceHealth("vault", "err", msg);
    recordDiag({
      source: "Vault · Fetch",
      ok: false,
      ms,
      summary: msg,
    });
    throw new Error(`保險庫讀取失敗：${msg}`);
  }
}

/**
 * Automatic UID-isolated Private Config Sync (`users/{uid}/questlog/config`).
 * Protected by Firestore Rules (`request.auth != null && request.auth.uid == userId`),
 * preventing iOS Safari/PWA localStorage eviction or Safari-vs-PWA isolation from losing API keys.
 */
export async function saveCloudConfig(configObj) {
  const ref = getDocRef("config");
  if (!ref) return false;
  const t0 = performance.now();
  try {
    const payload = {
      ...configObj,
      updatedAt: new Date().toISOString(),
    };
    await setDoc(ref, payload, { merge: true });
    const ms = Math.round(performance.now() - t0);
    recordDiag({
      source: "Cloud Config · Save",
      ok: true,
      ms,
      summary: "API 與橋接設定已自動備份至個人 Google 雲端",
    });
    return true;
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    recordDiag({
      source: "Cloud Config · Save",
      ok: false,
      ms,
      summary: `雲端設定備份失敗：${err.code || err.message}`,
    });
    return false;
  }
}

export async function loadCloudConfig() {
  const ref = getDocRef("config");
  if (!ref) return null;
  const t0 = performance.now();
  try {
    const snap = await getDoc(ref);
    const ms = Math.round(performance.now() - t0);
    if (!snap.exists()) {
      return null;
    }
    recordDiag({
      source: "Cloud Config · Load",
      ok: true,
      ms,
      summary: "已從個人 Google 雲端讀取備份設定",
    });
    return snap.data();
  } catch (err) {
    const ms = Math.round(performance.now() - t0);
    recordDiag({
      source: "Cloud Config · Load",
      ok: false,
      ms,
      summary: `雲端設定讀取失敗：${err.code || err.message}`,
    });
    return null;
  }
}
