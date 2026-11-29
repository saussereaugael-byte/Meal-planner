export const DAYS = [
  { id: "lundi", label: "Lundi" },
  { id: "mardi", label: "Mardi" },
  { id: "mercredi", label: "Mercredi" },
  { id: "jeudi", label: "Jeudi" },
  { id: "vendredi", label: "Vendredi" },
  { id: "samedi", label: "Samedi" },
  { id: "dimanche", label: "Dimanche" },
];

export const DEFAULT_SHOPPING_DAY = "samedi";

export function orderDays(days, startId, fallbackId = DEFAULT_SHOPPING_DAY) {
  let start = days.findIndex((d) => d.id === startId);
  if (start === -1) start = days.findIndex((d) => d.id === fallbackId);
  if (start === -1) start = 0;
  return [...days.slice(start), ...days.slice(0, start)];
}
