export const ROLE_LABELS = { director: "Direktor", accountant: "Buxgalter", cook: "Oshpaz", teacher: "Tarbiyachi" } as const;
export const STATUS_LABELS = { present: "Keldi", absent: "Kelmadi" } as const;
export const MEAL_LABELS = { full: "To'liq yedi", partial: "Qisman yedi", none: "Yemadi" } as const;
export const ABSENCE_LABELS = { sick: "Kasal", excused: "Sababli", unexcused: "Sababsiz" } as const;
export const BEHAVIOR_LABELS = { good: "Yaxshi", normal: "O'rtacha", bad: "Yomon" } as const;

/** Pul: butun so'm, 1 200 000 so'm */
export function sum(n: number | null | undefined) {
  return `${(n ?? 0).toLocaleString("ru-RU").replace(/,/g, " ")} so'm`;
}

/** 2026-12-15 -> 15.12.2026 */
export function fmtDate(iso: string | null | undefined) {
  if (!iso) return "—";
  const [y, m, d] = iso.slice(0, 10).split("-");
  return `${d}.${m}.${y}`;
}

export function fmtTime(t: string | null | undefined) {
  return t ? t.slice(0, 5) : "—";
}

/** Toshkent bo'yicha bugungi sana, YYYY-MM-DD */
export function todayIso() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(new Date());
}

export function ageText(birth: string) {
  const b = new Date(birth);
  const now = new Date();
  let years = now.getFullYear() - b.getFullYear();
  let months = now.getMonth() - b.getMonth();
  if (now.getDate() < b.getDate()) months--;
  if (months < 0) { years--; months += 12; }
  return `${years} yosh ${months} oy`;
}

export const MONTHS = ["Yanvar", "Fevral", "Mart", "Aprel", "May", "Iyun", "Iyul", "Avgust", "Sentabr", "Oktabr", "Noyabr", "Dekabr"];

export const FEE_METHOD_LABELS: Record<string, string> = { cash: "Naqd", card: "Karta", transfer: "O'tkazma", payme: "Payme", click: "Click" };
export const METHOD_LABELS = { cash: "Naqd", card: "Karta", transfer: "O'tkazma" } as const;
export const MEAL_TIME_LABELS = { breakfast: "Nonushta", lunch: "Tushlik", snack: "Poldnik" } as const;
export const UNIT_LABELS = { kg: "kg", l: "litr", pcs: "dona" } as const;
export const PAY_STATUS = {
  paid: { label: "To'langan", color: "green" },
  partial: { label: "Qisman", color: "amber" },
  unpaid: { label: "To'lanmagan", color: "red" },
} as const;

/** "2026-12" -> "Dekabr 2026" */
export function monthLabel(ym: string) {
  const [y, m] = ym.slice(0, 7).split("-");
  return `${MONTHS[Number(m) - 1]} ${y}`;
}

/** "1 200 000" -> 1200000 */
export function parseSum(s: string) {
  return Number(String(s).replace(/[^0-9]/g, "")) || 0;
}

export function qty(v: string | number) {
  return String(Number(v));
}
