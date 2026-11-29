import test from "node:test";
import assert from "node:assert/strict";

const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
};

const { loadState, saveState } = await import("../js/store.js");

test("saveState/loadState : aller-retour via localStorage", async () => {
  const state = {
    slots: { "lundi-midi": { recipeId: "poulet-roti", servings: 4 } },
    checked: { "sel|g": true },
  };
  saveState(state);
  const loaded = await loadState();
  assert.deepEqual(loaded.slots, state.slots);
  assert.deepEqual(loaded.checked, state.checked);
  assert.equal(loaded.view, "planning");
});

test("loadState sans stockage retourne un état vide propre", async () => {
  mem.clear();
  const loaded = await loadState();
  assert.deepEqual(loaded, { view: "planning", slots: {}, checked: {} });
});

test("saveState ne lève pas si localStorage est indisponible", () => {
  const old = globalThis.localStorage;
  globalThis.localStorage = {
    getItem: () => null,
    setItem: () => {
      throw new Error("quota dépassé");
    },
  };
  assert.doesNotThrow(() =>
    saveState({ slots: { a: 1 }, checked: {} })
  );
  globalThis.localStorage = old;
});
