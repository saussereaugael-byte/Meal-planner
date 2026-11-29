import { RECIPES } from "./data/recipes.js";
import {
  buildShoppingList,
  formatQty,
  toBaseQty,
  itemKey,
  listToText,
} from "./shopping.js";
import { loadState, saveState } from "./store.js";

const DAYS = [
  { id: "lundi", label: "Lundi" },
  { id: "mardi", label: "Mardi" },
  { id: "mercredi", label: "Mercredi" },
  { id: "jeudi", label: "Jeudi" },
  { id: "vendredi", label: "Vendredi" },
  { id: "samedi", label: "Samedi" },
  { id: "dimanche", label: "Dimanche" },
];
const SLOTS = [
  { id: "midi", label: "Midi" },
  { id: "soir", label: "Soir" },
];
const slotKey = (d, s) => `${d}-${s}`;
const recipesById = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
const CATEGORIES = ["Toutes", ...new Set(RECIPES.map((r) => r.category))];

let state = { view: "planning", slots: {}, checked: {} };
let picker = null;

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[c]);

function persist() {
  saveState(state);
}

function selectedSlots() {
  return Object.entries(state.slots)
    .filter(([, v]) => v && v.recipeId)
    .map(([key, v]) => ({ key, ...v }));
}

function currentGroups() {
  return buildShoppingList(selectedSlots(), recipesById);
}

function counts() {
  const groups = currentGroups();
  let total = 0;
  let done = 0;
  for (const g of groups) {
    for (const i of g.items) {
      total++;
      if (state.checked[itemKey(i.name, i.base)]) done++;
    }
  }
  return { groups, total, done };
}

/* ---------- Rendu ---------- */

function render() {
  renderHeader();
  renderNav();
  renderView();
  renderSheet();
}

function renderHeader() {
  const n = selectedSlots().length;
  $("#week-summary").textContent =
    n === 0
      ? "Choisissez vos plats pour la semaine"
      : `${n} repas prévu${n > 1 ? "s" : ""} cette semaine`;
}

function renderNav() {
  $$(".nav-btn").forEach((b) =>
    b.classList.toggle("active", b.dataset.view === state.view)
  );
  const { total, done } = counts();
  const badge = $("#cart-badge");
  if (total > 0) {
    badge.hidden = false;
    badge.textContent = `${done}/${total}`;
  } else {
    badge.hidden = true;
  }
}

function renderView() {
  $("#view-planning").hidden = state.view !== "planning";
  $("#view-shopping").hidden = state.view !== "shopping";
  if (state.view === "planning") renderPlanning();
  else renderShopping();
}

function renderPlanning() {
  const root = $("#view-planning");
  const daysHtml = DAYS.map((d) => {
    const slotsHtml = SLOTS.map((s) => {
      const k = slotKey(d.id, s.id);
      const sel = state.slots[k];
      const r = sel && recipesById[sel.recipeId];
      return `
        <div class="slot ${r ? "filled" : ""}" data-action="open-slot" data-day="${d.id}" data-slot="${s.id}" role="button" tabindex="0">
          <span class="slot-label">${s.label}</span>
          ${
            r
              ? `<span class="slot-dish">${esc(r.name)}<small>${sel.servings} pers.</small></span>
                 <span class="slot-clear" data-action="clear-slot" data-day="${d.id}" data-slot="${s.id}" aria-label="Retirer le plat">✕</span>`
              : `<span class="slot-dish empty">＋ Choisir un plat</span>`
          }
        </div>`;
    }).join("");
    return `<div class="day-card"><h2>${d.label}</h2>${slotsHtml}</div>`;
  }).join("");
  root.innerHTML = `
    <div class="week-actions">
      <button class="btn ghost" data-action="reset-week">↺ Réinitialiser la semaine</button>
    </div>
    ${daysHtml}`;
}

function renderShopping() {
  const root = $("#view-shopping");
  const { groups, total, done } = counts();
  if (groups.length === 0) {
    root.innerHTML = `
      <div class="empty">
        <p class="empty-emoji">🛒</p>
        <p>Aucun plat sélectionné pour le moment.<br>La liste de courses se construit automatiquement.</p>
        <button class="btn primary" data-action="nav" data-view="planning">Voir le planning</button>
      </div>`;
    return;
  }
  const pct = total ? Math.round((done / total) * 100) : 0;
  const groupsHtml = groups
    .map((g) => {
      const gDone = g.items.filter(
        (i) => state.checked[itemKey(i.name, i.base)]
      ).length;
      return `
      <section class="aisle">
        <h3>${esc(g.aisle)} <span class="aisle-count">${gDone}/${g.items.length}</span></h3>
        ${g.items
          .map((i) => {
            const k = itemKey(i.name, i.base);
            const checked = !!state.checked[k];
            return `
          <label class="item ${checked ? "checked" : ""}">
            <input type="checkbox" data-action="toggle-item" data-key="${esc(k)}" ${checked ? "checked" : ""}>
            <span class="item-name">${esc(i.name)}</span>
            <span class="item-qty">${esc(i.label)}</span>
          </label>`;
          })
          .join("")}
      </section>`;
    })
    .join("");
  root.innerHTML = `
    <div class="shopping-head">
      <div class="progress"><div class="progress-bar" style="width:${pct}%"></div></div>
      <p class="progress-label">${done}/${total} articles cochés</p>
      <div class="shopping-actions">
        <button class="btn primary" data-action="copy-list">📋 Copier la liste</button>
        <button class="btn ghost" data-action="uncheck-all">Tout décocher</button>
      </div>
    </div>
    ${groupsHtml}`;
}

/* ---------- Sélecteur de plat (bottom sheet) ---------- */

function openPicker(day, slot) {
  const sel = state.slots[slotKey(day, slot)];
  const current = sel && recipesById[sel.recipeId];
  picker = {
    day,
    slot,
    search: "",
    category: "Toutes",
    view: current ? "detail" : "list",
    recipeId: current ? current.id : null,
    servings: sel ? sel.servings : 4,
  };
  $("#sheet").hidden = false;
  $("#sheet-backdrop").hidden = false;
  document.body.classList.add("sheet-open");
  renderSheet();
}

function closePicker() {
  picker = null;
  $("#sheet").hidden = true;
  $("#sheet-backdrop").hidden = true;
  document.body.classList.remove("sheet-open");
}

function filteredRecipes() {
  const q = picker.search.trim().toLowerCase();
  return RECIPES.filter(
    (r) =>
      (picker.category === "Toutes" || r.category === picker.category) &&
      (!q ||
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q))
  );
}

function recipeListHtml(list) {
  if (list.length === 0) return `<p class="no-result">Aucun plat trouvé.</p>`;
  return list
    .map(
      (r) => `
    <button class="recipe-card" data-action="pick-recipe" data-id="${r.id}">
      <span class="recipe-name">${esc(r.name)}</span>
      <span class="recipe-meta">${esc(r.category)} · ⏱ ${r.time} min · ${r.servings} pers.</span>
    </button>`
    )
    .join("");
}

function sheetListHtml() {
  const chips = CATEGORIES.map(
    (c) =>
      `<button class="chip ${picker.category === c ? "active" : ""}" data-action="chip" data-cat="${esc(c)}">${esc(c)}</button>`
  ).join("");
  return `
    <input id="sheet-search" class="search" type="search" placeholder="Rechercher un plat…" value="${esc(picker.search)}">
    <div class="chips" id="chips">${chips}</div>
    <div class="recipe-list" id="recipe-list">${recipeListHtml(filteredRecipes())}</div>`;
}

function sheetDetailHtml() {
  const r = recipesById[picker.recipeId];
  const scale = picker.servings / r.servings;
  const ings = r.ingredients
    .map((i) => {
      const { qty, base } = toBaseQty(i.qty * scale, i.unit);
      return `<li><span>${esc(i.name)}</span><span class="ing-qty">${esc(formatQty(qty, base))}</span></li>`;
    })
    .join("");
  const already = !!state.slots[slotKey(picker.day, picker.slot)];
  const slotLabel = SLOTS.find((s) => s.id === picker.slot).label.toLowerCase();
  return `
    <div class="detail">
      <p class="detail-meta">${esc(r.category)} · ⏱ ${r.time} min · base ${r.servings} pers.</p>
      <div class="servings">
        <span>Portions :</span>
        <button class="step-btn" data-action="servings-minus" ${picker.servings <= 1 ? "disabled" : ""}>−</button>
        <strong>${picker.servings}</strong>
        <button class="step-btn" data-action="servings-plus" ${picker.servings >= 12 ? "disabled" : ""}>＋</button>
      </div>
      <h3>Ingrédients</h3>
      <ul class="ing-list">${ings}</ul>
      <div class="detail-actions">
        ${
          already
            ? `<button class="btn danger" data-action="clear-slot" data-day="${picker.day}" data-slot="${picker.slot}">Retirer du créneau</button>`
            : ""
        }
        <button class="btn primary" data-action="confirm-pick">${already ? "Mettre à jour" : `Ajouter au ${slotLabel}`}</button>
      </div>
    </div>`;
}

function renderSheet() {
  const sheet = $("#sheet");
  if (!picker) {
    sheet.hidden = true;
    $("#sheet-backdrop").hidden = true;
    document.body.classList.remove("sheet-open");
    return;
  }
  const dayLabel = DAYS.find((d) => d.id === picker.day).label;
  const slotLabel = SLOTS.find((s) => s.id === picker.slot).label;
  $("#sheet-back").hidden = picker.view !== "detail";
  $("#sheet-title").textContent =
    picker.view === "detail"
      ? recipesById[picker.recipeId].name
      : `${dayLabel} · ${slotLabel}`;
  $("#sheet-body").innerHTML =
    picker.view === "list" ? sheetListHtml() : sheetDetailHtml();
}

/* ---------- Divers ---------- */

let toastTimer;
function toast(msg) {
  const t = $("#toast");
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.hidden = true;
  }, 2200);
}

async function copyList() {
  const { groups } = counts();
  const text = listToText(groups, state.checked);
  try {
    await navigator.clipboard.writeText(text);
    toast("Liste copiée dans le presse-papiers ✅");
  } catch (e) {
    const ta = document.createElement("textarea");
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    document.execCommand("copy");
    ta.remove();
    toast("Liste copiée ✅");
  }
}

/* ---------- Événements ---------- */

document.addEventListener("click", (e) => {
  const el = e.target.closest("[data-action]");
  if (!el) return;
  const action = el.dataset.action;

  if (action === "clear-slot") {
    delete state.slots[slotKey(el.dataset.day, el.dataset.slot)];
    persist();
    if (picker) {
      picker.view = "list";
      picker.recipeId = null;
    }
    render();
    return;
  }

  switch (action) {
    case "sheet-close":
      closePicker();
      break;
    case "sheet-back":
      if (picker) {
        picker.view = "list";
        renderSheet();
      }
      break;
    case "nav":
      state.view = el.dataset.view;
      persist();
      render();
      window.scrollTo({ top: 0 });
      break;
    case "open-slot":
      openPicker(el.dataset.day, el.dataset.slot);
      break;
    case "reset-week":
      if (confirm("Effacer tous les plats de la semaine ?")) {
        state.slots = {};
        state.checked = {};
        persist();
        render();
      }
      break;
    case "pick-recipe": {
      const r = recipesById[el.dataset.id];
      picker.view = "detail";
      picker.recipeId = r.id;
      picker.servings = r.servings;
      renderSheet();
      $("#sheet-body").scrollTop = 0;
      break;
    }
    case "chip":
      picker.category = el.dataset.cat;
      renderSheet();
      break;
    case "servings-minus":
      picker.servings = Math.max(1, picker.servings - 1);
      renderSheet();
      break;
    case "servings-plus":
      picker.servings = Math.min(12, picker.servings + 1);
      renderSheet();
      break;
    case "confirm-pick":
      state.slots[slotKey(picker.day, picker.slot)] = {
        recipeId: picker.recipeId,
        servings: picker.servings,
      };
      persist();
      closePicker();
      render();
      break;
    case "toggle-item": {
      const key = el.dataset.key;
      if (state.checked[key]) delete state.checked[key];
      else state.checked[key] = true;
      persist();
      render();
      break;
    }
    case "uncheck-all":
      state.checked = {};
      persist();
      render();
      break;
    case "copy-list":
      copyList();
      break;
  }
});

document.addEventListener("input", (e) => {
  if (e.target.id === "sheet-search" && picker && picker.view === "list") {
    picker.search = e.target.value;
    $("#recipe-list").innerHTML = recipeListHtml(filteredRecipes());
  }
});

document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closePicker();
  if (e.key === "Enter" && e.target.classList && e.target.classList.contains("slot")) {
    openPicker(e.target.dataset.day, e.target.dataset.slot);
  }
});

$("#sheet-backdrop").addEventListener("click", closePicker);
window.addEventListener("pagehide", () => saveState(state));

if ("serviceWorker" in navigator && /^https?:$/.test(location.protocol)) {
  navigator.serviceWorker.register("sw.js");
}

loadState().then((s) => {
  state = s;
  render();
});
