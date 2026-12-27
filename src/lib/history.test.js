import { describe, it, expect, beforeEach } from "vitest";
import { makeTestDb } from "./testdb.js";
import * as db from "./db.js";
import { TABLES, getChangeLog, groupChanges, describeAction, buildNames, previewRevert, revert, latestChangeId, lastUndoable, RevertConflict } from "./history.js";

let raw;
let acct;
beforeEach(async () => {
  const t = makeTestDb();
  raw = t._raw;
  db.__setTestDb(t);
  acct = await db.upsertAccount({ name: "Chequing", startingBalance: 100 });
});

const actions = async () => groupChanges(await getChangeLog());
const latest = async () => (await actions())[0];
// Everything but bookkeeping, for "exactly as it was" comparisons.
const dump = () => {
  const out = {};
  for (const t of Object.keys(TABLES)) {
    out[t] = raw.prepare(`SELECT * FROM ${t}`).all().map(({ updated_at, ...r }) => r).sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  return out;
};

describe("recording", () => {
  it("covers every column of every data table", () => {
    const tables = raw.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").all().map((r) => r.name);
    const notRecorded = ["backups", "change_log", "change_context", "merchant_categories"];
    expect(tables.filter((t) => !notRecorded.includes(t)).sort()).toEqual(Object.keys(TABLES).sort());
    for (const t of Object.keys(TABLES)) {
      const info = raw.prepare(`PRAGMA table_info(${t})`).all();
      expect(info.filter((c) => c.pk).map((c) => c.name).sort()).toEqual([...TABLES[t].pk].sort());
      for (const kind of ["ai", "au", "ad"]) {
        const { sql } = raw.prepare("SELECT sql FROM sqlite_master WHERE type = 'trigger' AND name = ?").get(`${t}_log_${kind}`);
        for (const c of info) if (c.name !== "updated_at") expect(sql, `${t}.${c.name} in ${kind}`).toContain(`'${c.name}'`);
      }
    }
  });

  it("knows every foreign key, so a revert can't cascade into rows it didn't add", () => {
    const order = Object.keys(TABLES);
    for (const t of order) {
      for (const fk of raw.prepare(`PRAGMA foreign_key_list(${t})`).all()) {
        expect(TABLES[fk.table].refs, `${t}.${fk.from}`).toContainEqual([t, fk.from]);
        expect(order.indexOf(fk.table), `${fk.table} before ${t}`).toBeLessThan(order.indexOf(t));
      }
    }
  });

  it("records one entry per action, ignoring updated_at bumps", async () => {
    const before = (await actions()).length;
    const m = await db.addMonth({ monthLabel: "October 2026", sequence: 1, defaultAccountId: acct });
    const e = await db.addExpense(m, 1, { category: "Coffee", amount: 5, accountId: acct });
    await db.updateExpense(e, { category: "Coffee", amount: 5, accountId: acct, tag: "" }); // no real change
    const list = await actions();
    expect(list.length).toBe(before + 2);
    expect(list[1].rows.map((r) => r.tbl)).toEqual(["months", "pay_blocks", "pay_blocks"]);
    const names = buildNames(await db.loadFullState());
    expect(describeAction(list[0], names)).toBe('Added expense "Coffee", $5.00 in October 2026');
    expect(describeAction(list[1], names)).toBe("Added month October 2026");
  });

  it("groups nested actions, and stops grouping once they finish or fail", async () => {
    await db.runAction("Import", async () => {
      await db.upsertGoal({ name: "A" });
      await db.runAction("inner", () => db.upsertGoal({ name: "B" }));
    });
    expect((await latest()).label).toBe("Import");
    expect((await latest()).rows).toHaveLength(2);
    await expect(db.runAction("Broken", async () => { throw new Error("no"); })).rejects.toThrow("no");
    await db.upsertGoal({ name: "C" });
    expect((await latest()).label).toBe(null);
    expect((await latest()).rows).toHaveLength(1);
  });

  it("describes edits with before and after", async () => {
    const m = await db.addMonth({ monthLabel: "October 2026", sequence: 1, defaultAccountId: acct });
    const b = await db.upsertBill({ name: "Rent", defaultAmount: 800, addToSlot1: true });
    const bp = await db.addBillPayment(m, { billId: b, amountPaid: 800, accountId: acct, slot: 1 });
    const names = buildNames(await db.loadFullState());
    await db.updateBillPayment(bp, { amountPaid: 800, paid: true, accountId: acct, dueDate: null });
    expect(describeAction(await latest(), names)).toBe('Marked bill "Rent", $800.00 in October 2026 as paid');
    await db.updateBillPayment(bp, { amountPaid: 850, paid: true, accountId: acct, dueDate: null });
    expect(describeAction(await latest(), names)).toBe('Changed bill "Rent", $800.00 in October 2026: amount $800.00 → $850.00');
  });
});

describe("revert", () => {
  // One busy ledger touching every kind of cascade.
  async function busy() {
    const m = await db.addMonth({ monthLabel: "October 2026", sequence: 1, defaultAccountId: acct });
    const s = await db.loadFullState();
    await db.updatePayBlock(s.months[0].pay1.payBlockId, { income: 1234.56, incomeAccountId: acct });
    await db.addAddition(s.months[0].pay1.payBlockId, { name: "Bonus", amount: 10.1, accountId: acct });
    const bill = await db.upsertBill({ name: "Rent", defaultAmount: 800, addToSlot1: true });
    await db.addBillPayment(m, { billId: bill, amountPaid: 800, accountId: acct, slot: 1 });
    await db.addExpense(m, 1, { category: "O'Brien's \"deli\"", amount: 0.3, accountId: acct, date: "2026-10-02" });
    const goal = await db.upsertGoal({ name: "Trip", targetAmount: 500, autoContributeAmount: 25, autoContributeAccountId: acct });
    await db.addGoalContribution(m, { goalId: goal, amount: 25, accountId: acct });
    const debt = await db.upsertDebt({ name: "Visa", apr: 0.1999, balance: 1000, spendable: true });
    await db.addDebtCharge(debt, { monthLabel: "October 2026", category: "Shoes", amount: 60, date: "2026-10-03" });
    const dp = await db.addMonthDebtPayment(m, { debtId: debt, amount: 100, accountId: acct });
    await db.applyMonthDebtPayment(dp, { debtId: debt, amount: 100, monthLabel: "October 2026", currentBalance: 1060 });
    return { m, bill, goal, debt };
  }

  it("puts back a deleted month, debt or goal with everything that went with it", async () => {
    const { debt, goal, m } = await busy();
    const other = await db.upsertGoal({ name: "Lonely", autoContributeAmount: 40, autoContributeAccountId: acct });
    for (const del of [() => db.deleteDebt(debt), () => db.deleteGoal(other)]) {
      const before = dump();
      await del();
      expect(dump()).not.toEqual(before);
      await revert({ batch: (await latest()).batch });
      expect(dump()).toEqual(before);
    }
    // A month whose debt payment was applied is still referenced by the history row.
    await db.deleteMonthDebtPayment(raw.prepare("SELECT id FROM month_debt_payments").get().id);
    const before = dump();
    await db.deleteMonth(m);
    expect((await latest()).rows.length).toBeGreaterThan(5);
    await revert({ batch: (await latest()).batch });
    expect(dump()).toEqual(before);
    expect(goal).toBeTruthy();
  });

  it("can revert a revert", async () => {
    const m = await db.addMonth({ monthLabel: "October 2026", sequence: 1, defaultAccountId: acct });
    const e = await db.addExpense(m, 1, { category: "Coffee", amount: 5, accountId: acct });
    await db.updateExpense(e, { category: "Coffee", amount: 9, accountId: acct });
    const edited = dump();
    const target = (await latest()).batch;
    const undo = await revert({ batch: target });
    expect(raw.prepare("SELECT amount FROM expenses").get().amount).toBe(5);
    expect((await actions()).find((a) => a.batch === target).reverted).toBe(true);
    await revert({ batch: undo });
    expect(dump()).toEqual(edited);
    expect((await actions()).find((a) => a.batch === target).reverted).toBe(false);
  });

  it("refuses, changing nothing, when the same field was changed again later", async () => {
    const m = await db.addMonth({ monthLabel: "October 2026", sequence: 1, defaultAccountId: acct });
    const e = await db.addExpense(m, 1, { category: "Coffee", amount: 5, accountId: acct });
    await db.updateExpense(e, { category: "Coffee", amount: 9, accountId: acct });
    const target = (await latest()).batch;
    await db.updateExpense(e, { category: "Coffee", amount: 12, accountId: acct });
    const before = dump();
    await expect(revert({ batch: target })).rejects.toThrow(RevertConflict);
    expect(dump()).toEqual(before);
    // An edit to a different field is no obstacle.
    const b = await db.addExpense(m, 1, { category: "Tea", amount: 1, accountId: acct });
    await db.updateExpense(b, { category: "Tea", amount: 2, accountId: acct });
    const t2 = (await latest()).batch;
    await db.updateExpense(b, { category: "Green tea", amount: 2, accountId: acct });
    await revert({ batch: t2 });
    expect(raw.prepare("SELECT category, amount FROM expenses WHERE id = ?").get(b)).toEqual({ category: "Green tea", amount: 1 });
  });

  it("won't undo adding a month that has since been filled in", async () => {
    const m = await db.addMonth({ monthLabel: "October 2026", sequence: 1, defaultAccountId: acct });
    const target = (await latest()).batch;
    await db.addExpense(m, 1, { category: "Coffee", amount: 5, accountId: acct });
    await expect(revert({ batch: target })).rejects.toThrow(/used by 1 later entry/);
    expect(raw.prepare("SELECT COUNT(*) n FROM expenses").get().n).toBe(1);
  });

  it("takes only its own amount out of a debt balance", async () => {
    const debt = await db.upsertDebt({ name: "Visa", balance: 100, spendable: true });
    await db.addDebtCharge(debt, { monthLabel: "October 2026", category: "A", amount: 10.1 });
    const target = (await latest()).batch;
    await db.addDebtCharge(debt, { monthLabel: "October 2026", category: "B", amount: 20.2 });
    await revert({ batch: target });
    expect(raw.prepare("SELECT balance FROM debts WHERE id = ?").get(debt).balance).toBe(120.2);
    expect(raw.prepare("SELECT category FROM debt_charges").all()).toEqual([{ category: "B" }]);
  });

  it("warns before removing something that was edited after it was added", async () => {
    const m = await db.addMonth({ monthLabel: "October 2026", sequence: 1, defaultAccountId: acct });
    const e = await db.addExpense(m, 1, { category: "", amount: 0, accountId: acct });
    const target = (await latest()).batch;
    expect((await previewRevert({ batch: target })).warnings).toEqual([]);
    await db.updateExpense(e, { category: "Coffee", amount: 5, accountId: acct });
    const before = dump();
    expect((await previewRevert({ batch: target })).warnings).toHaveLength(1);
    expect(dump()).toEqual(before); // looking changes nothing
  });

  it("goes back to any earlier point exactly, and forward again", async () => {
    const start = dump();
    const point = await latestChangeId();
    const { m, bill } = await busy();
    const m2 = await db.addMonth({ monthLabel: "November 2026", sequence: 2, defaultAccountId: acct });
    await db.swapMonthSequence(m, 1, m2, 2);
    const group = await db.addCategoryGroup("expenses", "Food");
    await db.setCategoryGroup("expenses", "Rent", group);
    await db.renameCategory("expenses", "O'Brien's \"deli\"", "Deli");
    await db.upsertBill({ id: bill, name: "Rent!", defaultAmount: 900, addToSlot1: true });
    await db.upsertCategoryBudget("Deli", 50);
    const acct2 = await db.upsertAccount({ name: "Other" });
    await db.reassignAccountReferences(acct, acct2);
    await db.reorderAccounts([acct2, acct]);
    const end = dump();

    const back = await revert({ afterId: point });
    expect(dump()).toEqual(start);
    expect((await actions()).filter((a) => a.firstId > point && a.batch !== back).every((a) => a.reverted)).toBe(true);
    await revert({ batch: back });
    expect(dump()).toEqual(end);
  });

  it("undoes its own partial work if the database refuses a write", async () => {
    const a = await db.addMonth({ monthLabel: "October 2026", sequence: 1, defaultAccountId: acct });
    await db.deleteMonth(a);
    const target = (await latest()).batch;
    await db.addMonth({ monthLabel: "November 2026", sequence: 1, defaultAccountId: acct }); // takes its place
    const before = dump();
    await expect(revert({ batch: target })).rejects.toThrow(/Nothing was reverted/);
    expect(dump()).toEqual(before);

    // Same, with the refusal coming after some writes went through.
    const p = await latestChangeId();
    await db.upsertGoal({ name: "X" });
    await db.upsertGoal({ name: "Y" });
    raw.exec("CREATE TRIGGER no BEFORE DELETE ON goals WHEN OLD.name = 'X' BEGIN SELECT RAISE(ABORT, 'refused'); END");
    const b2 = dump();
    await expect(revert({ afterId: p })).rejects.toThrow(/refused/);
    expect(dump()).toEqual(b2);
  });

  it("steps back through changes for Ctrl+Z, skipping what's already undone", async () => {
    const since = await latestChangeId();
    await db.upsertGoal({ name: "One" });
    await db.upsertGoal({ name: "Two" });
    const second = await lastUndoable(since);
    expect(second.title).toBe('Added savings goal "Two"');
    await revert({ batch: second.batch });
    const first = await lastUndoable(since);
    expect(first.title).toBe('Added savings goal "One"');
    await revert({ batch: first.batch });
    expect(await lastUndoable(since)).toBe(null);
  });
});
