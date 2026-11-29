import { RECIPES } from "./data/recipes.js";
import { bestLocalDish, suggestIngredients } from "./data/ingredients.js";
import { recipeStepsWithMistral, suggestDishWithMistral, suggestWithMistral } from "./mistral.js";
import {
  AISLE_ORDER,
  COUNT_UNITS,
  buildShoppingList,
  formatQty,
  toBaseQty,
  itemKey,
  listToText,
} from "./shopping.js";
import { loadState, saveState } from "./store.js";
import { DAYS, DEFAULT_SHOPPING_DAY, orderDays } from "./days.js";

const SLOTS = [
  { id: "midi", label: "Midi" },
  { id: "soir", label: "Soir" },
];
const slotKey = (d, s) => `${d}-${s}`;

function shoppingDayId() {
  return DAYS.some((d) => d.id === state.shoppingDay)
    ? state.shoppingDay
    : DEFAULT_SHOPPING_DAY;
}

function shoppingDayLabel() {
  const d = DAYS.find((x) => x.id === shoppingDayId());
  return d ? d.label : "";
}

const UNIT_OPTIONS = ["g", "kg", "ml", "cl", "l", "c. à soupe", "c. à café", ...COUNT_UNITS];

function allRecipes() {
  return [...RECIPES, ...Object.values(state.customRecipes || {})];
}
function recipeById(id) {
  return RECIPES.find((r) => r.id === id) || (state.customRecipes || {})[id] || null;
}
function categories() {
  return ["Toutes", ...new Set(allRecipes().map((r) => r.category))];
}

let state = {
  view: "planning",
  slots: {},
  checked: {},
  customRecipes: {},
  apiKey: "",
  shoppingDay: DEFAULT_SHOPPING_DAY,
};
let picker = null;
let recipeSel = null;
const stepsCache = {};
let stepsLoading = false;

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
  return buildShoppingList(
    selectedSlots(),
    Object.fromEntries(allRecipes().map((r) => [r.id, r]))
  );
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
  $("#view-recipe").hidden = state.view !== "recipe";
  if (state.view === "planning") renderPlanning();
  else if (state.view === "shopping") renderShopping();
  else renderRecipe();
}

function slotLabels(key) {
  const [d, s] = key.split("-");
  const dayLabel = (DAYS.find((x) => x.id === d) || {}).label || d;
  const slotLabel = (SLOTS.find((x) => x.id === s) || {}).label || s;
  return `${dayLabel} · ${slotLabel}`;
}

function stepsHtml(key) {
  if (stepsLoading && recipeSel === key) return `<p class="hint">⏳ Génération des étapes par l'IA…</p>`;
  const steps = stepsCache[key];
  if (!steps || steps.length === 0)
    return `<p class="hint">Générez les étapes de préparation avec l'IA (clé API requise — indicateur API dans « Créer un plat personnalisé »).</p>`;
  return `<ol class="steps-list">${steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`;
}

async function runRecipeSteps() {
  if (!recipeSel || stepsLoading) return;
  const sel = state.slots[recipeSel];
  const r = sel && recipeById(sel.recipeId);
  if (!r) return;
  const key = recipeSel;
  if (stepsCache[key]) {
    render();
    return;
  }
  if (!state.apiKey) {
    toast("Ajoutez d'abord votre clé API (formulaire « Créer un plat personnalisé », indicateur API)");
    return;
  }
  stepsLoading = true;
  render();
  try {
    const ings = r.ingredients.map((i) => `${i.name} ${i.qty} ${i.unit}`);
    const steps = await recipeStepsWithMistral(r.name, ings, state.apiKey);
    if (steps.length > 0) {
      stepsCache[key] = steps;
      toast("✨ Étapes générées par Mistral");
    } else {
      toast("Aucune étape reçue de l'API");
    }
  } catch (e) {
    toast("API Mistral indisponible");
  }
  stepsLoading = false;
  render();
}

function renderRecipe() {
  const root = $("#view-recipe");
  const slots = selectedSlots();
  if (recipeSel && !state.slots[recipeSel]) recipeSel = null;

  if (recipeSel) {
    const sel = state.slots[recipeSel];
    const r = recipeById(sel.recipeId);
    if (r) {
      const scale = sel.servings / r.servings;
      const ings = r.ingredients
        .map((i) => {
          const { qty, base } = toBaseQty(i.qty * scale, i.unit);
          return `<li><span>${esc(i.name)}</span><span class="ing-qty">${esc(formatQty(qty, base))}</span></li>`;
        })
        .join("");
      root.innerHTML = `
        <div class="recipe-detail">
          <button type="button" class="btn ghost" data-action="recipe-back">← Recettes de la semaine</button>
          <h2>${esc(r.name)}</h2>
          <p class="detail-meta">${slotLabels(recipeSel)} · ${sel.servings} pers. · ⏱ ${r.time} min${r.custom ? " · Personnalisé" : ""}</p>
          <h3 class="ing-title">Ingrédients (${sel.servings} pers.)</h3>
          <ul class="ing-list">${ings}</ul>
          <div class="steps-head">
            <h3 class="ing-title">Préparation</h3>
            <button type="button" class="chip" data-action="recipe-steps">✨ Étapes IA</button>
          </div>
          ${stepsHtml(recipeSel)}
        </div>`;
      return;
    }
    recipeSel = null;
  }

  if (slots.length === 0) {
    root.innerHTML = `
      <div class="empty">
        <p class="empty-emoji">📖</p>
        <p>Aucun plat sélectionné pour le moment.</p>
        <button class="btn primary" data-action="nav" data-view="planning">Voir le planning</button>
      </div>`;
    return;
  }
  root.innerHTML = `
    <p class="hint" style="margin:6px 2px 10px">Plats de la semaine — touchez un plat pour afficher sa recette et ses étapes.</p>
    <div class="recipe-list">
    ${slots
      .map(({ key, recipeId, servings }) => {
        const r = recipeById(recipeId);
        if (!r) return "";
        return `<button type="button" class="recipe-card" data-action="open-recipe" data-key="${key}">
          <span class="recipe-name">${esc(r.name)}</span>
          <span class="recipe-meta">${slotLabels(key)} · ${servings} pers. · ⏱ ${r.time} min</span>
        </button>`;
      })
      .join("")}
    </div>`;
}

function renderPlanning() {
  const root = $("#view-planning");
  const daysHtml = orderDays(DAYS, shoppingDayId()).map((d) => {
    const slotsHtml = SLOTS.map((s) => {
      const k = slotKey(d.id, s.id);
      const sel = state.slots[k];
      const r = sel && recipeById(sel.recipeId);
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
  const dayOptions = DAYS.map(
    (d) =>
      `<option value="${d.id}" ${d.id === shoppingDayId() ? "selected" : ""}>${d.label}</option>`
  ).join("");
  root.innerHTML = `
    <div class="week-actions">
      <label class="shopping-day">
        <span>🛒 Courses le</span>
        <select data-action="set-shopping-day" aria-label="Jour des courses">${dayOptions}</select>
      </label>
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
      <p class="shopping-day-label">🛒 Courses le ${shoppingDayLabel().toLowerCase()}</p>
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
  const current = sel && recipeById(sel.recipeId);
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
  return allRecipes().filter(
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
  const chips = categories().map(
    (c) =>
      `<button class="chip ${picker.category === c ? "active" : ""}" data-action="chip" data-cat="${esc(c)}">${esc(c)}</button>`
  ).join("");
  return `
    <input id="sheet-search" class="search" type="search" placeholder="Rechercher un plat…" value="${esc(picker.search)}">
    <button type="button" class="btn primary create-btn" data-action="open-custom">＋ Créer un plat personnalisé</button>
    <div class="chips" id="chips">${chips}</div>
    <div class="recipe-list" id="recipe-list">${recipeListHtml(filteredRecipes())}</div>`;
}

function sheetDetailHtml() {
  const r = recipeById(picker.recipeId);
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
        ${r.custom ? `<button class="btn danger" data-action="delete-custom">Supprimer du catalogue</button>` : ""}
        <button class="btn primary" data-action="confirm-pick">${already ? "Mettre à jour" : `Ajouter au ${slotLabel}`}</button>
      </div>
    </div>`;
}

function unitOptions(sel) {
  return UNIT_OPTIONS.map(
    (u) => `<option value="${esc(u)}" ${u === sel ? "selected" : ""}>${esc(u)}</option>`
  ).join("");
}

function aisleOptions(sel) {
  return AISLE_ORDER.map(
    (a) => `<option value="${esc(a)}" ${a === sel ? "selected" : ""}>${esc(a)}</option>`
  ).join("");
}

function customIngsHtml() {
  const ings = picker.form.ingredients;
  if (ings.length === 0)
    return `<p class="hint">Aucun ingrédient — cliquez « ✨ Suggérer » ou ajoutez-les un par un.</p>`;
  return ings
    .map(
      (ing, i) => `
    <div class="ing-row">
      <input type="text" data-cf data-idx="${i}" data-field="name" placeholder="Ingrédient" value="${esc(ing.name)}" autocomplete="off">
      <input type="number" min="0" step="any" data-cf data-idx="${i}" data-field="qty" placeholder="Qté" value="${esc(ing.qty)}">
      <select data-cf data-idx="${i}" data-field="unit" aria-label="Unité">${unitOptions(ing.unit)}</select>
      <button type="button" class="icon-btn del-ing" data-action="del-ing" data-idx="${i}" aria-label="Supprimer la ligne">✕</button>
      <select class="ing-aisle" data-cf data-idx="${i}" data-field="aisle" aria-label="Rayon">${aisleOptions(ing.aisle)}</select>
    </div>`
    )
    .join("");
}

function apiRowHtml() {
  const ok = !!state.apiKey;
  return `<div class="api-row" id="api-row">
    <span class="api-label">API</span>
    ${
      ok
        ? `<span class="api-ok" data-action="clear-api" title="Toucher pour supprimer la clé enregistrée">✓</span>`
        : `<span class="api-ko">✗</span><input type="password" class="api-input" data-cf data-field="apiKey" placeholder="sk-… (console.mistral.ai)" autocomplete="off">`
    }
  </div>`;
}

function customFormHtml() {
  const f = picker.form;
  return `
  <div class="custom-form">
    ${apiRowHtml()}
    <div class="dish-suggest">
      <input type="text" data-cf data-field="have" placeholder="Ingrédients dispos (séparés par des virgules) : poulet, riz, citron…" value="${esc(f.have || "")}" autocomplete="off">
      <button type="button" class="chip" data-action="suggest-dish">🍳 Proposer</button>
    </div>
    <label class="field"><span>Nom du plat</span>
      <input type="text" data-cf data-field="name" placeholder="Ex. Soupe de potimarron" value="${esc(f.name)}" autocomplete="off">
    </label>
    <div class="field-row">
      <label class="field"><span>Temps (min)</span>
        <input type="number" min="1" max="600" data-cf data-field="time" value="${esc(f.time)}">
      </label>
      <label class="field"><span>Portions</span>
        <input type="number" min="1" max="12" data-cf data-field="servings" value="${esc(f.servings)}">
      </label>
    </div>
    <div class="ings-head">
      <h3>Ingrédients</h3>
      <button type="button" class="chip" data-action="suggest-ings">✨ Suggérer</button>
    </div>
    <div id="custom-ings">${customIngsHtml()}</div>
    <button type="button" class="btn ghost add-ing" data-action="add-ing">＋ Ajouter un ingrédient</button>
    <p class="hint">Les ingrédients sont proposés automatiquement depuis la base locale selon le nom du plat ; modifiez-les librement.</p>
    <div class="detail-actions">
      <button type="button" class="btn ghost" data-action="sheet-back">Annuler</button>
      <button type="button" class="btn primary" data-action="save-custom">Ajouter le plat</button>
    </div>
  </div>`;
}

function maybeAutoSuggest() {
  if (!picker || picker.view !== "custom") return;
  if (picker.form.ingredients.length > 0) return;
  const s = suggestIngredients(picker.form.name);
  if (s.length > 0) {
    picker.form.ingredients = s;
    const c = $("#custom-ings");
    if (c) c.innerHTML = customIngsHtml();
  }
}

async function runDishSuggest() {
  if (!picker || picker.view !== "custom" || picker.suggestingDish) return;
  const raw = (picker.form.have || "")
    .split(/[,;•\n]/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (raw.length === 0) {
    toast("Saisissez d'abord un ou plusieurs ingrédients");
    return;
  }
  picker.suggestingDish = true;
  const btn = document.querySelector('[data-action="suggest-dish"]');
  if (btn) {
    btn.disabled = true;
    btn.textContent = "🍳 Recherche…";
  }
  let result = null;
  if (state.apiKey) {
    try {
      result = await suggestDishWithMistral(raw, state.apiKey);
      if (result && result.name) toast("🍳 Plat proposé par Mistral");
    } catch (e) {
      toast("API Mistral indisponible — recherche dans le catalogue local");
    }
  }
  if (!result || !result.name) {
    const local = bestLocalDish(raw, allRecipes());
    if (local) {
      result = { name: local.name, ingredients: null };
      toast("🍳 Plat trouvé dans le catalogue");
    }
  }
  if (result && result.name) {
    picker.form.name = result.name;
    if (result.ingredients && result.ingredients.length > 0) {
      picker.form.ingredients = result.ingredients;
    }
  } else {
    toast("Aucun plat trouvé pour ces ingrédients");
  }
  picker.suggestingDish = false;
  renderSheet();
}

function renderSuggestBtn(loading) {
  const b = document.querySelector('[data-action="suggest-ings"]');
  if (b) {
    b.disabled = loading;
    b.textContent = loading ? "✨ Suggestion en cours…" : "✨ Suggérer";
  }
}

async function runSuggest() {
  if (!picker || picker.view !== "custom" || picker.suggesting) return;
  const name = (picker.form.name || "").trim();
  if (!name) {
    toast("Indiquez d'abord le nom du plat");
    return;
  }
  picker.suggesting = true;
  renderSuggestBtn(true);
  let sugg = [];
  if (state.apiKey) {
    try {
      sugg = await suggestWithMistral(name, state.apiKey);
      if (sugg.length > 0) toast("✨ Ingrédients suggérés par Mistral");
    } catch (e) {
      toast("API Mistral indisponible — repli sur la base locale");
    }
  }
  if (sugg.length === 0) sugg = suggestIngredients(name);
  picker.form.ingredients = sugg;
  picker.suggesting = false;
  renderSuggestBtn(false);
  const c = $("#custom-ings");
  if (c) c.innerHTML = customIngsHtml();
}

function renderSheet() {
  const sheet = $("#sheet");
  if (!picker) {
    sheet.hidden = true;
    $("#sheet-backdrop").hidden = true;
    document.body.classList.remove("sheet-open");
    return;
  }
  if (picker.view === "detail" && !recipeById(picker.recipeId)) picker.view = "list";
  const dayLabel = DAYS.find((d) => d.id === picker.day).label;
  const slotLabel = SLOTS.find((s) => s.id === picker.slot).label;
  $("#sheet-back").hidden = picker.view === "list";
  $("#sheet-title").textContent =
    picker.view === "detail"
      ? recipeById(picker.recipeId).name
      : picker.view === "custom"
        ? "Nouveau plat"
        : `${dayLabel} · ${slotLabel}`;
  $("#sheet-body").innerHTML =
    picker.view === "list"
      ? sheetListHtml()
      : picker.view === "custom"
        ? customFormHtml()
        : sheetDetailHtml();
  $("#sheet-body").scrollTop = 0;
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
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      toast("Liste copiée dans le presse-papiers ✅");
      return;
    } catch (e) {
      /* repli execCommand (iOS Safari ancien) */
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.top = "0";
  ta.style.left = "0";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  ta.setSelectionRange(0, ta.value.length);
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch (e) {
    ok = false;
  }
  ta.remove();
  toast(ok ? "Liste copiée ✅" : "Copie auto indisponible — copiez la liste manuellement");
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
    case "open-custom":
      picker.view = "custom";
      picker.form = { name: "", have: "", time: 30, servings: 4, ingredients: [] };
      renderSheet();
      break;
    case "suggest-dish":
      runDishSuggest();
      break;
    case "clear-api":
      if (confirm("Supprimer la clé API enregistrée sur cet appareil ?")) {
        state.apiKey = "";
        persist();
        renderSheet();
      }
      break;
    case "suggest-ings":
      runSuggest();
      break;
    case "add-ing":
      picker.form.ingredients.push({ name: "", qty: "", unit: "g", aisle: AISLE_ORDER[0] });
      $("#custom-ings").innerHTML = customIngsHtml();
      break;
    case "del-ing":
      picker.form.ingredients.splice(Number(el.dataset.idx), 1);
      $("#custom-ings").innerHTML = customIngsHtml();
      break;
    case "save-custom": {
      const f = picker.form;
      const name = (f.name || "").trim();
      if (!name) {
        toast("Indiquez un nom de plat");
        return;
      }
      const ings = (f.ingredients || [])
        .map((i) => ({
          name: (i.name || "").trim(),
          qty: Number(i.qty),
          unit: i.unit,
          aisle: i.aisle,
        }))
        .filter((i) => i.name && Number.isFinite(i.qty) && i.qty > 0);
      if (ings.length === 0) {
        toast("Ajoutez au moins un ingrédient (nom + quantité)");
        return;
      }
      const recipe = {
        id: "custom-" + Date.now(),
        name,
        category: "Personnalisé",
        time: Math.min(600, Math.max(1, Math.round(Number(f.time) || 30))),
        servings: Math.min(12, Math.max(1, Math.round(Number(f.servings) || 4))),
        ingredients: ings,
        custom: true,
      };
      state.customRecipes = { ...(state.customRecipes || {}), [recipe.id]: recipe };
      persist();
      picker.view = "detail";
      picker.recipeId = recipe.id;
      picker.servings = recipe.servings;
      renderSheet();
      render();
      toast("Plat ajouté au catalogue ✅");
      break;
    }
    case "delete-custom": {
      const id = picker.recipeId;
      if (confirm("Supprimer ce plat du catalogue ?")) {
        if (state.customRecipes) delete state.customRecipes[id];
        for (const k of Object.keys(state.slots)) {
          if (state.slots[k] && state.slots[k].recipeId === id) delete state.slots[k];
        }
        persist();
        render();
        picker.view = "list";
        renderSheet();
        toast("Plat supprimé du catalogue");
      }
      break;
    }
    case "nav":
      state.view = el.dataset.view;
      if (state.view !== "recipe") recipeSel = null;
      persist();
      render();
      window.scrollTo({ top: 0 });
      break;
    case "open-recipe":
      recipeSel = el.dataset.key;
      render();
      window.scrollTo({ top: 0 });
      break;
    case "recipe-back":
      recipeSel = null;
      render();
      break;
    case "recipe-steps":
      runRecipeSteps();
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
      const r = recipeById(el.dataset.id);
      if (!r) break;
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
    return;
  }
  const cf = e.target.closest("[data-cf]");
  if (cf && picker && picker.view === "custom") {
    const field = cf.dataset.field;
    const idx = cf.dataset.idx;
    if (idx === undefined) {
      if (field === "apiKey") {
        const v = cf.value.trim();
        if (v && v !== state.apiKey) {
          state.apiKey = v;
          persist();
          const row = $("#api-row");
          if (row) row.outerHTML = apiRowHtml();
        }
      } else {
        picker.form[field] = cf.value;
        if (field === "name") maybeAutoSuggest();
      }
    } else {
      picker.form.ingredients[Number(idx)][field] = cf.value;
    }
  }
});

document.addEventListener("change", (e) => {
  const actEl = e.target.closest("[data-action]");
  const action = actEl ? actEl.dataset.action : null;
  if (action === "set-shopping-day") {
    const d = DAYS.find((x) => x.id === actEl.value);
    if (d) {
      state.shoppingDay = d.id;
      persist();
      render();
      toast(`🛒 Courses le ${d.label.toLowerCase()}`);
    }
    return;
  }
  const cf = e.target.closest("[data-cf]");
  if (!cf || !picker || picker.view !== "custom") return;
  const field = cf.dataset.field;
  const idx = cf.dataset.idx;
  if (idx === undefined) {
    if (field === "apiKey") {
      const v = cf.value.trim();
      if (v) {
        state.apiKey = v;
        persist();
        const row = $("#api-row");
        if (row) row.outerHTML = apiRowHtml();
      }
    } else if (field === "name") {
      picker.form.name = cf.value;
      if (state.apiKey) runSuggest();
    }
  } else {
    picker.form.ingredients[Number(idx)][field] = cf.value;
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
