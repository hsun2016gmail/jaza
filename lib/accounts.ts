import { latinDigits, parsePrice } from "./money.ts";

export const CATEGORIES = {
  supplies: "أدوات ومستلزمات",
  hospitality: "ضيافة",
  bills: "فواتير",
  maintenance: "صيانة",
  other: "مصروف آخر",
} as const;
export type Category = keyof typeof CATEGORIES;

export const PERIODS = { 1: "كل شهر", 3: "كل 3 شهور", 6: "كل 6 شهور", 12: "كل سنة" } as const;
export type Period = keyof typeof PERIODS;

export type Worker = {
  barber_id: string;
  name: string;
  branch_id: string;
  has_terms: boolean;
  salary: number;
  percent_bp: number;
  sales: number;
  commission: number;
  advances: number;
  deductions: number;
  net: number;
  payroll_id: string | null;
  paid_at: string | null;
  paid_by_name: string | null;
};
export type BranchMonth = {
  id: string;
  name: string;
  sales: number;
  expenses: Partial<Record<Category, number>>;
  fixed: number;
  wages: number;
};
export type MonthReport = { month: string; current_month: string; branches: BranchMonth[]; workers: Worker[] };

const sum = (list: number[]) => list.reduce((a, b) => a + b, 0);

export function totals(branches: BranchMonth[]) {
  const sales = sum(branches.map((b) => b.sales));
  const expenses = sum(branches.flatMap((b) => Object.values(b.expenses)));
  const fixed = sum(branches.map((b) => b.fixed));
  const wages = sum(branches.map((b) => b.wages));
  return { sales, expenses, fixed, wages, net: sales - expenses - fixed - wages };
}

// ---------------------------------------------------------------- الشهور، بصيغة YYYY-MM

export const isMonth = (text: unknown): text is string => typeof text === "string" && /^20\d\d-(0[1-9]|1[0-2])$/.test(text);

export function addMonths(month: string, n: number) {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7);
}

export const formatMonth = (month: string) =>
  new Intl.DateTimeFormat("ar-SA-u-ca-gregory-nu-latn", { timeZone: "UTC", month: "long", year: "numeric" }).format(
    new Date(`${month.slice(0, 7)}-01T00:00:00Z`),
  );

// ---------------------------------------------------------------- الإدخال

/** مثل parsePrice، لكن الفاضي والصفر مقبولان. */
export const parseSalary = (text: string) => (/^[0\s.]*$/.test(latinDigits(text)) ? 0 : parsePrice(text));

/** "40" أو "١٢٫٥%" إلى جزء من عشرة آلاف: 4000 و1250. الفاضي صفر، والغلط null. */
export function parsePercent(text: string): number | null {
  const s = latinDigits(text).replace(/[%٪\s]/g, "").replace(/[٫,]/g, ".");
  if (!s) return 0;
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(s)) return null;
  const bp = Math.round(Number(s) * 100);
  return bp <= 10_000 ? bp : null;
}

export const formatPercent = (bp: number) => `${bp / 100}%`;
