const KEY = "menu-de-la-semaine:v1";

export function loadState() {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const s = JSON.parse(raw);
      return { view: "planning", slots: {}, checked: {}, ...s };
    }
  } catch (e) {
    /* données illisibles : on repart à zéro */
  }
  return { view: "planning", slots: {}, checked: {} };
}

export function saveState(state) {
  try {
    localStorage.setItem(
      KEY,
      JSON.stringify({ slots: state.slots, checked: state.checked })
    );
  } catch (e) {
    /* stockage indisponible : l'app continue en mémoire */
  }
}
