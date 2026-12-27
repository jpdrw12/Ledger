import { describe, it, expect } from "vitest";
import {
  computeLedger,
  projectLedger,
  whatIfComparison,
  averageNetChange,
  planTransfer,
  computeGoalBalances,
  latestAccountBalances,
  money,
  nextMonthLabel,
  currentMonthLabel,
  computeDueDate,
  dueDayForSlot,
  spendingByCategory,
  categorySnapshotsByMonth,
  debtCategorySnapshotsByLabel,
  recentCategoryAverage,
  budgetOverUnderHistory,
  budgetPaceAlerts,
  effectiveBudget,
  monthlyExpenseTotals,
  spendByAccount,
  cardBudgetReport,
  monthlyEndingBalances,
  buildLedgerCsv,
  buildCardCsv,
  budgetReport,
  netWorthSnapshot,
  allBudgetPaceAlerts,
  combinedBudgetReport,
  reconcileTabGroups,
  groupSnapshots,
  investmentValueAsOf,
  investmentGrowth,
  investmentTotalsByMonth,
  dividendTotalsByMonth,
  investmentTotalsForSeries,
  withInvestmentTotals,
  billStatus,
  upcomingBills,
  parseCsv,
  parseExpensesCsv,
  parseActivityCsv,
  resolveActivityRow,
  buildCsvReferenceBlock,
  reconcileTabOrder,
  categoryUsageReport,
  groupCategoryRows,
  sortRows,
  sortByDate,
  mergeCategoryTotals,
  monthsInRange,
  consolidatedSpendingReport,
  billPaymentTotals,
  debtSpendingByCategory,
  debtMonthlyTotals,
  debtSpendByDebt,
  estimateMonthlyInterest,
  debtBudgetReport,
  buildDebtSpendingCsv,
  parseEqBankCardCsv,
  parseCapitalOneCsv,
  suggestCategory,
  matchDebtByCardNo,
  matchMonthByDate,
  parseFlexibleDate,
  resolveImportMonth,
} from "./calc.js";

// computeLedger expects each month in the nested shape loadFullState() builds.
// This helper fills in the empty collections so each test only specifies what
// it cares about.
function makeMonth(id, overrides = {}) {
  return {
    id,
    pay1: { income: 0, incomeAccountId: null, additions: [] },
    pay2: { income: 0, incomeAccountId: null, additions: [] },
    billPayments: [],
    expensesPay1: [],
    expensesPay2: [],
    goalContributions: [],
    debtPayments: [],
    ...overrides,
  };
}

const ACCT_A = { id: "a", startingBalance: 100 };
const ACCT_B = { id: "b", startingBalance: 50 };

describe("computeLedger", () => {
  it("doesn't let an unpaid bill reduce the balance or what carries to the next month", () => {
    const m1 = makeMonth("m1", {
      billPayments: [
        { id: "p", accountId: "a", amountPaid: 30, paid: true },
        { id: "u", accountId: "a", amountPaid: 50, paid: false },
      ],
    });
    const before = computeLedger([m1, makeMonth("m2")], [ACCT_A, ACCT_B]);
    expect(before.m1.byAccount.a).toMatchObject({ outflow: 30, carryOut: 70, unpaid: 50, afterBills: 20 });
    expect(before.m1.consolidatedCarryOut).toBe(120);
    expect(before.m1.consolidatedAfterBills).toBe(70);
    expect(before.m2.byAccount.a.carryIn).toBe(70);
    // Still reported as a bill of that month, paid or not.
    expect(before.m1.totalBills).toBe(80);

    // Paying it later comes out of its own month and flows forward.
    m1.billPayments[1].paid = true;
    const after = computeLedger([m1, makeMonth("m2")], [ACCT_A, ACCT_B]);
    expect(after.m1.consolidatedCarryOut).toBe(70);
    expect(after.m2.byAccount.a.carryIn).toBe(20);
  });

  it("carries starting balances through an empty month", () => {
    const ledger = computeLedger([makeMonth("m1")], [ACCT_A, ACCT_B]);
    expect(ledger.m1.byAccount.a.carryOut).toBe(100);
    expect(ledger.m1.byAccount.b.carryOut).toBe(50);
    expect(ledger.m1.consolidatedCarryOut).toBe(150);
  });

  it("applies income, bills, expenses, goals, and debt payments to the right account", () => {
    const month = makeMonth("m1", {
      pay1: { income: 2000, incomeAccountId: "a", additions: [{ accountId: "a", amount: 100 }] },
      pay2: { income: 1000, incomeAccountId: "b", additions: [] },
      billPayments: [{ accountId: "a", amountPaid: 300, paid: true }],
      expensesPay1: [{ accountId: "a", amount: 50 }],
      expensesPay2: [{ accountId: "b", amount: 25 }],
      goalContributions: [{ accountId: "a", amount: 200 }],
      debtPayments: [{ accountId: "b", amount: 150 }],
    });
    const ledger = computeLedger([month], [ACCT_A, ACCT_B]);

    // a: 100 + 2000 + 100(addition) - 300(bill) - 50(exp) - 200(goal) = 1650
    expect(ledger.m1.byAccount.a.carryOut).toBe(1650);
    // b: 50 + 1000 - 25(exp) - 150(debt) = 875
    expect(ledger.m1.byAccount.b.carryOut).toBe(875);

    expect(ledger.m1.totalIncome).toBe(3000);
    expect(ledger.m1.totalAdditions).toBe(100);
    expect(ledger.m1.totalBills).toBe(300);
    expect(ledger.m1.totalExpensesPay1).toBe(50);
    expect(ledger.m1.totalExpensesPay2).toBe(25);
    expect(ledger.m1.totalGoals).toBe(200);
    expect(ledger.m1.totalDebtPayments).toBe(150);
  });

  it("carries each account's ending balance into the next month independently", () => {
    const m1 = makeMonth("m1", {
      pay1: { income: 500, incomeAccountId: "a", additions: [] },
      pay2: { income: 0, incomeAccountId: "b", additions: [] },
    });
    const m2 = makeMonth("m2", {
      billPayments: [{ accountId: "a", amountPaid: 200, paid: true }],
    });
    const ledger = computeLedger([m1, m2], [ACCT_A, ACCT_B]);

    expect(ledger.m1.byAccount.a.carryOut).toBe(600); // 100 + 500
    expect(ledger.m2.byAccount.a.carryIn).toBe(600);
    expect(ledger.m2.byAccount.a.carryOut).toBe(400); // 600 - 200
    expect(ledger.m2.byAccount.b.carryOut).toBe(50); // untouched
  });

  it("ignores money tagged to an account that doesn't exist", () => {
    const month = makeMonth("m1", {
      billPayments: [{ accountId: "ghost", amountPaid: 9999 }],
    });
    const ledger = computeLedger([month], [ACCT_A]);
    expect(ledger.m1.byAccount.a.carryOut).toBe(100); // unaffected
  });

  it("treats missing optional collections as empty (back-compat with pre-debt months)", () => {
    const bare = {
      id: "m1",
      pay1: { income: 0, incomeAccountId: "a", additions: [] },
      pay2: { income: 0, incomeAccountId: "b", additions: [] },
      billPayments: [],
      expensesPay1: [],
      expensesPay2: [],
      // no goalContributions, no debtPayments
    };
    const ledger = computeLedger([bare], [ACCT_A]);
    expect(ledger.m1.totalGoals).toBe(0);
    expect(ledger.m1.totalDebtPayments).toBe(0);
    expect(ledger.m1.byAccount.a.carryOut).toBe(100);
  });

  // An account flagged excludeFromTotal (e.g. a prepaid spending card) keeps its
  // own tracked balance but is left out of the consolidated total.
  it("excludes flagged accounts from the consolidated total but still tracks them", () => {
    const card = { id: "card", startingBalance: 0, excludeFromTotal: true };
    // Load the card from A (transfer), then spend on the card (expense).
    const month = makeMonth("m1", {
      transfers: [{ id: "t1", fromAccountId: "a", toAccountId: "card", amount: 40 }],
      expensesPay1: [{ accountId: "card", amount: 15 }],
    });
    const ledger = computeLedger([month], [ACCT_A, card]);
    expect(ledger.m1.byAccount.a.carryOut).toBe(60); // 100 - 40 load
    expect(ledger.m1.byAccount.card.carryOut).toBe(25); // 40 load - 15 spend
    // Consolidated excludes the card: only A counts. Loading dropped it to 60;
    // card spending does not touch it again (no double count).
    expect(ledger.m1.consolidatedCarryOut).toBe(60);
  });

  // Transfers move money between accounts without changing the consolidated total.
  it("shifts balance between accounts on a transfer, net-zero to the total", () => {
    const month = makeMonth("m1", {
      transfers: [{ id: "t1", fromAccountId: "a", toAccountId: "b", amount: 40 }],
    });
    const ledger = computeLedger([month], [ACCT_A, ACCT_B]);
    expect(ledger.m1.byAccount.a.carryOut).toBe(60); // 100 - 40
    expect(ledger.m1.byAccount.b.carryOut).toBe(90); // 50 + 40
    expect(ledger.m1.consolidatedCarryOut).toBe(150); // unchanged
  });

  it("ignores a transfer referencing an unknown account", () => {
    const month = makeMonth("m1", {
      transfers: [{ id: "t1", fromAccountId: "a", toAccountId: "ghost", amount: 40 }],
    });
    const ledger = computeLedger([month], [ACCT_A, ACCT_B]);
    // Source still debited; credit to a non-existent account is dropped.
    expect(ledger.m1.byAccount.a.carryOut).toBe(60);
    expect(ledger.m1.consolidatedCarryOut).toBe(110);
  });

  // A dual-slot bill produces an independent bill_payment in each pay slot.
  // The ledger sums every bill payment regardless of slot, so both must hit
  // the account — slot is a presentation concern only.
  it("counts both payments of a bill assigned to Pay 1 and Pay 2", () => {
    const month = makeMonth("m1", {
      billPayments: [
        { billId: "b1", accountId: "a", amountPaid: 300, slot: 1, paid: true },
        { billId: "b1", accountId: "a", amountPaid: 300, slot: 2, paid: true },
      ],
    });
    const ledger = computeLedger([month], [ACCT_A]);
    expect(ledger.m1.totalBills).toBe(600);
    // 100 starting - 300 - 300 = -500
    expect(ledger.m1.byAccount.a.carryOut).toBe(-500);
  });
});

describe("planTransfer", () => {
  const A = { kind: "account", id: "a" };
  const B = { kind: "account", id: "b" };
  const G = { kind: "goal", id: "g" };
  const G2 = { kind: "goal", id: "g2" };

  it("account -> account becomes a transfer record", () => {
    expect(planTransfer(A, B, 100)).toEqual({ type: "transfer", fromAccountId: "a", toAccountId: "b", amount: 100 });
  });

  it("account <-> goal is invalid here (handled by Savings contributions)", () => {
    expect(planTransfer(A, G, 100).type).toBe("invalid");
    expect(planTransfer(G, A, 100).type).toBe("invalid");
  });

  it("goal -> goal becomes a goal-transfer record", () => {
    expect(planTransfer(G, G2, 100)).toEqual({ type: "goal-transfer", fromGoalId: "g", toGoalId: "g2", amount: 100 });
  });

  it("identical endpoints and incomplete endpoints are invalid", () => {
    expect(planTransfer(A, A, 100).type).toBe("invalid");
    expect(planTransfer(A, null, 100).type).toBe("invalid");
  });
});

describe("card-scoped spending aggregation", () => {
  // Two accounts: main "a" and card "card" (excluded from total).
  const months = [
    makeMonth("m1", {
      monthLabel: "June 2026",
      expensesPay1: [
        { id: "e1", category: "Groceries", amount: 100, accountId: "a" },
        { id: "e2", category: "Groceries", amount: 40, accountId: "card" },
      ],
      expensesPay2: [{ id: "e3", category: "Gas", amount: 25, accountId: "card" }],
    }),
    makeMonth("m2", {
      monthLabel: "July 2026",
      expensesPay1: [{ id: "e4", category: "Dining", amount: 60, accountId: "card" }],
    }),
  ];

  it("spendingByCategory can include or exclude accounts", () => {
    const cardOnly = spendingByCategory(months, { include: new Set(["card"]) });
    expect(cardOnly).toEqual([
      { category: "Dining", total: 60 },
      { category: "Groceries", total: 40 },
      { category: "Gas", total: 25 },
    ]);
    const mainOnly = spendingByCategory(months, { exclude: new Set(["card"]) });
    expect(mainOnly).toEqual([{ category: "Groceries", total: 100 }]);
    // No filter = everything (back-compat).
    expect(spendingByCategory(months).reduce((s, c) => s + c.total, 0)).toBe(225);
  });

  it("monthlyExpenseTotals sums per month for the included accounts", () => {
    const series = monthlyExpenseTotals(months, { include: new Set(["card"]) });
    expect(series).toEqual([
      { id: "m1", label: "June 2026", value: 65 }, // 40 + 25
      { id: "m2", label: "July 2026", value: 60 },
    ]);
  });

  it("spendByAccount totals per account", () => {
    const rows = spendByAccount(months, ["a", "card"]);
    expect(rows).toEqual([
      { accountId: "card", total: 125 }, // 40 + 25 + 60
      { accountId: "a", total: 100 },
    ]);
  });

  it("computeLedger excludes card expenses from the expense totals but still draws down the card", () => {
    const card = { id: "card", startingBalance: 200, excludeFromTotal: true };
    const ledger = computeLedger([months[0]], [ACCT_A, card]);
    expect(ledger.m1.totalExpensesPay1).toBe(100); // only main "a" (the 40 card expense excluded)
    expect(ledger.m1.totalExpensesPay2).toBe(0); // the 25 was a card expense
    expect(ledger.m1.byAccount.card.carryOut).toBe(135); // 200 - 40 - 25 still drawn down
  });
});

describe("cardBudgetReport", () => {
  const cardIds = new Set(["card"]);
  const month = makeMonth("m1", {
    expensesPay1: [
      { id: "e1", category: "Groceries", amount: 210, accountId: "card" },
      { id: "e2", category: "Gas", amount: 95, accountId: "card" },
      { id: "e3", category: "Groceries", amount: 999, accountId: "a" }, // main account — ignored
    ],
  });
  const budgets = [
    { category: "", amount: 500 }, // '' = total monthly allowance
    { category: "Groceries", amount: 300 },
    { category: "Gas", amount: 80 },
  ];

  it("reports total allowance and per-category spent vs budget for one month", () => {
    const r = cardBudgetReport(month, budgets, cardIds);
    expect(r.total).toEqual({ budget: 500, spent: 305 }); // 210 + 95
    expect(r.categories).toEqual([
      { category: "Gas", budget: 80, spent: 95 }, // over
      { category: "Groceries", budget: 300, spent: 210 },
    ]);
  });

  it("handles no budgets and no month gracefully", () => {
    expect(cardBudgetReport(month, [], cardIds)).toEqual({ total: null, categories: [] });
    expect(cardBudgetReport(null, budgets, cardIds).total).toEqual({ budget: 500, spent: 0 });
  });

  it("matches a budget category to actual spending regardless of case", () => {
    const mixedCaseMonth = makeMonth("m1", {
      expensesPay1: [{ id: "e1", category: "groceries", amount: 50, accountId: "card" }],
    });
    const r = cardBudgetReport(mixedCaseMonth, [{ category: "Groceries", amount: 300 }], cardIds);
    expect(r.categories).toEqual([{ category: "Groceries", budget: 300, spent: 50 }]);
  });

  describe("group-aware budgeting", () => {
    const groups = [{ id: "g1", source: "expenses", name: "Food" }];
    const groupMembers = [
      { source: "expenses", category: "Groceries", groupId: "g1" },
      { source: "expenses", category: "Gas", groupId: "g1" },
    ];
    const groupBudgets = [{ groupId: "g1", amount: 350 }];

    it("rolls grouped categories into one group row instead of listing them individually", () => {
      const r = cardBudgetReport(month, budgets, cardIds, null, groups, groupMembers, groupBudgets);
      expect(r.categories).toEqual([
        {
          category: "Food",
          groupId: "g1",
          budget: 350,
          spent: 305, // 210 groceries + 95 gas
          members: [
            { category: "Groceries", spent: 210 },
            { category: "Gas", spent: 95 },
          ],
        },
      ]);
    });

    it("leaves an ungrouped category with its own individual row", () => {
      const soloMonth = makeMonth("m1", { expensesPay1: [{ id: "e1", category: "Streaming", amount: 15, accountId: "card" }] });
      const soloBudgets = [{ category: "Streaming", amount: 20 }, { category: "Groceries", amount: 300 }];
      const r = cardBudgetReport(soloMonth, soloBudgets, cardIds, null, groups, groupMembers, groupBudgets);
      // Groceries is grouped (rolls into Food, $0 spent this month); Streaming stays individual.
      expect(r.categories.find((c) => c.category === "Streaming")).toEqual({ category: "Streaming", budget: 20, spent: 15 });
      expect(r.categories.find((c) => c.category === "Food")).toMatchObject({ budget: 350, spent: 0 });
    });

    it("a group with no budget set doesn't appear as a row at all", () => {
      const r = cardBudgetReport(month, budgets, cardIds, null, groups, groupMembers, []);
      expect(r.categories.find((c) => c.category === "Food")).toBeUndefined();
    });
  });
});

describe("groupSnapshots", () => {
  const groups = [{ id: "g1", source: "expenses", name: "Food" }];
  const groupMembers = [
    { source: "expenses", category: "Groceries", groupId: "g1" },
    { source: "expenses", category: "Gas", groupId: "g1" },
  ];
  const snapshots = [
    { label: "Mar", totals: { Groceries: 100, Gas: 40, Streaming: 15 } },
    { label: "Apr", totals: { Groceries: 120 } },
  ];

  it("sums grouped categories under the group's name, leaves ungrouped categories alone", () => {
    expect(groupSnapshots(snapshots, groups, groupMembers)).toEqual([
      { label: "Mar", totals: { Food: 140, Streaming: 15 } },
      { label: "Apr", totals: { Food: 120 } },
    ]);
  });

  it("passes snapshots through unchanged when there are no groups", () => {
    expect(groupSnapshots(snapshots, [], [])).toEqual(snapshots);
  });
});

describe("goal -> goal transfer effect on goal balances", () => {
  it("moves balance between goals and leaves the account ledger untouched", () => {
    const month = makeMonth("m1", {
      transfers: [{ id: "t1", fromGoalId: "g1", toGoalId: "g2", amount: 75 }],
    });
    const ledger = computeLedger([month], [ACCT_A, ACCT_B]);
    // No account side -> the consolidated total is unchanged.
    expect(ledger.m1.consolidatedCarryOut).toBe(150);
    const goals = computeGoalBalances([{ id: "g1", startingBalance: 300 }, { id: "g2", startingBalance: 100 }], [month]);
    expect(goals.g1).toBe(225); // 300 - 75
    expect(goals.g2).toBe(175); // 100 + 75
  });
});

describe("account<->goal transfer effect on ledger and goal balance", () => {
  it("account -> goal lowers the consolidated total and raises the goal", () => {
    // Modeled as a positive goal contribution, exactly what planTransfer routes to.
    const month = makeMonth("m1", { goalContributions: [{ id: "c1", goalId: "g", accountId: "a", amount: 200 }] });
    const ledger = computeLedger([month], [ACCT_A, ACCT_B]);
    expect(ledger.m1.byAccount.a.carryOut).toBe(-100); // 100 - 200
    expect(ledger.m1.consolidatedCarryOut).toBe(-50); // 150 - 200
    const goals = computeGoalBalances([{ id: "g", startingBalance: 0 }], [month]);
    expect(goals.g).toBe(200);
  });

  it("goal -> account (negative contribution) raises the total and lowers the goal", () => {
    const month = makeMonth("m1", { goalContributions: [{ id: "c1", goalId: "g", accountId: "a", amount: -200 }] });
    const ledger = computeLedger([month], [ACCT_A, ACCT_B]);
    expect(ledger.m1.consolidatedCarryOut).toBe(350); // 150 + 200
    const goals = computeGoalBalances([{ id: "g", startingBalance: 500 }], [month]);
    expect(goals.g).toBe(300); // 500 - 200
  });
});

describe("averageNetChange", () => {
  it("averages each month's change in consolidated balance", () => {
    // m1: total starts at 150 (100 + 50), +500 income -> ends 650. delta +500.
    const m1 = makeMonth("m1", { pay1: { income: 500, incomeAccountId: "a", additions: [] } });
    // m2: carries in 650, -200 bill -> ends 450. delta -200.
    const m2 = makeMonth("m2", { billPayments: [{ accountId: "a", amountPaid: 200, paid: true }] });
    const ledger = computeLedger([m1, m2], [ACCT_A, ACCT_B]);
    // average of (+500, -200) = +150
    expect(averageNetChange([m1, m2], ledger)).toBe(150);
  });

  it("returns 0 when there are no months", () => {
    expect(averageNetChange([], {})).toBe(0);
  });
});

describe("projectLedger", () => {
  const acct = [{ id: "a", startingBalance: 1000 }];
  const realMonth = makeMonth("m1", {
    monthLabel: "June 2026",
    sequence: 1,
    pay1: { income: 4000, incomeAccountId: "a", additions: [] },
    pay2: { income: 0, incomeAccountId: "a", additions: [] },
    billPayments: [{ billId: "b1", accountId: "a", amountPaid: 1000, slot: 1, paid: true }],
    expensesPay1: [{ category: "Food", amount: 500, accountId: "a" }],
  });
  const bills = [{ id: "b1", name: "Rent", autoAdd: true, addToSlot1: true, addToSlot2: false, defaultAmount: 1000 }];

  it("appends synthetic months that repeat income, bills, and average spend", () => {
    const { months, ledger, projectedIds } = projectLedger([realMonth], acct, bills, { count: 3 });
    expect(projectedIds).toHaveLength(3);
    expect(months).toHaveLength(4);
    // Each projected month: +4000 income - 1000 bill - 500 avg expense = +2500.
    // Real month m1 ends at 1000 + 4000 - 1000 - 500 = 3500.
    expect(ledger.m1.consolidatedCarryOut).toBe(3500);
    expect(ledger["forecast-1"].consolidatedCarryOut).toBe(6000);
    expect(ledger["forecast-3"].consolidatedCarryOut).toBe(11000);
  });

  it("settles outstanding bills once, in the first projected month", () => {
    const owing = { ...realMonth, billPayments: [{ id: "x", billId: "b1", accountId: "a", amountPaid: 1000, slot: 1, paid: false }] };
    const { ledger } = projectLedger([owing], acct, bills, { count: 2 });
    expect(ledger.m1.consolidatedCarryOut).toBe(4500); // not paid yet
    expect(ledger["forecast-1"].consolidatedCarryOut).toBe(6000); // same as if it had been paid
    expect(ledger["forecast-2"].consolidatedCarryOut).toBe(8500);
  });

  it("returns an empty projection when there are no real months", () => {
    const res = projectLedger([], acct, bills, { count: 3 });
    expect(res.projectedIds).toEqual([]);
    expect(res.months).toEqual([]);
  });

  it("applies incomeDelta and expenseDelta to every projected month", () => {
    // Real month m1 ends at 3500 (see prior test). Projected month with
    // +200 income and +100 spending: 3500 + 4200 - 1000 - 600 = 6100.
    const { ledger } = projectLedger([realMonth], acct, bills, { count: 1, incomeDelta: 200, expenseDelta: 100 });
    expect(ledger["forecast-1"].consolidatedCarryOut).toBe(6100);
  });

  it("clamps expenseDelta so projected spending never goes negative", () => {
    const { ledger } = projectLedger([realMonth], acct, bills, { count: 1, expenseDelta: -10000 });
    // Spending floors at 0, so the only outflow is the bill: 3500 + 4000 - 1000 = 6500.
    expect(ledger["forecast-1"].consolidatedCarryOut).toBe(6500);
  });
});

describe("whatIfComparison", () => {
  const acct = [{ id: "a", startingBalance: 1000 }];
  const realMonth = makeMonth("m1", {
    monthLabel: "June 2026",
    sequence: 1,
    pay1: { income: 4000, incomeAccountId: "a", additions: [] },
    pay2: { income: 0, incomeAccountId: "a", additions: [] },
    billPayments: [{ billId: "b1", accountId: "a", amountPaid: 1000, slot: 1 }],
    expensesPay1: [{ category: "Food", amount: 500, accountId: "a" }],
  });
  const bills = [{ id: "b1", name: "Rent", autoAdd: true, addToSlot1: true, addToSlot2: false, defaultAmount: 1000 }];

  it("pairs baseline and scenario balances for each projected month", () => {
    const { rows } = whatIfComparison([realMonth], acct, bills, { count: 2, incomeDelta: 200 });
    expect(rows).toHaveLength(2);
    expect(rows[0].baseline).toBe(6000);
    expect(rows[0].scenario).toBe(6200);
    expect(rows[1].baseline).toBe(8500);
    expect(rows[1].scenario).toBe(8900);
  });

  it("scenario matches baseline when no deltas are given", () => {
    const { rows } = whatIfComparison([realMonth], acct, bills, { count: 2 });
    rows.forEach((r) => expect(r.scenario).toBe(r.baseline));
  });

  it("returns no rows when there are no real months", () => {
    const { rows } = whatIfComparison([], acct, bills, { count: 3 });
    expect(rows).toEqual([]);
  });
});

describe("computeGoalBalances", () => {
  it("sums contributions onto each goal's starting balance", () => {
    const goals = [{ id: "g1", startingBalance: 1000 }, { id: "g2", startingBalance: 0 }];
    const months = [
      makeMonth("m1", { goalContributions: [{ goalId: "g1", amount: 200 }, { goalId: "g2", amount: 50 }] }),
      makeMonth("m2", { goalContributions: [{ goalId: "g1", amount: 300 }] }),
    ];
    const totals = computeGoalBalances(goals, months);
    expect(totals.g1).toBe(1500);
    expect(totals.g2).toBe(50);
  });

  it("ignores contributions to unknown goals", () => {
    const totals = computeGoalBalances(
      [{ id: "g1", startingBalance: 0 }],
      [makeMonth("m1", { goalContributions: [{ goalId: "gone", amount: 100 }] })]
    );
    expect(totals.g1).toBe(0);
  });

  it("treats a negative contribution as a withdrawal", () => {
    const totals = computeGoalBalances(
      [{ id: "g1", startingBalance: 500 }],
      [makeMonth("m1", { goalContributions: [{ goalId: "g1", amount: 200 }, { goalId: "g1", amount: -300 }] })]
    );
    expect(totals.g1).toBe(400); // 500 + 200 - 300
  });

  it("counts interest/dividend entries toward the goal balance", () => {
    const totals = computeGoalBalances(
      [{ id: "g1", startingBalance: 1000 }],
      [makeMonth("m1", {
        goalContributions: [
          { goalId: "g1", amount: 200, accountId: "a" },
          { goalId: "g1", amount: 5.25, accountId: null, kind: "interest" },
        ],
      })]
    );
    expect(totals.g1).toBe(1205.25); // 1000 + 200 contribution + 5.25 interest
  });
});

describe("interest/dividend goal entries in the ledger", () => {
  it("raises the goal balance without drawing down any account or the savings total", () => {
    const month = makeMonth("m1", {
      goalContributions: [
        { goalId: "g1", amount: 100, accountId: "a" }, // real contribution: account outflow
        { goalId: "g1", amount: 7.5, accountId: null, kind: "interest" }, // no account
      ],
    });
    const ledger = computeLedger([month], [ACCT_A, ACCT_B]);
    // Only the contribution leaves the account; interest touches nothing.
    expect(ledger.m1.byAccount.a.outflow).toBe(100);
    // "Savings contributions" total excludes interest.
    expect(ledger.m1.totalGoals).toBe(100);
  });
});

describe("goal withdrawal in the ledger", () => {
  it("a negative goal contribution returns money to its account", () => {
    const month = makeMonth("m1", {
      goalContributions: [{ accountId: "a", amount: -150 }],
    });
    const ledger = computeLedger([month], [ACCT_A]);
    // outflow of -150 means +150 back to the account: 100 - (-150) = 250
    expect(ledger.m1.byAccount.a.carryOut).toBe(250);
    expect(ledger.m1.totalGoals).toBe(-150);
  });
});

describe("spendingByCategory", () => {
  it("groups expenses by category across months, biggest first", () => {
    const months = [
      makeMonth("m1", { expensesPay1: [{ category: "Groceries", amount: 100 }], expensesPay2: [{ category: "Gas", amount: 40 }] }),
      makeMonth("m2", { expensesPay1: [{ category: "Groceries", amount: 60 }] }),
    ];
    expect(spendingByCategory(months)).toEqual([
      { category: "Groceries", total: 160 },
      { category: "Gas", total: 40 },
    ]);
  });

  it("rolls blank categories under Uncategorized", () => {
    const months = [makeMonth("m1", { expensesPay1: [{ category: "", amount: 25 }, { category: "  ", amount: 5 }] })];
    expect(spendingByCategory(months)).toEqual([{ category: "Uncategorized", total: 30 }]);
  });

  it("merges categories that differ only by case, keeping the first-seen casing for display", () => {
    const months = [
      makeMonth("m1", { expensesPay1: [{ category: "Groceries", amount: 100 }] }),
      makeMonth("m2", { expensesPay1: [{ category: "groceries", amount: 40 }, { category: "GROCERIES", amount: 10 }] }),
    ];
    expect(spendingByCategory(months)).toEqual([{ category: "Groceries", total: 150 }]);
  });

  it("omits bill payments by default, includes only paid ones when bills is passed", () => {
    const bills = [{ id: "b1", category: "Utilities" }];
    const months = [
      makeMonth("m1", {
        expensesPay1: [{ category: "Groceries", amount: 20 }],
        billPayments: [
          { billId: "b1", amountPaid: 75, paid: true, accountId: "card" },
          { billId: "b1", amountPaid: 30, paid: false, accountId: "card" }, // not yet paid — excluded either way
        ],
      }),
    ];
    // No bills param: original behavior, bill payments invisible regardless of paid status.
    expect(spendingByCategory(months)).toEqual([{ category: "Groceries", total: 20 }]);
    // With bills: the paid one joins in under the bill's own category; the unpaid one still doesn't.
    expect(spendingByCategory(months, undefined, bills)).toEqual([
      { category: "Utilities", total: 75 },
      { category: "Groceries", total: 20 },
    ]);
  });
});

describe("monthlyEndingBalances", () => {
  it("returns the consolidated ending balance per month in order", () => {
    const months = [
      makeMonth("m1", { pay1: { income: 500, incomeAccountId: "a", additions: [] }, pay2: { income: 0, incomeAccountId: "b", additions: [] } }),
      makeMonth("m2", { billPayments: [{ accountId: "a", amountPaid: 100, paid: true }] }),
    ];
    const ledger = computeLedger(months, [ACCT_A, ACCT_B]);
    expect(monthlyEndingBalances(months, ledger)).toEqual([
      { id: "m1", label: undefined, value: 650 }, // 150 + 500
      { id: "m2", label: undefined, value: 550 }, // 650 - 100
    ]);
  });
});

describe("parseCsv", () => {
  it("handles quoted fields with commas and escaped quotes", () => {
    expect(parseCsv('a,"b,c","d""e"\n1,2,3')).toEqual([["a", "b,c", 'd"e'], ["1", "2", "3"]]);
  });
});

describe("parseExpensesCsv", () => {
  it("reads a Category/Amount/Tag header in any order, magnitudes for amounts", () => {
    const csv = "Amount,Category,Tag\n-120,Groceries,food\n-40,Gas,";
    expect(parseExpensesCsv(csv)).toEqual([
      { category: "Groceries", amount: 120, tag: "food", account: "", debt: "", month: "", date: "" },
      { category: "Gas", amount: 40, tag: "", account: "", debt: "", month: "", date: "" },
    ]);
  });

  it("falls back to column order when there's no header", () => {
    expect(parseExpensesCsv("Groceries,55\nGas,30")).toEqual([
      { category: "Groceries", amount: 55, tag: "", account: "", debt: "", month: "", date: "" },
      { category: "Gas", amount: 30, tag: "", account: "", debt: "", month: "", date: "" },
    ]);
  });

  it("skips blank rows and ignores currency symbols/separators", () => {
    expect(parseExpensesCsv('Category,Amount\nGroceries,"$1,200.50"\n\n')).toEqual([
      { category: "Groceries", amount: 1200.5, tag: "", account: "", debt: "", month: "", date: "" },
    ]);
  });

  it("reads optional Account and Debt columns for the Card/Debt spending imports", () => {
    const csv = "Category,Amount,Account,Debt\nCoffee,4.50,Visa card,\nShopping,60,,Store Card\n";
    expect(parseExpensesCsv(csv)).toEqual([
      { category: "Coffee", amount: 4.5, tag: "", account: "Visa card", debt: "", month: "", date: "" },
      { category: "Shopping", amount: 60, tag: "", account: "", debt: "Store Card", month: "", date: "" },
    ]);
  });

  it("reads an optional Month column for the header-level cross-month imports", () => {
    const csv = "Category,Amount,Month\nCoffee,4.50,January 2026\n";
    expect(parseExpensesCsv(csv)).toEqual([
      { category: "Coffee", amount: 4.5, tag: "", account: "", debt: "", month: "January 2026", date: "" },
    ]);
  });

  it("skips comment lines (first cell starts with #), so a reference block never imports as data", () => {
    const csv = "Category,Amount\nCoffee,4.50\n\n# Available accounts: Checking, Visa card\n# Available months: January 2026\n";
    expect(parseExpensesCsv(csv)).toEqual([{ category: "Coffee", amount: 4.5, tag: "", account: "", debt: "", month: "", date: "" }]);
  });
});

describe("buildCsvReferenceBlock", () => {
  it("formats each section as a single '# Available X: a, b, c' comment line", () => {
    const block = buildCsvReferenceBlock([
      { label: "accounts", names: ["Checking", "Visa card"] },
      { label: "months", names: ["January 2026", "February 2026"] },
    ]);
    expect(block).toBe("\n# Available accounts: Checking, Visa card\n# Available months: January 2026, February 2026\n");
  });

  it("omits sections with no names, and returns '' when nothing has names", () => {
    expect(buildCsvReferenceBlock([{ label: "accounts", names: ["Checking"] }, { label: "debts", names: [] }])).toBe(
      "\n# Available accounts: Checking\n"
    );
    expect(buildCsvReferenceBlock([{ label: "debts", names: [] }])).toBe("");
    expect(buildCsvReferenceBlock([])).toBe("");
  });
});

describe("reconcileTabOrder", () => {
  const defaultOrder = ["months", "card", "bills", "goals"];

  it("returns the saved order unchanged when it already matches the known set", () => {
    expect(reconcileTabOrder(["goals", "months", "card", "bills"], defaultOrder)).toEqual(["goals", "months", "card", "bills"]);
  });

  it("drops ids no longer in the known set (a tab removed since the save)", () => {
    expect(reconcileTabOrder(["oldtab", "months", "card", "bills", "goals"], defaultOrder)).toEqual(["months", "card", "bills", "goals"]);
  });

  it("inserts ids missing from the saved order near their default-order neighbor (a tab added since the save)", () => {
    // Both missing ids ("bills", "goals") come after "card" in defaultOrder
    // and before nothing else present in the saved order — so they land
    // right after "card", ahead of "months" rather than trailing it.
    expect(reconcileTabOrder(["card", "months"], defaultOrder)).toEqual(["card", "bills", "goals", "months"]);
  });

  it("inserts a missing tab near its default-order neighbor instead of always at the very end", () => {
    // "card" is missing here — its default position is right after "months",
    // which is present, so it should land there, not after "goals".
    expect(reconcileTabOrder(["months", "bills", "goals"], defaultOrder)).toEqual(["months", "card", "bills", "goals"]);
  });

  it("falls back to defaultOrder untouched for anything that isn't an array (malformed/missing localStorage)", () => {
    expect(reconcileTabOrder(null, defaultOrder)).toEqual(defaultOrder);
    expect(reconcileTabOrder(undefined, defaultOrder)).toEqual(defaultOrder);
    expect(reconcileTabOrder("months,card", defaultOrder)).toEqual(defaultOrder);
    expect(reconcileTabOrder({}, defaultOrder)).toEqual(defaultOrder);
  });

  it("ignores non-string entries and duplicates in the saved order", () => {
    expect(reconcileTabOrder(["months", 42, "months", "card"], defaultOrder)).toEqual(["months", "card", "bills", "goals"]);
  });
});

describe("reconcileTabGroups", () => {
  const known = new Set(["card", "bills", "goals", "debts"]);

  it("keeps a group with 2+ live members and its name", () => {
    const result = reconcileTabGroups({ card: "g1", bills: "g1" }, { g1: "Spending" }, known);
    expect(result).toEqual({ membership: { card: "g1", bills: "g1" }, names: { g1: "Spending" } });
  });

  it("drops a tab id no longer known (a tab removed since the save)", () => {
    const result = reconcileTabGroups({ card: "g1", bills: "g1", oldtab: "g1" }, { g1: "Spending" }, known);
    expect(result.membership).toEqual({ card: "g1", bills: "g1" });
  });

  it("dissolves a group left with fewer than 2 members, garbage-collecting its name", () => {
    // "oldtab" isn't known, so g1 is left with just "card" — not a group anymore.
    const result = reconcileTabGroups({ card: "g1", oldtab: "g1" }, { g1: "Spending" }, known);
    expect(result).toEqual({ membership: {}, names: {} });
  });

  it("drops a name with no corresponding live group", () => {
    const result = reconcileTabGroups({ card: "g1", bills: "g1" }, { g1: "Spending", g2: "Orphaned" }, known);
    expect(result.names).toEqual({ g1: "Spending" });
  });

  it("handles missing/malformed membership or names gracefully", () => {
    expect(reconcileTabGroups(null, null, known)).toEqual({ membership: {}, names: {} });
    expect(reconcileTabGroups(undefined, undefined, known)).toEqual({ membership: {}, names: {} });
  });
});

describe("categoryUsageReport", () => {
  it("counts rows per exact literal category and flags which ones have a budget", () => {
    const rows = [{ category: "Groceries" }, { category: "Groceries" }, { category: "Gas" }];
    const budgets = [{ category: "Gas", amount: 100 }];
    expect(categoryUsageReport(rows, budgets)).toEqual([
      { category: "Gas", count: 1, hasBudget: true },
      { category: "Groceries", count: 2, hasBudget: false },
    ]);
  });

  it("keeps different casings as separate rows instead of merging them (that's the point of this view)", () => {
    const rows = [{ category: "Groceries" }, { category: "groceries" }, { category: "GROCERIES" }];
    const result = categoryUsageReport(rows, []);
    expect(result).toHaveLength(3);
    expect(new Set(result.map((r) => r.category))).toEqual(new Set(["Groceries", "groceries", "GROCERIES"]));
    expect(result.every((r) => r.count === 1 && r.hasBudget === false)).toBe(true);
  });

  it("excludes blank/whitespace-only categories (the Uncategorized bucket)", () => {
    const rows = [{ category: "" }, { category: "   " }, { category: null }, { category: "Rent" }];
    expect(categoryUsageReport(rows, [])).toEqual([{ category: "Rent", count: 1, hasBudget: false }]);
  });

  it("returns an empty list for no rows", () => {
    expect(categoryUsageReport([], [])).toEqual([]);
    expect(categoryUsageReport(undefined, undefined)).toEqual([]);
  });
});

describe("billPaymentTotals", () => {
  const bills = [{ id: "b1", name: "Rent", category: "Housing" }, { id: "b2", name: "Internet", category: "Utilities" }];

  it("sums a bill's paid amounts across months, by billId, carrying its name/category", () => {
    const months = [
      { billPayments: [{ billId: "b1", amountPaid: 500, paid: true }, { billId: "b2", amountPaid: 60, paid: true }] },
      { billPayments: [{ billId: "b1", amountPaid: 500, paid: true }] },
    ];
    expect(billPaymentTotals(months, bills)).toEqual([
      { billId: "b1", name: "Rent", category: "Housing", total: 1000, count: 2 },
      { billId: "b2", name: "Internet", category: "Utilities", total: 60, count: 1 },
    ]);
  });

  it("ignores a bill payment that hasn't been marked paid yet", () => {
    const months = [{ billPayments: [{ billId: "b1", amountPaid: 500, paid: false }] }];
    expect(billPaymentTotals(months, bills)).toEqual([]);
  });

  it("labels a payment whose bill template was since deleted, instead of dropping it", () => {
    const months = [{ billPayments: [{ billId: "gone", amountPaid: 25, paid: true }] }];
    expect(billPaymentTotals(months, bills)).toEqual([{ billId: "gone", name: "Deleted bill", category: "", total: 25, count: 1 }]);
  });

  it("handles empty/missing input", () => {
    expect(billPaymentTotals([], bills)).toEqual([]);
    expect(billPaymentTotals(undefined, undefined)).toEqual([]);
  });
});

describe("mergeCategoryTotals", () => {
  it("sums amounts for the same category name across every list given", () => {
    const expenses = [{ category: "Groceries", total: 60 }, { category: "Gas", total: 40 }];
    const card = [{ category: "Groceries", total: 20 }];
    const debt = [{ category: "Shopping", total: 15 }];
    expect(mergeCategoryTotals(expenses, card, debt)).toEqual([
      { category: "Groceries", total: 80 },
      { category: "Gas", total: 40 },
      { category: "Shopping", total: 15 },
    ]);
  });

  it("merges case-insensitively, keeping the first-seen casing for display", () => {
    const a = [{ category: "groceries", total: 10 }];
    const b = [{ category: "Groceries", total: 5 }];
    expect(mergeCategoryTotals(a, b)).toEqual([{ category: "groceries", total: 15 }]);
  });

  it("sorts the merged result highest total first", () => {
    const result = mergeCategoryTotals([{ category: "Small", total: 5 }, { category: "Big", total: 50 }]);
    expect(result.map((r) => r.category)).toEqual(["Big", "Small"]);
  });

  it("handles empty/missing lists", () => {
    expect(mergeCategoryTotals()).toEqual([]);
    expect(mergeCategoryTotals([], undefined, [{ category: "X", total: 1 }])).toEqual([{ category: "X", total: 1 }]);
  });
});

describe("monthsInRange", () => {
  const months = ["Jan 2026", "Feb 2026", "Mar 2026", "Apr 2026"].map((monthLabel, i) => makeMonth(`m${i}`, { monthLabel }));

  it("returns the inclusive slice between two labels", () => {
    expect(monthsInRange(months, "Feb 2026", "Mar 2026").map((m) => m.monthLabel)).toEqual(["Feb 2026", "Mar 2026"]);
  });

  it("handles the bounds given in either order", () => {
    expect(monthsInRange(months, "Mar 2026", "Feb 2026").map((m) => m.monthLabel)).toEqual(["Feb 2026", "Mar 2026"]);
  });

  it("treats a missing 'from' as open at the start", () => {
    expect(monthsInRange(months, null, "Feb 2026").map((m) => m.monthLabel)).toEqual(["Jan 2026", "Feb 2026"]);
  });

  it("treats a missing 'to' as open at the end", () => {
    expect(monthsInRange(months, "Mar 2026", null).map((m) => m.monthLabel)).toEqual(["Mar 2026", "Apr 2026"]);
  });

  it("returns every month when both bounds are omitted", () => {
    expect(monthsInRange(months, null, null)).toHaveLength(4);
  });

  it("returns [] for a label that isn't found, rather than falling back to all months", () => {
    expect(monthsInRange(months, "Dec 2025", "Feb 2026")).toEqual([]);
  });

  it("handles a missing months array", () => {
    expect(monthsInRange(undefined, null, null)).toEqual([]);
  });
});

describe("consolidatedSpendingReport", () => {
  const months = [
    makeMonth("m1", { monthLabel: "Jan 2026", expensesPay1: [{ category: "Groceries", amount: 100, accountId: "a" }, { category: "Groceries", amount: 20, accountId: "c" }] }),
    makeMonth("m2", { monthLabel: "Feb 2026", expensesPay1: [{ category: "Groceries", amount: 50, accountId: "a" }] }),
  ];
  const state = {
    months,
    accounts: [{ id: "a" }, { id: "c", excludeFromTotal: true }],
    debtCharges: [
      { debtId: "d1", monthLabel: "Jan 2026", category: "Groceries", amount: 10 },
      { debtId: "d1", monthLabel: "Feb 2026", category: "Gas", amount: 5 },
    ],
    bills: [],
  };

  it("merges Expense, Card, and Debt Spending by category name, over every month by default", () => {
    const report = consolidatedSpendingReport(state);
    // Groceries: 100+50 (Expense) + 20 (Card) + 10 (Debt) = 180; Gas: 5 (Debt).
    expect(report.categories).toEqual([
      { category: "Groceries", total: 180, sources: ["Expenses", "Card Spending", "Debt Spending"] },
      { category: "Gas", total: 5, sources: ["Debt Spending"] },
    ]);
    expect(report.total).toBe(185);
  });

  it("scopes the category totals to a custom date range, but not the trend", () => {
    const report = consolidatedSpendingReport(state, { fromLabel: "Jan 2026", toLabel: "Jan 2026" });
    // Only January's spend now: Groceries 100 (Expense) + 20 (Card) + 10 (Debt) = 130.
    expect(report.categories).toEqual([{ category: "Groceries", total: 130, sources: ["Expenses", "Card Spending", "Debt Spending"] }]);
    expect(report.total).toBe(130);
    // Trend still covers both months regardless of the category range.
    expect(report.trend.map((t) => t.label)).toEqual(["Jan 2026", "Feb 2026"]);
  });

  it("sums Expense + Card + Debt into one monthly trend value per real month", () => {
    const report = consolidatedSpendingReport(state);
    expect(report.trend).toEqual([
      { id: "m1", label: "Jan 2026", value: 130 }, // 100 + 20 + 10
      { id: "m2", label: "Feb 2026", value: 55 }, // 50 + 0 + 5
    ]);
  });

  it("handles no months at all", () => {
    expect(consolidatedSpendingReport({ months: [], debtCharges: [] })).toEqual({ categories: [], total: 0, trend: [] });
  });
});

describe("groupCategoryRows", () => {
  const rows = [
    { category: "Groceries", count: 3, hasBudget: false },
    { category: "Gas", count: 1, hasBudget: false },
    { category: "Rent", count: 1, hasBudget: true },
  ];
  const groups = [{ id: "g1", name: "Food" }, { id: "g2", name: "Housing" }];
  const members = [
    { category: "Groceries", groupId: "g1" },
    { category: "Rent", groupId: "g2" },
  ];

  it("buckets rows into their assigned group, in the given group order, and puts the rest in ungrouped", () => {
    const result = groupCategoryRows(rows, groups, members);
    expect(result.groups).toEqual([
      { id: "g1", name: "Food", rows: [rows[0]] },
      { id: "g2", name: "Housing", rows: [rows[2]] },
    ]);
    expect(result.ungrouped).toEqual([rows[1]]);
  });

  it("returns an empty group with no rows when nothing's assigned to it", () => {
    const result = groupCategoryRows(rows, [{ id: "g1", name: "Food" }], []);
    expect(result.groups).toEqual([{ id: "g1", name: "Food", rows: [] }]);
    expect(result.ungrouped).toEqual(rows);
  });

  it("puts everything in ungrouped when there are no groups", () => {
    const result = groupCategoryRows(rows, [], []);
    expect(result.groups).toEqual([]);
    expect(result.ungrouped).toEqual(rows);
  });

  it("handles missing inputs", () => {
    expect(groupCategoryRows(undefined, undefined, undefined)).toEqual({ groups: [], ungrouped: [] });
  });
});

describe("sortRows", () => {
  const rows = [
    { category: "Groceries", total: 50, count: 3 },
    { category: "Gas", total: 200, count: 1 },
    { category: "rent", total: 100, count: 5 },
  ];

  it("sorts alphabetically by category, case-insensitively where locale collation applies", () => {
    expect(sortRows(rows, "alpha").map((r) => r.category)).toEqual(["Gas", "Groceries", "rent"]);
  });

  it("sorts alphabetically descending", () => {
    expect(sortRows(rows, "alpha-desc").map((r) => r.category)).toEqual(["rent", "Groceries", "Gas"]);
  });

  it("sorts by total (default valueKey), high to low", () => {
    expect(sortRows(rows, "value-desc").map((r) => r.category)).toEqual(["Gas", "rent", "Groceries"]);
  });

  it("sorts by total, low to high", () => {
    expect(sortRows(rows, "value-asc").map((r) => r.category)).toEqual(["Groceries", "rent", "Gas"]);
  });

  it("sorts by a different valueKey (e.g. count)", () => {
    expect(sortRows(rows, "value-desc", { valueKey: "count" }).map((r) => r.category)).toEqual(["rent", "Groceries", "Gas"]);
  });

  it("returns a shallow copy in original order for an unknown mode, leaving the input untouched", () => {
    const result = sortRows(rows, "none");
    expect(result).toEqual(rows);
    expect(result).not.toBe(rows);
  });

  it("handles a missing rows array", () => {
    expect(sortRows(undefined, "alpha")).toEqual([]);
  });
});

describe("parseActivityCsv", () => {
  it("falls back to the legacy Category,Amount,Tag layout with no Type column — everything is an expense", () => {
    const { rows, skipped } = parseActivityCsv("Groceries,55\nGas,30");
    expect(skipped).toEqual([]);
    expect(rows).toEqual([
      { type: "expense", category: "Groceries", amount: 55, tag: "", account: "", from: "", to: "", goal: "", debt: "", payPeriod: 1 },
      { type: "expense", category: "Gas", amount: 30, tag: "", account: "", from: "", to: "", goal: "", debt: "", payPeriod: 1 },
    ]);
  });

  it("reads a full header and routes each Type to the right shape", () => {
    const csv =
      "Type,Category,Amount,Account,From,To,Goal,Debt,Pay Period\n" +
      "Expense,Groceries,85,Checking,,,,,2\n" +
      "Transfer,,100,,Checking,Savings,,,\n" +
      "Debt Payment,,200,Checking,,,,Visa,\n" +
      "Savings,,75,Checking,,,Emergency Fund,,\n";
    const { rows, skipped } = parseActivityCsv(csv);
    expect(skipped).toEqual([]);
    expect(rows.map((r) => r.type)).toEqual(["expense", "transfer", "debtPayment", "savings"]);
    expect(rows[0]).toMatchObject({ category: "Groceries", amount: 85, account: "Checking", payPeriod: 2 });
    expect(rows[1]).toMatchObject({ amount: 100, from: "Checking", to: "Savings" });
    expect(rows[2]).toMatchObject({ amount: 200, account: "Checking", debt: "Visa" });
    expect(rows[3]).toMatchObject({ amount: 75, account: "Checking", goal: "Emergency Fund" });
  });

  it("treats a blank Type as Expense (so old expense-only templates still work with the header)", () => {
    const { rows } = parseActivityCsv("Type,Category,Amount\n,Groceries,50\n");
    expect(rows).toEqual([
      { type: "expense", category: "Groceries", amount: 50, tag: "", account: "", from: "", to: "", goal: "", debt: "", payPeriod: 1 },
    ]);
  });

  it("reports unrecognized Type values as skipped instead of silently dropping them", () => {
    const { rows, skipped } = parseActivityCsv("Type,Category,Amount\nRefund,Groceries,50\n");
    expect(rows).toEqual([]);
    expect(skipped).toHaveLength(1);
    expect(skipped[0].reason).toMatch(/Unrecognized Type/);
  });
});

describe("resolveActivityRow", () => {
  const accounts = [{ id: "a1", name: "Checking", excludeFromTotal: false }, { id: "a2", name: "Savings", excludeFromTotal: false }];
  const goals = [{ id: "g1", name: "Emergency Fund" }];
  const debts = [{ id: "d1", name: "Visa" }];
  const ctx = { accounts, goals, debts };

  it("expense: resolves a named account, or falls back to the first non-card account", () => {
    const named = resolveActivityRow({ type: "expense", category: "Gas", amount: 40, tag: "", account: "checking", payPeriod: 1 }, ctx);
    expect(named).toEqual({ ok: true, kind: "expense", payPeriod: 1, payload: { category: "Gas", amount: 40, tag: "", accountId: "a1" } });

    const fallback = resolveActivityRow({ type: "expense", category: "Gas", amount: 40, tag: "", account: "", payPeriod: 1 }, ctx);
    expect(fallback.payload.accountId).toBe("a1");
  });

  it("expense: reports an unknown account name instead of silently defaulting", () => {
    const r = resolveActivityRow({ type: "expense", category: "Gas", amount: 40, tag: "", account: "Nope", payPeriod: 1 }, ctx);
    expect(r).toEqual({ ok: false, reason: 'Account "Nope" not found' });
  });

  it("transfer: resolves From/To as either an account or a goal by name", () => {
    const r = resolveActivityRow({ type: "transfer", amount: 100, from: "Checking", to: "Emergency Fund", tag: "" }, ctx);
    expect(r).toEqual({
      ok: true,
      kind: "transfer",
      payload: { fromAccountId: "a1", toAccountId: undefined, fromGoalId: undefined, toGoalId: "g1", amount: 100, note: "" },
    });
  });

  it("transfer: fails when neither endpoint resolves", () => {
    const r = resolveActivityRow({ type: "transfer", amount: 100, from: "", to: "", tag: "" }, ctx);
    expect(r).toEqual({ ok: false, reason: "Transfer needs a From and/or To" });
  });

  it("debtPayment: requires a real debt name, resolves the funding account", () => {
    const ok = resolveActivityRow({ type: "debtPayment", amount: 200, account: "Checking", debt: "Visa" }, ctx);
    expect(ok).toEqual({ ok: true, kind: "debtPayment", payload: { debtId: "d1", amount: 200, accountId: "a1" } });

    const missing = resolveActivityRow({ type: "debtPayment", amount: 200, account: "Checking", debt: "Mastercard" }, ctx);
    expect(missing).toEqual({ ok: false, reason: 'Debt "Mastercard" not found' });
  });

  it("savings: requires a real goal name, resolves the funding account", () => {
    const ok = resolveActivityRow({ type: "savings", amount: 75, account: "Checking", goal: "Emergency Fund" }, ctx);
    expect(ok).toEqual({ ok: true, kind: "savings", payload: { goalId: "g1", amount: 75, accountId: "a1" } });

    const missing = resolveActivityRow({ type: "savings", amount: 75, account: "Checking", goal: "Vacation" }, ctx);
    expect(missing).toEqual({ ok: false, reason: 'Goal "Vacation" not found' });
  });
});

describe("billStatus", () => {
  const today = "2026-06-15";
  const months = [
    makeMonth("m1", {
      billPayments: [
        { dueDate: "2026-06-10", paid: false, amountPaid: 100 }, // overdue
        { dueDate: "2026-06-18", paid: false, amountPaid: 50 },  // due soon (within 7d)
        { dueDate: "2026-06-30", paid: false, amountPaid: 75 },  // later
        { dueDate: "2026-06-05", paid: true, amountPaid: 200 },  // overdue but paid → ignored
        { dueDate: null, paid: false, amountPaid: 25 },           // no due date → ignored
      ],
    }),
  ];

  it("counts overdue and due-soon unpaid bills", () => {
    expect(billStatus(months, today)).toEqual({ overdue: 1, dueSoon: 1 });
  });

  it("respects a custom window", () => {
    expect(billStatus(months, today, 20)).toEqual({ overdue: 1, dueSoon: 2 });
  });
});

describe("upcomingBills", () => {
  const today = "2026-06-15";
  const bills = [{ id: "b1", name: "Rent" }, { id: "b2", name: "Internet" }];
  const months = [
    makeMonth("m1", {
      billPayments: [
        { id: "p1", billId: "b1", dueDate: "2026-06-30", paid: false, amountPaid: 1450 },
        { id: "p2", billId: "b2", dueDate: "2026-06-10", paid: false, amountPaid: 80 },
        { id: "p3", billId: "b1", dueDate: "2026-06-01", paid: true, amountPaid: 1450 }, // paid, excluded
        { id: "p4", billId: "b2", dueDate: null, paid: false, amountPaid: 80 }, // no due date, excluded
      ],
    }),
  ];

  it("returns unpaid bills with a due date, soonest first, flagging overdue ones", () => {
    expect(upcomingBills(months, bills, today)).toEqual([
      { id: "p2", name: "Internet", amount: 80, dueDate: "2026-06-10", overdue: true },
      { id: "p1", name: "Rent", amount: 1450, dueDate: "2026-06-30", overdue: false },
    ]);
  });

  it("respects the limit", () => {
    expect(upcomingBills(months, bills, today, 1)).toHaveLength(1);
  });

  it("falls back to a generic name when the bill template is missing", () => {
    const orphan = [makeMonth("m1", { billPayments: [{ id: "p1", billId: "gone", dueDate: "2026-06-20", paid: false, amountPaid: 10 }] })];
    expect(upcomingBills(orphan, [], today)[0].name).toBe("Bill");
  });
});

describe("netWorthSnapshot", () => {
  it("computes assets (latest ending balance) minus total debts", () => {
    const months = [makeMonth("m1", { pay1: { income: 1000, incomeAccountId: "a", additions: [] }, pay2: { income: 0, incomeAccountId: "b", additions: [] } })];
    const ledger = computeLedger(months, [ACCT_A, ACCT_B]);
    // assets: 150 starting + 1000 = 1150; debts: 400 + 100 = 500; net 650
    const snap = netWorthSnapshot(months, ledger, [{ balance: 400 }, { balance: 100 }]);
    expect(snap).toEqual({ assets: 1150, debt: 500, net: 650 });
  });

  it("is zero assets with no months", () => {
    expect(netWorthSnapshot([], {}, [{ balance: 200 }])).toEqual({ assets: 0, debt: 200, net: -200 });
  });
});

describe("investmentValueAsOf / investmentGrowth / investmentTotalsByMonth", () => {
  const months = [
    { id: "m1", monthLabel: "March 2026" },
    { id: "m2", monthLabel: "April 2026" },
    { id: "m3", monthLabel: "May 2026" },
  ];
  const values = [
    { investmentAccountId: "acct1", monthLabel: "March 2026", value: 1000 },
    { investmentAccountId: "acct1", monthLabel: "May 2026", value: 1200 },
    { investmentAccountId: "acct2", monthLabel: "April 2026", value: 500 },
  ];

  it("carries the most recent recorded value forward when a month has no entry", () => {
    expect(investmentValueAsOf(values, "acct1", months, "m1")).toBe(1000);
    expect(investmentValueAsOf(values, "acct1", months, "m2")).toBe(1000); // no entry for April, carried from March
    expect(investmentValueAsOf(values, "acct1", months, "m3")).toBe(1200);
  });

  it("returns 0 before an account's first recorded value", () => {
    expect(investmentValueAsOf(values, "acct2", months, "m1")).toBe(0);
    expect(investmentValueAsOf(values, "acct2", months, "m2")).toBe(500);
  });

  it("computes $ growth since the previous month, 0 for the first month", () => {
    expect(investmentGrowth(values, "acct1", months)).toEqual([
      { id: "m1", label: "March 2026", value: 1000, growth: 0 },
      { id: "m2", label: "April 2026", value: 1000, growth: 0 },
      { id: "m3", label: "May 2026", value: 1200, growth: 200 },
    ]);
  });

  it("sums every account's carried-forward value per month", () => {
    const accounts = [{ id: "acct1" }, { id: "acct2" }];
    expect(investmentTotalsByMonth(months, values, accounts)).toEqual([
      { id: "m1", label: "March 2026", value: 1000 }, // acct1 1000, acct2 0
      { id: "m2", label: "April 2026", value: 1500 }, // acct1 1000, acct2 500
      { id: "m3", label: "May 2026", value: 1700 }, // acct1 1200, acct2 500
    ]);
  });
});

describe("dividendTotalsByMonth", () => {
  const months = [{ id: "m1", monthLabel: "March 2026" }, { id: "m2", monthLabel: "April 2026" }];
  const dividends = [
    { monthLabel: "March 2026", amount: 10 },
    { monthLabel: "March 2026", amount: 5 },
    { monthLabel: "April 2026", amount: 20 },
  ];

  it("sums dividend payments per real month", () => {
    expect(dividendTotalsByMonth(months, dividends)).toEqual([
      { id: "m1", label: "March 2026", value: 15 },
      { id: "m2", label: "April 2026", value: 20 },
    ]);
  });

  it("is 0 for a month with no dividend entries", () => {
    expect(dividendTotalsByMonth(months, [])).toEqual([
      { id: "m1", label: "March 2026", value: 0 },
      { id: "m2", label: "April 2026", value: 0 },
    ]);
  });
});

describe("investmentTotalsForSeries / withInvestmentTotals", () => {
  const realMonths = [
    { id: "m1", monthLabel: "March 2026" },
    { id: "m2", monthLabel: "April 2026" },
  ];
  const values = [{ investmentAccountId: "acct1", monthLabel: "March 2026", value: 300 }];
  const accounts = [{ id: "acct1" }];

  it("returns null when there are no investment accounts, so callers can omit the line entirely", () => {
    expect(investmentTotalsForSeries(realMonths, realMonths, values, [])).toBeNull();
    expect(investmentTotalsForSeries(realMonths, realMonths, values, null)).toBeNull();
    expect(withInvestmentTotals(realMonths, realMonths, values, [])).toBeNull();
  });

  it("pairs a real month with its own carried-forward total", () => {
    expect(investmentTotalsForSeries(realMonths, realMonths, values, accounts)).toEqual([300, 300]);
  });

  it("holds the latest known real total flat for an id not in realMonths (a forecast month)", () => {
    const series = [...realMonths, { id: "forecast-1" }, { id: "forecast-2" }];
    expect(investmentTotalsForSeries(series, realMonths, values, accounts)).toEqual([300, 300, 300, 300]);
  });

  it("withInvestmentTotals adds each month's carried-forward investment total onto the cash balance", () => {
    const months = [makeMonth("m1", { monthLabel: "March 2026", pay1: { income: 500, incomeAccountId: "a", additions: [] } })];
    const ledger = computeLedger(months, [ACCT_A]);
    const series = monthlyEndingBalances(months, ledger);
    const withInvest = withInvestmentTotals(series, months, values, accounts);
    // cash: 100 starting + 500 = 600; plus 300 invested = 900
    expect(withInvest).toEqual([{ id: "m1", label: "March 2026", value: 900 }]);
  });
});

describe("budgetReport", () => {
  const months = [
    makeMonth("m1", { monthLabel: "May 2026", expensesPay1: [{ category: "Groceries", amount: 999 }] }),
    makeMonth("m2", { monthLabel: "June 2026", expensesPay1: [{ category: "Groceries", amount: 120 }], expensesPay2: [{ category: "Gas", amount: 80 }] }),
  ];

  it("compares the latest month's spend to each budget, over-budget first", () => {
    const report = budgetReport(months, [{ category: "Gas", amount: 60 }, { category: "Groceries", amount: 200 }]);
    expect(report[0]).toEqual({ category: "Gas", budget: 60, actual: 80, remaining: -20, over: true });
    expect(report[1]).toEqual({ category: "Groceries", budget: 200, actual: 120, remaining: 80, over: false });
  });

  it("reports zero actual for a budgeted category with no spend in the latest month", () => {
    const report = budgetReport(months, [{ category: "Dining", amount: 100 }]);
    expect(report[0]).toMatchObject({ category: "Dining", actual: 0, over: false });
  });

  it("handles no months and no budgets", () => {
    expect(budgetReport([], [{ category: "X", amount: 10 }])[0]).toMatchObject({ actual: 0 });
    expect(budgetReport(months, [])).toEqual([]);
  });

  it("matches a budget category to actual spending regardless of case", () => {
    const mixedCaseMonths = [makeMonth("m1", { monthLabel: "June 2026", expensesPay1: [{ category: "groceries", amount: 55 }] })];
    const report = budgetReport(mixedCaseMonths, [{ category: "Groceries", amount: 200 }]);
    expect(report[0]).toMatchObject({ category: "Groceries", actual: 55 });
  });
});

describe("categorySnapshotsByMonth", () => {
  const months = [
    makeMonth("m1", { monthLabel: "May 2026", expensesPay1: [{ category: "Groceries", amount: 100 }] }),
    makeMonth("m2", { monthLabel: "June 2026", expensesPay1: [{ category: "Groceries", amount: 150 }], expensesPay2: [{ category: "Gas", amount: 40 }] }),
  ];

  it("returns one {label, totals} snapshot per month, oldest first, in the given order", () => {
    expect(categorySnapshotsByMonth(months)).toEqual([
      { label: "May 2026", totals: { Groceries: 100 } },
      { label: "June 2026", totals: { Groceries: 150, Gas: 40 } },
    ]);
  });

  it("gives every month an entry even when a category is missing that month (implicit $0)", () => {
    const snaps = categorySnapshotsByMonth(months);
    expect(snaps[0].totals.Gas).toBeUndefined(); // absent, not 0 — callers treat missing as 0
  });

  it("respects a filter (e.g. card-only) the same way spendingByCategory does", () => {
    const cardMonths = [makeMonth("m1", { monthLabel: "May 2026", expensesPay1: [{ category: "Dining", amount: 20, accountId: "card" }, { category: "Groceries", amount: 100, accountId: "bank" }] })];
    const snaps = categorySnapshotsByMonth(cardMonths, { include: new Set(["card"]) });
    expect(snaps[0].totals).toEqual({ Dining: 20 });
  });
});

describe("debtCategorySnapshotsByLabel", () => {
  const charges = [
    { debtId: "d1", monthLabel: "May 2026", category: "Shopping", amount: 60 },
    { debtId: "d1", monthLabel: "June 2026", category: "Shopping", amount: 25 },
    { debtId: "d1", monthLabel: "June 2026", category: "Dining", amount: 15 },
  ];

  it("returns one snapshot per given label, in that order, regardless of charge order", () => {
    expect(debtCategorySnapshotsByLabel(charges, ["May 2026", "June 2026"])).toEqual([
      { label: "May 2026", totals: { Shopping: 60 } },
      { label: "June 2026", totals: { Shopping: 25, Dining: 15 } },
    ]);
  });

  it("gives an empty totals object for a label with no charges", () => {
    expect(debtCategorySnapshotsByLabel(charges, ["July 2026"])).toEqual([{ label: "July 2026", totals: {} }]);
  });
});

describe("recentCategoryAverage", () => {
  const snaps = [
    { label: "Mar", totals: { Groceries: 100 } },
    { label: "Apr", totals: { Groceries: 200 } },
    { label: "May", totals: { Groceries: 300 } },
    { label: "Jun", totals: {} }, // no spend this month — counts as 0, not skipped
  ];

  it("averages the last `count` snapshots, defaulting to 3", () => {
    expect(recentCategoryAverage(snaps, "Groceries")).toBeCloseTo((200 + 300 + 0) / 3);
  });

  it("averages fewer snapshots when there isn't `count` worth of history yet", () => {
    expect(recentCategoryAverage(snaps.slice(0, 2), "Groceries", 3)).toBeCloseTo((100 + 200) / 2);
  });

  it("returns 0 for no history at all", () => {
    expect(recentCategoryAverage([], "Groceries")).toBe(0);
  });

  it("respects a custom count", () => {
    expect(recentCategoryAverage(snaps, "Groceries", 2)).toBeCloseTo((300 + 0) / 2);
  });
});

describe("budgetOverUnderHistory", () => {
  const snaps = [
    { label: "Mar", totals: { Groceries: 100 } },
    { label: "Apr", totals: { Groceries: 250 } },
    { label: "May", totals: { Groceries: 180 } },
  ];

  it("flags each snapshot over/under the given budget, oldest first", () => {
    expect(budgetOverUnderHistory(snaps, "Groceries", 200)).toEqual([
      { label: "Mar", actual: 100, over: false },
      { label: "Apr", actual: 250, over: true },
      { label: "May", actual: 180, over: false },
    ]);
  });

  it("treats a missing category as $0 actual (never over)", () => {
    expect(budgetOverUnderHistory(snaps, "Gas", 50)).toEqual([
      { label: "Mar", actual: 0, over: false },
      { label: "Apr", actual: 0, over: false },
      { label: "May", actual: 0, over: false },
    ]);
  });

  it("never flags over when the budget is 0 (no target set)", () => {
    expect(budgetOverUnderHistory(snaps, "Groceries", 0).every((h) => !h.over)).toBe(true);
  });

  it("respects a custom count, keeping the most recent snapshots", () => {
    expect(budgetOverUnderHistory(snaps, "Groceries", 200, 2)).toEqual([
      { label: "Apr", actual: 250, over: true },
      { label: "May", actual: 180, over: false },
    ]);
  });
});

describe("budgetPaceAlerts", () => {
  // 15 days into a 30-day June: half the month elapsed.
  const midJune = new Date(2026, 5, 15);
  const rows = [
    { category: "Groceries", budget: 400, actual: 300 }, // projects to 600 -> over
    { category: "Gas", budget: 200, actual: 90 }, // projects to 180 -> under
    { category: "Fun money", budget: 100, actual: 55 }, // projects to 110, within 10% threshold -> not flagged
  ];

  it("flags categories whose day-of-month pace projects past budget by more than the threshold", () => {
    const alerts = budgetPaceAlerts(rows, "June 2026", { now: midJune });
    expect(alerts).toEqual([
      { category: "Groceries", budget: 400, actual: 300, projected: 600, overBy: 200 },
    ]);
  });

  it("returns [] when the month label isn't the real current calendar month", () => {
    expect(budgetPaceAlerts(rows, "July 2026", { now: midJune })).toEqual([]);
    expect(budgetPaceAlerts(rows, "Not A Month", { now: midJune })).toEqual([]);
  });

  it("returns [] in the first couple of days of the month (too little signal)", () => {
    expect(budgetPaceAlerts(rows, "June 2026", { now: new Date(2026, 5, 2) })).toEqual([]);
  });

  it("ignores rows with no budget set", () => {
    const noBudget = [{ category: "Misc", budget: 0, actual: 500 }];
    expect(budgetPaceAlerts(noBudget, "June 2026", { now: midJune })).toEqual([]);
  });

  it("sorts multiple alerts by how far over pace they are, worst first", () => {
    const rows2 = [
      { category: "A", budget: 100, actual: 80 }, // projects 160, +60 over
      { category: "B", budget: 100, actual: 200 }, // projects 400, +300 over
    ];
    const alerts = budgetPaceAlerts(rows2, "June 2026", { now: midJune });
    expect(alerts.map((a) => a.category)).toEqual(["B", "A"]);
  });
});

describe("allBudgetPaceAlerts", () => {
  const midJune = new Date(2026, 5, 15);
  // 15 days into June: Groceries (400 budget, 300 spent) projects to 600, over.
  const month = makeMonth("m1", { monthLabel: "June 2026", expensesPay1: [{ category: "Groceries", amount: 300, accountId: "a" }] });

  it("merges pace alerts across expense/card/debt sources, tagged with source", () => {
    const state = {
      months: [month],
      accounts: [{ id: "a" }],
      categoryBudgets: [{ category: "Groceries", amount: 400 }],
      cardBudgets: [],
      debtBudgets: [],
      debts: [],
      debtCharges: [],
      bills: [],
    };
    const alerts = allBudgetPaceAlerts(state, { now: midJune });
    expect(alerts).toEqual([
      { category: "Groceries", budget: 400, actual: 300, projected: 600, overBy: 200, source: "Expense" },
    ]);
  });

  it("returns [] when there are no months", () => {
    expect(allBudgetPaceAlerts({ months: [] }, { now: midJune })).toEqual([]);
  });
});

describe("combinedBudgetReport", () => {
  const month = makeMonth("m1", {
    monthLabel: "June 2026",
    // "a" is a plain (non-card) account; "c" is a card account.
    expensesPay1: [
      { category: "Groceries", amount: 300, accountId: "a" },
      { category: "Groceries", amount: 40, accountId: "c" },
      { category: "Gas", amount: 45, accountId: "a" },
    ],
  });
  const state = {
    months: [month],
    accounts: [{ id: "a" }, { id: "c", excludeFromTotal: true }],
    // A single, separate budget list — not derived from category_budgets/
    // card_budgets/debt_budgets, which don't factor in here at all.
    combinedBudgets: [{ category: "Groceries", amount: 500 }, { category: "Gas", amount: 50 }],
    debts: [{ id: "d1", spendable: true }],
    debtCharges: [{ debtId: "d1", monthLabel: "June 2026", category: "Groceries", amount: 20 }],
    bills: [],
    categoryGroups: [],
    categoryGroupMembers: [],
  };

  it("looks up the same category name in expenses, card spending, and debt spending, and sums what it finds", () => {
    // Expense (card-excluded): 300, Card: 40, Debt: 20 -> 360.
    const groceries = combinedBudgetReport(state).find((r) => r.category === "Groceries");
    expect(groceries.budget).toBe(500);
    expect(groceries.actual).toBe(360);
  });

  it("breaks the total back down by source, for whichever sources actually contributed", () => {
    const groceries = combinedBudgetReport(state).find((r) => r.category === "Groceries");
    expect(groceries.members).toEqual([
      { category: "Expense", actual: 300 },
      { category: "Card", actual: 40 },
      { category: "Debt", actual: 20 },
    ]);
    expect(groceries.memberActualKey).toBe("actual");
  });

  it("still lists a single contributing source in the breakdown (transparent even when nothing's actually merged)", () => {
    // Gas only appears in the Expense fixture.
    const gas = combinedBudgetReport(state).find((r) => r.category === "Gas");
    expect(gas.actual).toBe(45);
    expect(gas.members).toEqual([{ category: "Expense", actual: 45 }]);
  });

  it("shows no breakdown at all when a budgeted category has no spend anywhere yet", () => {
    const noSpend = { ...state, combinedBudgets: [...state.combinedBudgets, { category: "Rent", amount: 1000 }] };
    const rent = combinedBudgetReport(noSpend).find((r) => r.category === "Rent");
    expect(rent.actual).toBe(0);
    expect(rent.members).toBeNull();
  });

  it("when the name matches a GROUP in a source, sums every member of that group instead of a single item", () => {
    const grouped = {
      ...state,
      // "Household" groups Groceries + Gas on the expenses side (which
      // Card spending shares); debt spending has no such group.
      categoryGroups: [{ id: "g1", source: "expenses", name: "Household" }],
      categoryGroupMembers: [
        { source: "expenses", category: "Groceries", groupId: "g1" },
        { source: "expenses", category: "Gas", groupId: "g1" },
      ],
      combinedBudgets: [{ category: "Household", amount: 500 }],
    };
    const household = combinedBudgetReport(grouped).find((r) => r.category === "Household");
    // Expense (card-excluded): 300 + 45 = 345, Card: 40, Debt: 0 (no debt
    // charge named "Household" or in a same-named debt group).
    expect(household.actual).toBe(385);
    expect(household.members).toEqual([
      { category: "Expense", actual: 345 },
      { category: "Card", actual: 40 },
    ]);
  });

  it("excludes categories with no combined budget row at all", () => {
    expect(combinedBudgetReport({ ...state, combinedBudgets: [] })).toEqual([]);
  });

  it("handles no months at all", () => {
    expect(combinedBudgetReport({ months: [], debts: [], debtCharges: [], combinedBudgets: [{ category: "Groceries", amount: 50 }] })).toEqual([
      { category: "Groceries", budget: 50, actual: 0, members: null, memberActualKey: "actual" },
    ]);
  });
});

describe("effectiveBudget", () => {
  const overrides = [
    { category: "Groceries", monthLabel: "December 2026", amount: 800 },
    { category: "Gas", monthLabel: "January 2027", amount: 100 },
  ];

  it("uses the per-month override when one exists for that category+month", () => {
    expect(effectiveBudget(500, overrides, "Groceries", "December 2026")).toBe(800);
  });

  it("falls back to the global amount when there's no override for that month", () => {
    expect(effectiveBudget(500, overrides, "Groceries", "January 2027")).toBe(500);
  });

  it("falls back to the global amount when there's no override for that category at all", () => {
    expect(effectiveBudget(500, overrides, "Dining", "December 2026")).toBe(500);
  });

  it("handles no overrides", () => {
    expect(effectiveBudget(500, [], "Groceries", "December 2026")).toBe(500);
    expect(effectiveBudget(500, undefined, "Groceries", "December 2026")).toBe(500);
  });
});

describe("buildLedgerCsv", () => {
  const state = {
    accounts: [{ id: "a", name: "EQ Bank", startingBalance: 100 }],
    bills: [{ id: "b1", name: "Rent", defaultSlot: 1 }],
    goals: [{ id: "g1", name: "Vacation" }],
    debts: [{ id: "d1", name: "Visa" }],
    months: [
      makeMonth("m1", {
        monthLabel: "June 2026",
        pay1: { income: 2000, incomeAccountId: "a", additions: [] },
        pay2: { income: 0, incomeAccountId: "a", additions: [] },
        billPayments: [{ billId: "b1", accountId: "a", amountPaid: 800, paid: true }],
        expensesPay1: [{ category: "Groceries", amount: 120, accountId: "a" }],
      }),
    ],
  };

  it("emits a header and a row per movement with signed amounts", () => {
    const ledger = computeLedger(state.months, state.accounts);
    const lines = buildLedgerCsv(state, ledger).split("\n");
    expect(lines[0]).toBe("Month,Type,Name/Category,Account,Slot,Amount");
    expect(lines).toContain("June 2026,Bill,Rent,EQ Bank,1,-800");
    expect(lines).toContain("June 2026,Expense,Groceries,EQ Bank,1,-120");
    expect(lines).toContain("June 2026,Income,Pay,EQ Bank,1,2000");
    // ending balance row: 100 + 2000 - 800 - 120 = 1180
    expect(lines).toContain("June 2026,Ending balance,Consolidated,,,1180");
  });

  it("uses each payment's own slot, not just the template default", () => {
    const s = {
      ...state,
      months: [
        makeMonth("m1", {
          monthLabel: "June 2026",
          // Same Pay-1-default template, but this payment lives in slot 2.
          billPayments: [{ billId: "b1", accountId: "a", amountPaid: 800, slot: 2 }],
        }),
      ],
    };
    const ledger = computeLedger(s.months, s.accounts);
    const lines = buildLedgerCsv(s, ledger).split("\n");
    expect(lines).toContain("June 2026,Bill,Rent,EQ Bank,2,-800");
  });

  it("escapes commas and quotes in category names", () => {
    const s = {
      ...state,
      months: [makeMonth("m1", { monthLabel: "X", expensesPay1: [{ category: 'Food, "fancy"', amount: 10, accountId: "a" }] })],
    };
    const ledger = computeLedger(s.months, s.accounts);
    const csv = buildLedgerCsv(s, ledger);
    expect(csv).toContain('"Food, ""fancy"""');
  });
});

describe("buildCardCsv", () => {
  const state = {
    accounts: [
      { id: "a", name: "EQ Bank", startingBalance: 100, excludeFromTotal: false },
      { id: "c", name: "Visa", startingBalance: 0, excludeFromTotal: true },
    ],
    months: [
      makeMonth("m1", {
        monthLabel: "June 2026",
        expensesPay1: [
          { category: "Groceries", amount: 120, tag: "food", accountId: "c" },
          { category: "Rent", amount: 800, accountId: "a" }, // non-card, excluded
        ],
        expensesPay2: [{ category: "Gas", amount: 50, accountId: "c" }],
      }),
    ],
  };

  it("emits only card-account expenses with a per-month total", () => {
    const lines = buildCardCsv(state).split("\n");
    expect(lines[0]).toBe("Month,Category,Tag,Card,Slot,Amount");
    expect(lines).toContain("June 2026,Groceries,food,Visa,1,120");
    expect(lines).toContain("June 2026,Gas,,Visa,2,50");
    expect(lines).toContain("June 2026,Total,,,,170");
    expect(lines.some((l) => l.includes("Rent"))).toBe(false);
  });

  it("escapes commas and quotes", () => {
    const s = {
      ...state,
      months: [makeMonth("m1", { monthLabel: "X", expensesPay1: [{ category: 'Food, "fancy"', amount: 10, accountId: "c" }] })],
    };
    expect(buildCardCsv(s)).toContain('"Food, ""fancy"""');
  });
});

describe("latestAccountBalances", () => {
  it("returns starting balances when there are no months", () => {
    const out = latestAccountBalances([ACCT_A, ACCT_B], [], {});
    expect(out).toEqual({ a: 100, b: 50 });
  });

  it("returns the last month's carryOut per account", () => {
    const months = [makeMonth("m1"), makeMonth("m2", { billPayments: [{ accountId: "a", amountPaid: 40, paid: true }] })];
    const ledger = computeLedger(months, [ACCT_A]);
    const out = latestAccountBalances([ACCT_A], months, ledger);
    expect(out.a).toBe(60); // 100 - 40
  });
});

describe("money", () => {
  it("formats positive, negative, and non-numeric values", () => {
    expect(money(1234.5)).toBe("$1,234.50");
    expect(money(-12.3)).toBe("-$12.30");
    expect(money(0)).toBe("$0.00");
    expect(money(undefined)).toBe("$0.00");
    expect(money("nope")).toBe("$0.00");
  });
});

describe("nextMonthLabel", () => {
  it("advances within a year", () => {
    expect(nextMonthLabel("June 2026")).toBe("July 2026");
  });

  it("rolls over December into the next year", () => {
    expect(nextMonthLabel("December 2026")).toBe("January 2027");
  });

  it("returns the label unchanged when it isn't a parseable Month Year", () => {
    expect(nextMonthLabel("House Move")).toBe("House Move");
  });
});

describe("currentMonthLabel", () => {
  it("returns today's month in the same 'Month Year' format nextMonthLabel expects", () => {
    const label = currentMonthLabel();
    expect(label).toMatch(/^[A-Z][a-z]+ \d{4}$/);
    // Round-trips through nextMonthLabel without being treated as unparseable.
    expect(nextMonthLabel(label)).not.toBe(label);
  });
});

describe("dueDayForSlot", () => {
  it("uses dueDay for Pay 1 and dueDay2 for Pay 2", () => {
    const bill = { dueDay: 1, dueDay2: 15 };
    expect(dueDayForSlot(bill, 1)).toBe(1);
    expect(dueDayForSlot(bill, 2)).toBe(15);
  });

  it("falls back to dueDay for Pay 2 when dueDay2 is unset", () => {
    expect(dueDayForSlot({ dueDay: 5, dueDay2: null }, 2)).toBe(5);
    expect(dueDayForSlot({ dueDay: 5 }, 2)).toBe(5);
  });
});

describe("computeDueDate", () => {
  it("builds an ISO date from a Month Year label and due day", () => {
    expect(computeDueDate("June 2026", 15)).toBe("2026-06-15");
  });

  it("clamps the day to the last day of a short month", () => {
    expect(computeDueDate("February 2026", 31)).toBe("2026-02-28");
  });

  it("returns blank when there is no due day", () => {
    expect(computeDueDate("June 2026", 0)).toBe("");
    expect(computeDueDate("June 2026", undefined)).toBe("");
  });

  it("returns blank for a custom (unparseable) month label — documented degradation", () => {
    expect(computeDueDate("House Move", 15)).toBe("");
  });
});

describe("debt spending helpers", () => {
  const charges = [
    { id: "c1", debtId: "d1", monthLabel: "June 2026", category: "Groceries", amount: 100 },
    { id: "c2", debtId: "d1", monthLabel: "June 2026", category: "Gas", amount: 40 },
    { id: "c3", debtId: "d2", monthLabel: "June 2026", category: "Groceries", amount: 25 },
    { id: "c4", debtId: "d1", monthLabel: "July 2026", category: "Dining", amount: 60 },
  ];
  const d1Only = new Set(["d1"]);

  it("debtSpendingByCategory sums by category for the included debts, high first", () => {
    expect(debtSpendingByCategory(charges, { include: d1Only })).toEqual([
      { category: "Groceries", total: 100 },
      { category: "Dining", total: 60 },
      { category: "Gas", total: 40 },
    ]);
    // No filter = all debts: Groceries 100 + 25.
    expect(debtSpendingByCategory(charges)).toEqual([
      { category: "Groceries", total: 125 },
      { category: "Dining", total: 60 },
      { category: "Gas", total: 40 },
    ]);
  });

  it("debtSpendingByCategory merges categories that differ only by case", () => {
    const mixedCase = [
      { id: "c1", debtId: "d1", monthLabel: "June 2026", category: "Shopping", amount: 60 },
      { id: "c2", debtId: "d1", monthLabel: "June 2026", category: "shopping", amount: 15 },
    ];
    expect(debtSpendingByCategory(mixedCase)).toEqual([{ category: "Shopping", total: 75 }]);
  });

  it("debtMonthlyTotals totals per month label in first-seen order", () => {
    expect(debtMonthlyTotals(charges, { include: d1Only })).toEqual([
      { id: "June 2026", label: "June 2026", value: 140 }, // 100 + 40
      { id: "July 2026", label: "July 2026", value: 60 },
    ]);
  });

  it("debtSpendByDebt totals per debt, high first", () => {
    expect(debtSpendByDebt(charges, ["d1", "d2"])).toEqual([
      { debtId: "d1", total: 200 }, // 100 + 40 + 60
      { debtId: "d2", total: 25 },
    ]);
  });

  it("estimateMonthlyInterest matches db.js's applyMonthlyInterest formula", () => {
    // balance * (apr/12), rounded to cents — same as db.js's applyMonthlyInterest.
    expect(estimateMonthlyInterest(1000, 0.24)).toBe(20); // 1000 * 0.02
    expect(estimateMonthlyInterest(2500, 0.299)).toBe(62.29); // 2500 * 0.0249166... -> 62.2916 -> 62.29
    expect(estimateMonthlyInterest(0, 0.2)).toBe(0);
    expect(estimateMonthlyInterest(500, 0)).toBe(0);
    // Faithfully mirrors db.js's formula (no clamping) — the UI only ever
    // renders this for balance > 0 && apr > 0, so a negative balance isn't a
    // case that needs special-casing here, just accurate math.
    expect(estimateMonthlyInterest(-100, 0.2)).toBe(-1.67);
  });

  it("debtBudgetReport scopes to one month label with allowance + per-category", () => {
    const budgets = [
      { category: "", amount: 150 },       // total allowance
      { category: "Groceries", amount: 80 },
    ];
    const report = debtBudgetReport(charges, "June 2026", budgets, d1Only);
    expect(report.total).toEqual({ budget: 150, spent: 140 }); // d1 June: 100 + 40
    expect(report.categories).toEqual([
      { category: "Groceries", budget: 80, spent: 100 }, // over budget
    ]);
  });

  it("debtBudgetReport matches a budget category to actual spending regardless of case", () => {
    const mixedCase = [{ id: "c1", debtId: "d1", monthLabel: "June 2026", category: "groceries", amount: 45 }];
    const report = debtBudgetReport(mixedCase, "June 2026", [{ category: "Groceries", amount: 80 }], d1Only);
    expect(report.categories).toEqual([{ category: "Groceries", budget: 80, spent: 45 }]);
  });

  it("buildDebtSpendingCsv emits a header, rows, and per-month totals", () => {
    const state = {
      debts: [{ id: "d1", name: "Visa" }, { id: "d2", name: "Mastercard" }],
      debtCharges: charges,
    };
    const lines = buildDebtSpendingCsv(state).split("\n");
    expect(lines[0]).toBe("Month,Category,Debt,Amount");
    expect(lines).toContain("June 2026,Groceries,Visa,100");
    expect(lines).toContain("June 2026,Total,,165"); // 100 + 40 + 25
    expect(lines).toContain("July 2026,Total,,60");
  });
});

describe("bank statement import (BankImportTab)", () => {
  it("parseEqBankCardCsv keeps purchases, drops loads, and unwraps the doubled quoting", () => {
    const csv =
      'Date,Description,Amount\n' +
      '20 Oct 2026,"""Load from *****0000""","""$75.00"""\n' +
      '19 Oct 2026,"""BIG STORE #100, HALIFAX, NS""","""-$12.34"""\n';
    const { rows, skipped } = parseEqBankCardCsv(csv);
    expect(skipped).toEqual([]);
    expect(rows).toEqual([{ date: "2026-10-19", description: "BIG STORE #100, HALIFAX, NS", amount: 12.34 }]);
  });

  it("parseCapitalOneCsv keeps Debit rows and drops Credit/payment rows", () => {
    const csv =
      "Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit\n" +
      "2026-10-08,2026-10-09,1111,CORNER CAFE #40,Dining,7.15,\n" +
      "2026-10-04,2026-10-05,1111,PAYMENT,Payment/Credit,,25.00\n";
    const { rows, skipped } = parseCapitalOneCsv(csv);
    expect(skipped).toEqual([]);
    expect(rows).toEqual([
      { date: "2026-10-08", description: "CORNER CAFE #40", amount: 7.15, cardNo: "1111", bankCategory: "Dining" },
    ]);
  });

  it("suggestCategory matches a bank description to an existing category by its base name", () => {
    const categories = ["BIG STORE", "BIG STORE - Diapers", "JOE'S FAST FUEL - Gas", "CORNER CAFE"];
    expect(suggestCategory("BIG STORE #100, HALIFAX, NS", categories)).toBe("BIG STORE"); // prefers the plainer of two matching bases
    expect(suggestCategory("JOE'S FAST FUEL 200, HALIFAX, NS", categories)).toBe("JOE'S FAST FUEL - Gas");
    expect(suggestCategory("CORNER CAFE #40, HALIFAX, NS", categories)).toBe("CORNER CAFE");
    expect(suggestCategory("MUSIC.COM/BILL, TORONTO, ON", categories)).toBe("");
  });

  it("matchDebtByCardNo finds the debt whose name embeds that card number", () => {
    const debts = [{ id: "d1", name: "Alex - Capital One (1111)" }, { id: "d2", name: "Sam - Capital One (2222)" }];
    expect(matchDebtByCardNo("1111", debts)?.id).toBe("d1");
    expect(matchDebtByCardNo("2222", debts)?.id).toBe("d2");
    expect(matchDebtByCardNo("9999", debts)).toBe(null);
  });

  it("matchMonthByDate resolves a transaction date to the real month covering it, by calendar month/year", () => {
    const months = [
      { id: "m1", monthLabel: "September 2026" },
      { id: "m2", monthLabel: "October 2026" },
    ];
    expect(matchMonthByDate("2026-10-19", months)?.id).toBe("m2");
    expect(matchMonthByDate("2026-09-29", months)?.id).toBe("m1");
    expect(matchMonthByDate("2026-11-01", months)).toBe(null); // no November yet
  });

  it("matchMonthByDate matches a year-less label ('March', an old/renamed month) on month name alone", () => {
    const months = [{ id: "m1", monthLabel: "March" }];
    expect(matchMonthByDate("2026-03-15", months)?.id).toBe("m1");
  });

  it("matchMonthByDate prefers a label with the matching year over a year-less one", () => {
    const months = [{ id: "m1", monthLabel: "March" }, { id: "m2", monthLabel: "March 2027" }];
    expect(matchMonthByDate("2027-03-01", months)?.id).toBe("m2");
  });

  it("parseFlexibleDate accepts ISO, YYYY/MM/DD, and MM/DD/YYYY, rejects anything else", () => {
    expect(parseFlexibleDate("2026-10-01")).toBe("2026-10-01");
    expect(parseFlexibleDate("2026/10/16")).toBe("2026-10-16"); // e.g. an ISO export reformatted by a spreadsheet app
    expect(parseFlexibleDate("10/01/2026")).toBe("2026-10-01");
    expect(parseFlexibleDate("1/5/2026")).toBe("2026-01-05");
    expect(parseFlexibleDate("October 1 2026")).toBe("");
    expect(parseFlexibleDate("")).toBe("");
  });

  it("resolveImportMonth: Card Spending (requireRealMonth) accepts a Date only when it lands in a real month", () => {
    const months = [{ id: "m1", monthLabel: "October 2026" }];
    expect(resolveImportMonth({ month: "", date: "10/15/2026" }, months, { requireRealMonth: true })).toEqual({ label: "October 2026", monthId: "m1" });
    expect(resolveImportMonth({ month: "", date: "11/01/2026" }, months, { requireRealMonth: true })).toBe(null);
    expect(resolveImportMonth({ month: "", date: "" }, months, { requireRealMonth: true })).toBe(null);
  });

  it("resolveImportMonth: an explicit Month label still wins over Date when both are present", () => {
    const months = [{ id: "m1", monthLabel: "October 2026" }];
    expect(resolveImportMonth({ month: "October 2026", date: "09/01/2026" }, months, { requireRealMonth: true })).toEqual({ label: "October 2026", monthId: "m1" });
  });

  it("resolveImportMonth: Debt Spending (!requireRealMonth) falls back to a freshly formatted label when no real month covers the date", () => {
    const months = [{ id: "m1", monthLabel: "October 2026" }];
    expect(resolveImportMonth({ month: "", date: "11/05/2026" }, months, { requireRealMonth: false })).toEqual({ label: "November 2026", monthId: null });
    expect(resolveImportMonth({ month: "", date: "10/15/2026" }, months, { requireRealMonth: false })).toEqual({ label: "October 2026", monthId: "m1" });
  });

  it("parseExpensesCsv reads an optional Date column alongside the others", () => {
    const csv = "Category,Amount,Date\nBIG STORE,12.34,10/19/2026\n";
    expect(parseExpensesCsv(csv)).toEqual([{ category: "BIG STORE", amount: 12.34, tag: "", account: "", debt: "", month: "", date: "10/19/2026" }]);
  });

  it("sortByDate orders rows earliest to latest and keeps undated rows after, in their original order", () => {
    const rows = [
      { id: "a", date: "2026-10-19" },
      { id: "b", date: "2026-09-29" },
      { id: "c", date: null },
      { id: "d", date: "2026-10-01" },
      { id: "e", date: "" },
    ];
    expect(sortByDate(rows).map((r) => r.id)).toEqual(["b", "d", "a", "c", "e"]);
  });
});
