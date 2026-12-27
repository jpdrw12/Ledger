// Change history: reads the change_log that migration 0025's triggers fill in,
// describes it in plain words, and puts changes back.
//
// Reverting never edits the log. It writes the old values back as a new action
// (recorded like any other, with `reverts` pointing at what it undid), so a
// revert can itself be reverted.
import { getDb, runAction } from "./db.js";
import { money } from "./calc.js";

// For each recorded table (parents listed before the tables that point at
// them; parentsFirst relies on it): its key columns, and the rows elsewhere
// that point at it. `refs` is what stops a revert from deleting something still in use —
// including the ON DELETE CASCADE ones, where SQLite would silently take the
// referencing rows along with it.
export const TABLES = {
  accounts: {
    pk: ["id"],
    refs: [
      ["pay_blocks", "income_account_id"], ["additions", "account_id"], ["bill_payments", "account_id"],
      ["expenses", "account_id"], ["goal_contributions", "account_id"], ["month_debt_payments", "account_id"],
      ["transfers", "from_account_id"], ["transfers", "to_account_id"], ["goals", "auto_contribute_account_id"],
    ],
  },
  bills: { pk: ["id"], refs: [["bill_payments", "bill_id"]] },
  goals: { pk: ["id"], refs: [["goal_contributions", "goal_id"], ["transfers", "from_goal_id"], ["transfers", "to_goal_id"]] },
  debts: { pk: ["id"], refs: [["debt_history", "debt_id"], ["month_debt_payments", "debt_id"], ["debt_charges", "debt_id"]] },
  months: {
    pk: ["id"],
    refs: [
      ["pay_blocks", "month_id"], ["bill_payments", "month_id"], ["expenses", "month_id"],
      ["goal_contributions", "month_id"], ["month_debt_payments", "month_id"], ["transfers", "month_id"],
    ],
  },
  pay_blocks: { pk: ["id"], refs: [["additions", "pay_block_id"]] },
  additions: { pk: ["id"], refs: [] },
  bill_payments: { pk: ["id"], refs: [] },
  expenses: { pk: ["id"], refs: [] },
  goal_contributions: { pk: ["id"], refs: [] },
  month_debt_payments: { pk: ["id"], refs: [["debt_history", "month_debt_payment_id"]] },
  transfers: { pk: ["id"], refs: [] },
  debt_history: { pk: ["id"], refs: [] },
  debt_charges: { pk: ["id"], refs: [] },
  category_budgets: { pk: ["category"], refs: [] },
  card_budgets: { pk: ["category"], refs: [] },
  debt_budgets: { pk: ["category"], refs: [] },
  combined_budgets: { pk: ["category"], refs: [] },
  category_groups: {
    pk: ["id"],
    refs: [
      ["category_group_members", "group_id"], ["category_group_budgets", "group_id"],
      ["card_group_budgets", "group_id"], ["debt_group_budgets", "group_id"],
    ],
  },
  category_group_members: { pk: ["source", "category"], refs: [] },
  category_budget_months: { pk: ["source", "category", "month_label"], refs: [] },
  category_group_budgets: { pk: ["group_id"], refs: [] },
  card_group_budgets: { pk: ["group_id"], refs: [] },
  debt_group_budgets: { pk: ["group_id"], refs: [] },
  investment_accounts: { pk: ["id"], refs: [["investment_values", "investment_account_id"], ["dividends", "investment_account_id"]] },
  investment_values: { pk: ["id"], refs: [] },
  dividends: { pk: ["id"], refs: [] },
};

// The same links seen from the other side: which rows a row needs to exist.
const PARENTS = {};
for (const [parent, { refs }] of Object.entries(TABLES)) {
  for (const [child, col] of refs) (PARENTS[child] ||= []).push([col, parent]);
}

// ---------------------------------------------------------------------
// Reading
// ---------------------------------------------------------------------
function parseRow(r) {
  return { ...r, old: r.old_row ? JSON.parse(r.old_row) : null, new: r.new_row ? JSON.parse(r.new_row) : null };
}

// Newest first. Pass the smallest id already loaded as `beforeId` for more.
export async function getChangeLog({ beforeId = null, limit = 1000 } = {}) {
  const db = await getDb();
  const rows = await db.select(
    `SELECT * FROM change_log WHERE id < $1 ORDER BY id DESC LIMIT $2`,
    [beforeId ?? Number.MAX_SAFE_INTEGER, limit]
  );
  return rows.map(parseRow);
}

export async function latestChangeId() {
  const db = await getDb();
  const rows = await db.select("SELECT COALESCE(MAX(id), 0) AS id FROM change_log");
  return rows[0].id;
}

// Folds log rows (newest first) into one entry per action, newest first, and
// marks the ones a later action has undone. Each entry's `rows` run in the
// order they happened.
export function groupChanges(rows) {
  const byBatch = new Map();
  for (const r of rows) {
    if (!byBatch.has(r.batch)) {
      byBatch.set(r.batch, { batch: r.batch, label: r.label, reverts: r.reverts, at: r.at, lastId: r.id, firstId: r.id, rows: [], reverted: false });
    }
    const a = byBatch.get(r.batch);
    a.rows.unshift(r);
    a.firstId = r.id;
  }
  const actions = [...byBatch.values()].sort((a, b) => b.lastId - a.lastId);
  // Newest first, so whether a revert still stands is known before it's applied.
  for (const a of actions) {
    if (!a.reverts || a.reverted) continue;
    const after = a.reverts.match(/^after:(\d+)$/);
    for (const b of actions) {
      if (after ? b.firstId > Number(after[1]) && b.lastId < a.firstId : b.batch === a.reverts) b.reverted = true;
    }
  }
  return actions;
}

// ---------------------------------------------------------------------
// Describing
// ---------------------------------------------------------------------
const NOUNS = {
  accounts: "account", bills: "bill template", goals: "savings goal", debts: "debt", months: "month",
  pay_blocks: "pay", additions: "extra income", bill_payments: "bill", expenses: "expense",
  goal_contributions: "savings contribution", month_debt_payments: "debt payment", transfers: "transfer",
  debt_history: "debt history entry", debt_charges: "debt charge",
  category_budgets: "budget", card_budgets: "card budget", debt_budgets: "debt budget", combined_budgets: "budget",
  category_groups: "category", category_group_members: "category membership", category_budget_months: "monthly budget",
  category_group_budgets: "category budget", card_group_budgets: "card category budget", debt_group_budgets: "debt category budget",
  investment_accounts: "investment account", investment_values: "investment value", dividends: "dividend",
};

// Which row speaks for an action that wrote several: "Added month" says more
// than the pay blocks and bills that came with it.
const PROMINENCE = [
  "months", "accounts", "debts", "bills", "goals", "investment_accounts", "category_groups",
  "expenses", "debt_charges", "bill_payments", "month_debt_payments", "transfers", "goal_contributions",
  "additions", "dividends", "investment_values", "pay_blocks",
];

const FIELDS = {
  name: "name", category: "item", amount: "amount", amount_paid: "amount", tag: "tag", date: "date", due_date: "due date",
  paid: "paid", slot: "pay", income: "income", note: "note", month_label: "month", balance: "balance", apr: "interest rate",
  value: "value", starting_balance: "starting balance", exclude_from_total: "kept out of the total", target_amount: "target",
  default_amount: "usual amount", default_slot: "usual pay", due_day: "due day", due_day2: "Pay 2 due day",
  payment_type: "payment type", auto_add: "added to new months", add_to_slot1: "in Pay 1", add_to_slot2: "in Pay 2",
  spendable: "spendable", auto_contribute_amount: "auto-contribution", applied: "applied",
  account_id: "account", income_account_id: "account", from_account_id: "from", to_account_id: "to", from_goal_id: "from", to_goal_id: "to",
  goal_id: "goal", debt_id: "debt", bill_id: "bill", investment_account_id: "account", group_id: "category",
  auto_contribute_account_id: "auto-contribution account", interest: "interest", previous_balance: "previous balance", new_balance: "new balance",
  sort_order: "position", sequence: "position",
};
const MONEY = new Set(["amount", "amount_paid", "income", "balance", "value", "starting_balance", "target_amount", "default_amount", "auto_contribute_amount", "interest", "previous_balance", "new_balance"]);
const FLAGS = new Set(["paid", "exclude_from_total", "auto_add", "add_to_slot1", "add_to_slot2", "spendable", "applied"]);

// id -> name for everything a row can point at. Names found in the log fill in
// for things that have since been deleted.
export function buildNames(state, rows = []) {
  const names = new Map();
  for (const r of rows) {
    const row = r.new || r.old;
    const name = row?.name ?? (r.tbl === "months" ? row?.month_label : null);
    if (row?.id && name && !names.has(row.id)) names.set(row.id, name);
  }
  for (const list of [state?.accounts, state?.bills, state?.goals, state?.debts, state?.investmentAccounts, state?.categoryGroups]) {
    (list || []).forEach((x) => names.set(x.id, x.name));
  }
  (state?.months || []).forEach((m) => {
    names.set(m.id, m.monthLabel);
    names.set(m.pay1?.payBlockId, m.monthLabel);
    names.set(m.pay2?.payBlockId, m.monthLabel);
  });
  return names;
}

function formatValue(col, v, names) {
  if (v === null || v === undefined || v === "") return "blank";
  if (FLAGS.has(col)) return Number(v) ? "yes" : "no";
  if (MONEY.has(col)) return money(v);
  if (col === "apr") return `${Math.round(Number(v) * 10000) / 100}%`;
  if (col.endsWith("_id")) return names.get(v) || "something since deleted";
  return String(v);
}

// "expense "Coffee", $5.00 in October 2026"
function rowName(tbl, row, names) {
  const what = row.name || row.category || row.note || names.get(row.bill_id) || names.get(row.goal_id) || names.get(row.debt_id) || names.get(row.group_id) || names.get(row.investment_account_id) || "";
  const amount = row.amount ?? row.amount_paid ?? row.value;
  // debts/accounts/goals carry no month; a month's own label is its name.
  const month = tbl === "months" ? "" : row.month_label || names.get(row.month_id) || names.get(row.pay_block_id) || "";
  const parts = [NOUNS[tbl] || tbl];
  if (tbl === "months") parts.push(row.month_label);
  else if (tbl === "pay_blocks") parts.push(String(row.slot));
  else if (what) parts.push(`"${what}"`);
  let text = parts.join(" ");
  if (amount) text += `, ${money(amount)}`;
  if (month) text += ` in ${month}`;
  return text;
}

const VERBS = { insert: "Added", update: "Changed", delete: "Deleted" };

function changedColumns(r) {
  return Object.keys(r.new).filter((c) => !same(r.old[c], r.new[c]));
}

// One line for one recorded row.
export function describeRow(r, names) {
  const head = `${VERBS[r.op]} ${rowName(r.tbl, r.new || r.old, names)}`;
  if (r.op !== "update") return head;
  const cols = changedColumns(r);
  // Name the row as it was, so "amount $5 → $7" isn't preceded by "$7".
  const before = `Changed ${rowName(r.tbl, r.old, names)}`;
  if (cols.length === 1 && cols[0] === "paid") return `Marked ${rowName(r.tbl, r.old, names)} as ${Number(r.new.paid) ? "paid" : "not paid"}`;
  return `${before}: ${cols.map((c) => `${FIELDS[c] || c} ${formatValue(c, r.old[c], names)} → ${formatValue(c, r.new[c], names)}`).join(", ")}`;
}

export function describeAction(action, names) {
  if (action.label) return action.label;
  const rank = (r) => {
    // A debt whose balance merely followed a charge isn't the headline.
    const i = r.tbl === "debts" && r.op === "update" && action.rows.length > 1 ? -1 : PROMINENCE.indexOf(r.tbl);
    return i === -1 ? PROMINENCE.length : i;
  };
  const main = action.rows.reduce((best, r) => (rank(r) < rank(best) ? r : best));
  const peers = action.rows.filter((r) => r.tbl === main.tbl && r.op === main.op).length;
  if (peers > 1) return `${VERBS[main.op]} ${peers} ${NOUNS[main.tbl] || main.tbl}${peers === 1 ? "" : "s"}`;
  return describeRow(main, names);
}

// ---------------------------------------------------------------------
// Reverting
// ---------------------------------------------------------------------
export class RevertConflict extends Error {}

// Numbers go through JSON on their way into the log, so compare with a hair of
// tolerance instead of bit-for-bit.
function same(a, b) {
  const x = a ?? null;
  const y = b ?? null;
  if (typeof x === "number" && typeof y === "number") return Math.abs(x - y) < 1e-6;
  return x === y;
}

const keyOf = (tbl, row) => JSON.stringify([tbl, ...TABLES[tbl].pk.map((c) => row[c])]);
const round2 = (n) => Math.round(n * 100) / 100;

// A cascade can log a row before the one it points at (a deleted debt takes its
// payments and its history with it, and the history points at the payments), so
// strict reverse order would put a child back before its parent. Within a run
// of deletes from one action the order carries no meaning: sort parents first.
const TABLE_ORDER = Object.keys(TABLES);
function parentsFirst(rows) {
  const out = [];
  let run = [];
  const flush = () => {
    out.push(...run.sort((a, b) => TABLE_ORDER.indexOf(a.tbl) - TABLE_ORDER.indexOf(b.tbl)));
    run = [];
  };
  for (const r of rows) {
    if (run.length && (r.op !== "delete" || r.batch !== run[0].batch)) flush();
    if (r.op === "delete") run.push(r);
    else out.push(r);
  }
  flush();
  return out;
}

// Works out the writes that undo `rows` (given newest first) without making
// any, by replaying them against a picture of the current data. Throws
// RevertConflict if a later change is in the way. Returns the writes in order
// plus `warnings` about anything edited since that will go with them.
async function planRevert(db, rows, names) {
  const now = new Map(); // key -> { tbl, row } where row is null once gone
  const load = async (tbl, row) => {
    const key = keyOf(tbl, row);
    if (!now.has(key)) {
      const { pk } = TABLES[tbl];
      const found = await db.select(`SELECT * FROM ${tbl} WHERE ${pk.map((c, i) => `${c} = $${i + 1}`).join(" AND ")}`, pk.map((c) => row[c]));
      now.set(key, { tbl, row: found[0] ? { ...found[0] } : null });
    }
    return now.get(key);
  };
  const loadReferencing = async (tbl, id) => {
    const hits = [];
    for (const [child, col] of TABLES[tbl].refs) {
      for (const r of await db.select(`SELECT * FROM ${child} WHERE ${col} = $1`, [id])) await load(child, r);
      for (const e of now.values()) if (e.tbl === child && e.row && e.row[col] === id) hits.push(e);
    }
    return hits;
  };

  const writes = [];
  const warnings = [];
  for (const r of parentsFirst(rows)) {
    const { pk } = TABLES[r.tbl];

    if (r.op === "insert") {
      const cur = await load(r.tbl, r.new);
      if (!cur.row) continue; // already gone
      if (pk[0] === "id" || pk[0] === "group_id") {
        const users = TABLES[r.tbl].refs.length ? await loadReferencing(r.tbl, r.new.id) : [];
        if (users.length) {
          throw new RevertConflict(`The ${rowName(r.tbl, cur.row, names)} is used by ${users.length} later ${users.length === 1 ? "entry" : "entries"} (such as ${rowName(users[0].tbl, users[0].row, names)}). Revert or delete ${users.length === 1 ? "that" : "those"} first, or go back to an earlier point instead.`);
        }
      }
      if (Object.keys(r.new).some((c) => c !== "sort_order" && !(r.tbl === "debts" && c === "balance") && !same(cur.row[c], r.new[c]))) {
        warnings.push(`The ${rowName(r.tbl, cur.row, names)} was edited after it was added. It will be removed as it is now.`);
      }
      writes.push({ sql: `DELETE FROM ${r.tbl} WHERE ${pk.map((c, i) => `${c} = $${i + 1}`).join(" AND ")}`, params: pk.map((c) => r.new[c]) });
      cur.row = null;
    } else if (r.op === "delete") {
      const cur = await load(r.tbl, r.old);
      if (cur.row) throw new RevertConflict(`The ${rowName(r.tbl, r.old, names)} already exists again, so it can't be put back.`);
      for (const [col, parent] of PARENTS[r.tbl] || []) {
        if (r.old[col] == null) continue;
        if (!(await load(parent, { id: r.old[col] })).row) {
          throw new RevertConflict(`The ${rowName(r.tbl, r.old, names)} belongs to a ${NOUNS[parent]} that has since been deleted. Revert that deletion first.`);
        }
      }
      const cols = Object.keys(r.old);
      writes.push({ sql: `INSERT INTO ${r.tbl} (${cols.join(", ")}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(", ")})`, params: cols.map((c) => r.old[c]) });
      cur.row = { ...r.old };
    } else {
      const cur = await load(r.tbl, r.new);
      if (!cur.row) throw new RevertConflict(`The ${rowName(r.tbl, r.new, names)} has since been deleted. Revert that deletion first.`);
      const set = {};
      for (const c of changedColumns(r)) {
        if (r.tbl === "debts" && c === "balance") {
          // A balance is a running total: take this change's amount back out
          // and leave whatever was charged or paid since.
          set[c] = round2(Number(cur.row[c]) - (Number(r.new[c]) - Number(r.old[c])));
        } else if (same(cur.row[c], r.old[c])) {
          continue; // already back to what it was
        } else if (!same(cur.row[c], r.new[c])) {
          throw new RevertConflict(`The ${FIELDS[c] || c} of the ${rowName(r.tbl, cur.row, names)} was changed again later (it's now ${formatValue(c, cur.row[c], names)}). Revert the later change first.`);
        } else set[c] = r.old[c];
      }
      const cols = Object.keys(set);
      if (!cols.length) continue;
      for (const [col, parent] of PARENTS[r.tbl] || []) {
        if (set[col] != null && !(await load(parent, { id: set[col] })).row) {
          throw new RevertConflict(`The ${rowName(r.tbl, cur.row, names)} used to point at a ${NOUNS[parent]} that has since been deleted. Revert that deletion first.`);
        }
      }
      const next = { ...cur.row, ...set };
      if (keyOf(r.tbl, next) !== keyOf(r.tbl, cur.row)) {
        const target = await load(r.tbl, next);
        if (target.row) throw new RevertConflict(`There's already another ${rowName(r.tbl, next, names)}, so the old name can't be put back.`);
        target.row = next;
      }
      writes.push({
        sql: `UPDATE ${r.tbl} SET ${cols.map((c, i) => `${c} = $${i + 1}`).join(", ")} WHERE ${pk.map((c, i) => `${c} = $${cols.length + i + 1}`).join(" AND ")}`,
        params: [...cols.map((c) => set[c]), ...pk.map((c) => cur.row[c])],
      });
      if (keyOf(r.tbl, next) !== keyOf(r.tbl, cur.row)) cur.row = null;
      else cur.row = next;
    }
  }
  return { writes, warnings };
}

async function rowsOf(db, target) {
  const rows =
    target.batch !== undefined
      ? await db.select("SELECT * FROM change_log WHERE batch = $1 ORDER BY id DESC", [target.batch])
      : await db.select("SELECT * FROM change_log WHERE id > $1 ORDER BY id DESC", [target.afterId]);
  return rows.map(parseRow);
}

// `target` is { batch } for one action, or { afterId } for everything recorded
// after that change. Says what a revert would do, without doing it.
export async function previewRevert(target, state) {
  const db = await getDb();
  const rows = await rowsOf(db, target);
  const { writes, warnings } = await planRevert(db, rows, buildNames(state, rows));
  return { changes: writes.length, warnings };
}

// Carries out a revert; resolves to its own batch id, or null if there was
// nothing left to undo. The SQL plugin has no transactions, so if a write
// fails partway the ones already made are undone from the log before throwing.
export async function revert(target, { label, state } = {}) {
  return runAction(
    label || "Reverted a change",
    async (batch) => {
      const db = await getDb();
      const rows = await rowsOf(db, target);
      const { writes } = await planRevert(db, rows, buildNames(state, rows));
      if (!writes.length) return null;
      const start = await latestChangeId();
      try {
        for (const w of writes) await db.execute(w.sql, w.params);
      } catch (e) {
        const done = (await rowsOf(db, { afterId: start })).filter((r) => r.batch === batch);
        for (const w of (await planRevert(db, done, new Map())).writes) await db.execute(w.sql, w.params);
        throw new Error(`Nothing was reverted: ${e?.message || e}`);
      }
      return batch;
    },
    { reverts: target.batch !== undefined ? target.batch : `after:${target.afterId}` }
  );
}

// The newest action after `sinceId` that hasn't been undone and isn't itself an
// undo — what Ctrl+Z steps back through.
export async function lastUndoable(sinceId) {
  const db = await getDb();
  const rows = (await db.select("SELECT * FROM change_log WHERE id > $1 ORDER BY id DESC", [sinceId])).map(parseRow);
  const action = groupChanges(rows).find((a) => !a.reverted && !a.reverts);
  return action ? { ...action, title: describeAction(action, buildNames(null, rows)) } : null;
}
