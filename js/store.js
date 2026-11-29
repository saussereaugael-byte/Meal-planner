const KEY = "menu-de-la-semaine:v1";
const DB_NAME = "menu-de-la-semaine";
const STORE = "kv";

function readLocal() {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (e) {
    return null;
  }
}

function writeLocal(data) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    return true;
  } catch (e) {
    return false;
  }
}

function idbOpen() {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("indexedDB indisponible"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbRead() {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readonly");
    const req = tx.objectStore(STORE).get(KEY);
    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () => reject(req.error);
  });
}

async function idbWrite(data) {
  const db = await idbOpen();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE, "readwrite");
    tx.objectStore(STORE).put(data, KEY);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

const EMPTY = {
  view: "planning",
  slots: {},
  checked: {},
  customRecipes: {},
  apiKey: "",
  shoppingDay: "samedi",
};

export async function loadState() {
  const local = readLocal();
  if (local && local.slots) return { ...EMPTY, ...local };
  try {
    const idb = await idbRead();
    if (idb && idb.slots) return { ...EMPTY, ...idb };
  } catch (e) {
    /* IndexedDB indisponible : on repart à zéro */
  }
  return { ...EMPTY };
}

export function saveState(state) {
  const data = {
    slots: state.slots,
    checked: state.checked,
    customRecipes: state.customRecipes || {},
    apiKey: state.apiKey || "",
    shoppingDay: state.shoppingDay || "samedi",
  };
  writeLocal(data);
  idbWrite(data).catch(() => {});
}
