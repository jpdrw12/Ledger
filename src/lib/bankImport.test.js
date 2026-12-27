import { describe, it, expect } from "vitest";
import { detectBankFormat, parseBankFile, merchantName, merchantKey, categoryFor, debtFor, mergeBankRows, findInLedger, splitImportRows, dropAlreadyImported, importNotes } from "./bankImport.js";
import { suggestCategory, parseExpensesCsv } from "./calc.js";

// Same quoting, signs and byte-order mark as the banks' real exports; the
// transactions are made up.
const EQ = '\uFEFFDate,Description,Amount\n' +
  '20 Oct 2026,"""Load from *****0000""","""$1,050.00"""\n' +
  '19 Oct 2026,"""CORNER CAFE #12, HALIFAX, NS""","""-$4.50"""\n' +
  '19 Oct 2026,"""CORNER CAFE #12, HALIFAX, NS""","""-$4.50"""\n' +
  '18 Oct 2026,"""BIG STORE #100, HALIFAX, NS""","""-$1,020.30"""\n' +
  '08 Oct 2026,"""Cashback""","""$3.25"""\n';
const C1 = "Transaction Date,Posted Date,Card No.,Description,Category,Debit,Credit\n" +
  "2026-10-16,2026-10-16,1111,INTEREST CHARGES,Fee/Interest Charge,9.21,\n" +
  "2026-10-11,2026-10-12,1111,CORNER CAFE #40   Q04,Dining,7.15,\n" +
  "2026-10-04,2026-10-05,1111,PAYMENT,Payment/Credit,,25.00\n" +
  "2026-10-03,2026-10-05,1111,BIG STORE #100,Merchandise,,12.00\n";

describe("reading bank files", () => {
  it("tells the banks apart, and both from an already converted file", () => {
    expect(detectBankFormat(EQ)).toBe("eq");
    expect(detectBankFormat(C1)).toBe("c1");
    expect(detectBankFormat("Category,Amount,Tag,Account,Debt,Date\nCafe,4.5,,Card,,2026-10-19\n")).toBe(null);
    expect(detectBankFormat("")).toBe(null);
  });

  it("keeps purchases, and lists what it left out instead of dropping it silently", () => {
    const eq = parseBankFile(EQ);
    expect(eq.rows.map((r) => [r.date, r.amount])).toEqual([["2026-10-19", 4.5], ["2026-10-19", 4.5], ["2026-10-18", 1020.3]]);
    expect(eq.leftOut.map((r) => [r.kind, r.amount])).toEqual([["load", 1050], ["credit", 3.25]]);
    const c1 = parseBankFile(C1);
    expect(c1.rows.map((r) => r.amount)).toEqual([9.21, 7.15]);
    expect(c1.leftOut.map((r) => [r.kind, r.amount])).toEqual([["payment", 25], ["credit", 12]]);
  });

  it("reads dates a spreadsheet has reformatted, and reports ones it can't", () => {
    const { rows, skipped } = parseBankFile(C1.replace("2026-10-16,", "2026/10/16,").replace("2026-10-11,", "Oct-11,"));
    expect(rows.map((r) => r.date)).toEqual(["2026-10-16"]);
    expect(skipped[0].reason).toMatch(/Oct-11/);
  });
});

describe("recognising merchants", () => {
  it("ignores the location, store number and reference codes", () => {
    expect(merchantName("CORNER CAFE #12, HALIFAX, NS")).toBe("CORNER CAFE #12");
    expect(merchantKey("CORNER CAFE #12, HALIFAX, NS")).toBe("CORNER CAFE");
    expect(merchantKey("CORNER CAFE #40   Q04")).toBe("CORNER CAFE");
    expect(merchantKey("Tunes*X123AB4CD5, Stockholm, SWE")).toBe("TUNES");
    expect(merchantKey("7 ELEVEN 332")).toBe("7 ELEVEN");
    expect(merchantKey("JOE'S DINER")).toBe(merchantKey("Joes Diner #4, HALIFAX, NS"));
  });

  it("uses the remembered category first, then the category names", () => {
    const row = { source: "eq", description: "CORNER CAFE #12, HALIFAX, NS" };
    const cats = ["Corner Cafe", "Big Store"];
    expect(categoryFor(row, [], cats)).toBe("Corner Cafe");
    const debtOnly = [{ source: "debt", merchant: "CORNER CAFE", category: "Coffee (debt)" }];
    expect(categoryFor(row, debtOnly, cats)).toBe("Coffee (debt)");
    expect(categoryFor(row, [...debtOnly, { source: "card", merchant: "CORNER CAFE", category: "Coffee" }], cats)).toBe("Coffee");
  });

  it("matches category names on whole words, closest name first", () => {
    const cats = ["Joe's", "Joe's Fast Fuel - Gas", "Bar"];
    expect(suggestCategory("JOE'S FAST FUEL 200", cats)).toBe("Joe's Fast Fuel - Gas");
    expect(suggestCategory("JOES #8", cats)).toBe("Joe's");
    expect(suggestCategory("BARGAIN BIN", cats)).toBe("");
  });

  it("falls back to the only spendable debt when the card number isn't in a name", () => {
    expect(debtFor({ cardNo: "1111" }, [{ id: "d1", name: "Visa" }])).toBe("d1");
    expect(debtFor({ cardNo: "1111" }, [{ id: "d1", name: "Visa" }, { id: "d2", name: "Card (1111)" }])).toBe("d2");
    expect(debtFor({ cardNo: "1111" }, [{ id: "d1", name: "A" }, { id: "d2", name: "B" }])).toBe("");
  });
});

describe("duplicates", () => {
  const month = (label, expenses) => ({ id: label, monthLabel: label, expensesPay1: expenses, expensesPay2: [] });
  const rows = parseBankFile(EQ).rows.map((r, i) => ({ ...r, id: `r${i}`, source: "eq", category: i < 2 ? "Coffee" : "Shop" }));

  it("keeps a transaction two overlapping files share only once", () => {
    const first = mergeBankRows([], rows);
    expect(first).toMatchObject({ added: 3, repeated: 0 });
    const again = mergeBankRows(first.rows, [...rows, { ...rows[0], date: "2026-10-21" }]);
    expect(again).toMatchObject({ added: 1, repeated: 3 });
    expect(again.rows).toHaveLength(4);
  });

  it("matches one ledger entry to one transaction", () => {
    const state = { months: [month("October 2026", [{ accountId: "card", date: "2026-10-19", amount: 4.5, category: "Anything" }, { accountId: "card", amount: 1020.3, category: "shop" }])], debtCharges: [] };
    const found = findInLedger(rows, state, "card");
    expect([...found.values()].sort()).toEqual(["already", "maybe"]);
    expect(findInLedger(rows, state, "another card").size).toBe(0);
  });

  it("compares Capital One rows with their own debt", () => {
    const c1 = parseBankFile(C1).rows.map((r, i) => ({ ...r, id: `c${i}`, source: "c1", debtId: "d1", category: "x" }));
    const state = { months: [], debtCharges: [{ debtId: "d1", monthLabel: "October 2026", date: "2026-10-11", amount: 7.15, category: "Coffee" }] };
    expect([...findInLedger(c1, state, "card")]).toEqual([["c1", "already"]]);
  });
});

describe("importing the converted file", () => {
  const file = parseExpensesCsv(
    "Category,Amount,Tag,Account,Debt,Date\nCoffee,4.5,,My Card,,2026-10-19\nCoffee,4.5,,My Card,,2026-10-19\nShoes,60,,,Visa,2026-10-11\nPlain,1,,,,2026-10-11\n"
  );

  it("gives each tab its own rows from one mixed file", () => {
    const card = splitImportRows(file, "card");
    expect(card.mine.map((r) => r.category)).toEqual(["Coffee", "Coffee", "Plain"]);
    expect(card.other.map((r) => r.category)).toEqual(["Shoes"]);
    expect(splitImportRows(file, "debt").mine.map((r) => r.category)).toEqual(["Shoes", "Plain"]);
  });

  it("doesn't add rows a second time", () => {
    const { mine } = splitImportRows(file, "card");
    const state = (n) => ({ months: [{ monthLabel: "October 2026", expensesPay1: Array(n).fill({ accountId: "a", date: "2026-10-19", amount: 4.5, category: "coffee" }), expensesPay2: [] }] });
    expect(dropAlreadyImported(mine, "card", state(0), () => "a")).toMatchObject({ already: 0 });
    expect(dropAlreadyImported(mine, "card", state(1), () => "a").fresh.map((r) => r.category)).toEqual(["Coffee", "Plain"]);
    expect(dropAlreadyImported(mine, "card", state(2), () => "a").already).toBe(2);
    expect(dropAlreadyImported(mine, "card", state(2), () => "b").already).toBe(0);
  });

  it("explains what it passed over", () => {
    expect(importNotes({ already: 2, other: 1, otherTab: "Debt Spending", failed: ["x"] })).toBe(
      "2 rows were already there. 1 row is for Debt Spending — import the same file there. 1 row skipped — first: x"
    );
  });
});
