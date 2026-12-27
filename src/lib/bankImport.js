// Bank Import helpers on top of the file parsers in calc.js: working out which
// bank a file came from, recognising a merchant from one statement to the
// next, and spotting transactions that are already in the ledger. Pure — no I/O.
import { parseCsv, parseEqBankCardCsv, parseCapitalOneCsv, suggestCategory, matchDebtByCardNo, matchMonthByDate, parseFlexibleDate, monthLabelFromDate } from "./calc.js";

const cents = (n) => Math.round((Number(n) || 0) * 100);
const lower = (s) => String(s || "").trim().toLowerCase();

// "eq" | "c1" | null, from the header row. Also how Card/Debt Spending notice
// they've been handed a raw bank file rather than a converted one.
export function detectBankFormat(text) {
  const first = parseCsv(String(text || "").slice(0, 4000)).find((r) => r.some((c) => c.trim() !== ""));
  if (!first) return null;
  const header = first.map((h) => h.trim().replace(/^"+|"+$/g, "").trim().toLowerCase());
  const has = (...names) => names.every((n) => header.includes(n));
  if (has("transaction date", "description", "debit")) return "c1";
  if (has("date", "description", "amount") && !has("category")) return "eq";
  return null;
}

export function parseBankFile(text) {
  const source = detectBankFormat(text);
  if (source === "eq") return { source, ...parseEqBankCardCsv(text) };
  if (source === "c1") return { source, ...parseCapitalOneCsv(text) };
  return { source: null, rows: [], skipped: [], leftOut: [] };
}

// EQ adds ", CITY, PROVINCE" to every merchant; Capital One doesn't.
export function merchantName(description) {
  const parts = String(description || "").split(",").map((p) => p.trim());
  return (parts.length >= 3 ? parts.slice(0, -2).join(", ") : parts.join(", ")).replace(/\s+/g, " ");
}

// The part of a merchant's name that stays put between visits and between
// banks: store numbers, terminal codes and reference numbers are dropped, so
// "CORNER CAFE #12, HALIFAX, NS" and "CORNER CAFE #40" are one merchant.
export function merchantKey(description) {
  const words = merchantName(description).toUpperCase().replace(/['’]/g, "").replace(/[^A-Z0-9]+/g, " ").trim().split(" ");
  return words.filter((w, i) => i === 0 || !/\d/.test(w)).join(" ");
}

export const targetKind = (source) => (source === "c1" ? "debt" : "card");

// Category for one transaction: what was chosen for this merchant last time,
// else a match against known category names. `remembered` is the
// merchant_categories rows; a choice made for the other bank is better than
// nothing.
export function categoryFor(row, remembered, categories) {
  const key = merchantKey(row.description);
  const mine = (remembered || []).filter((m) => m.merchant === key);
  const hit = mine.find((m) => m.source === targetKind(row.source)) || mine[0];
  return hit ? hit.category : suggestCategory(merchantName(row.description), categories);
}

// The debt a Capital One row belongs to: by card number, or the only one there is.
export function debtFor(row, spendableDebts) {
  const match = matchDebtByCardNo(row.cardNo, spendableDebts);
  if (match) return match.id;
  return spendableDebts.length === 1 ? spendableDebts[0].id : "";
}

// Adds a freshly read file to the rows already on screen. Statements overlap,
// so a transaction both files contain is only kept once — but two identical
// purchases within one file are two purchases.
export function mergeBankRows(existing, incoming) {
  const key = (r) => [r.source, r.cardNo || "", r.date, cents(r.amount), r.description].join("|");
  const have = new Map();
  existing.forEach((r) => have.set(key(r), (have.get(key(r)) || 0) + 1));
  const added = [];
  for (const r of incoming) {
    const n = have.get(key(r)) || 0;
    if (n > 0) have.set(key(r), n - 1);
    else added.push(r);
  }
  return { rows: [...existing, ...added], added: added.length, repeated: incoming.length - added.length };
}

// Every card expense and debt charge already in the ledger, in one shape.
function ledgerEntries(state) {
  const out = [];
  (state.months || []).forEach((m) =>
    [...m.expensesPay1, ...m.expensesPay2].forEach((e) =>
      out.push({ target: `card|${e.accountId}`, date: e.date || "", monthLabel: m.monthLabel, amount: e.amount, category: e.category })
    )
  );
  (state.debtCharges || []).forEach((c) =>
    out.push({ target: `debt|${c.debtId}`, date: c.date || "", monthLabel: c.monthLabel, amount: c.amount, category: c.category })
  );
  return out;
}

// Pairs rows off against entries one-to-one, so one coffee in the ledger
// accounts for one of the two on the statement.
function takeMatches(rows, entries, rowKey, entryKey) {
  const pool = new Map();
  entries.forEach((e) => {
    const k = entryKey(e);
    if (k) pool.set(k, [...(pool.get(k) || []), e]);
  });
  const hits = new Set();
  const used = new Set();
  rows.forEach((r) => {
    const k = rowKey(r);
    const left = k && pool.get(k);
    if (!left?.length) return;
    used.add(left.pop());
    hits.add(r);
  });
  return { hits, used };
}

// Map of row id -> "already" (same card or debt, date and amount) or "maybe"
// (an entry with no date, but the same month, amount and category).
export function findInLedger(rows, state, eqAccountId) {
  const entries = ledgerEntries(state);
  const target = (r) => (r.source === "c1" ? `debt|${r.debtId}` : `card|${eqAccountId}`);
  const monthOf = (r) => matchMonthByDate(r.date, state.months)?.monthLabel || monthLabelFromDate(r.date);
  const exact = takeMatches(rows, entries, (r) => [target(r), r.date, cents(r.amount)].join("|"), (e) => e.date && [e.target, e.date, cents(e.amount)].join("|"));
  const loose = takeMatches(
    rows.filter((r) => !exact.hits.has(r) && r.category),
    entries.filter((e) => !e.date),
    (r) => [target(r), monthOf(r), cents(r.amount), lower(r.category)].join("|"),
    (e) => [e.target, e.monthLabel, cents(e.amount), lower(e.category)].join("|")
  );
  const status = new Map();
  exact.hits.forEach((r) => status.set(r.id, "already"));
  loose.hits.forEach((r) => status.set(r.id, "maybe"));
  return status;
}

// One converted file can hold both card and debt rows. Each tab takes its own:
// a row that names only a debt is Debt Spending's, one that names only an
// account is Card Spending's, and one that names neither goes wherever it's
// imported (as it always has). `kind` is 'card' | 'debt'.
export function splitImportRows(rows, kind) {
  const isOther = kind === "card" ? (r) => r.debt && !r.account : (r) => r.account && !r.debt;
  return { mine: rows.filter((r) => !isOther(r)), other: rows.filter(isOther) };
}

// Drops rows of a converted file that are already in the ledger, so importing
// the same file twice (or again after fixing a skipped row) doesn't double up.
// Only dated rows can be recognised. `targetOf` gives a row's account/debt id.
export function dropAlreadyImported(rows, kind, state, targetOf) {
  const { hits } = takeMatches(
    rows,
    ledgerEntries(state),
    (r) => parseFlexibleDate(r.date) && [`${kind}|${targetOf(r)}`, parseFlexibleDate(r.date), cents(r.amount), lower(r.category)].join("|"),
    (e) => e.date && [e.target, e.date, cents(e.amount), lower(e.category)].join("|")
  );
  return { fresh: rows.filter((r) => !hits.has(r)), already: hits.size };
}

// The end of an import toast: what was passed over, and why.
export function importNotes({ already = 0, other = 0, otherTab = "", failed = [] }) {
  const n = (k, one, many) => `${k} ${k === 1 ? one : many}`;
  const parts = [];
  if (already) parts.push(`${n(already, "row was", "rows were")} already there.`);
  if (other) parts.push(`${n(other, "row is", "rows are")} for ${otherTab} — import the same file there.`);
  if (failed.length) parts.push(`${n(failed.length, "row", "rows")} skipped — first: ${failed[0]}`);
  return parts.join(" ");
}
