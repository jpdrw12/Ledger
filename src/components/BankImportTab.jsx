import React, { useState, useEffect, useMemo, useCallback } from "react";
import { Upload, Trash2, Download, FileSpreadsheet } from "lucide-react";
import * as db from "../lib/db.js";
import { money, matchMonthByDate, monthLabelFromDate } from "../lib/calc.js";
import { parseBankFile, categoryFor, debtFor, merchantKey, mergeBankRows, findInLedger, targetKind } from "../lib/bankImport.js";
import { importTextFiles, exportTextFile } from "../lib/backup.js";
import { AccountSelect, DebtSelect } from "./Shared.jsx";
import { useToast } from "./Toast.jsx";

const uid = () => Math.random().toString(36).slice(2, 10);
const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const BANK = { eq: "EQ Bank Card", c1: "Capital One" };

// Quotes a CSV field only if it needs it (contains a comma, quote, or
// newline) — matches parseCsv()/parseExpensesCsv()'s own expectations.
function csvField(v) {
  const s = String(v ?? "");
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

// Tabs unmount when you leave them; keep the rows so a trip to Months to add a
// missing month doesn't throw away the review. Cleared with the window.
let kept = { rows: [], leftOut: [] };

// Converts a bank's own exported transaction CSV (EQ Bank Card, Capital
// One) into the Category/Amount/Tag/Account/Debt/Date shape Card/Debt
// Spending's "Import CSV" buttons understand. One converted file can hold both
// banks' rows: each of those tabs takes its own (splitImportRows). Each row
// keeps its own transaction date, and the import resolves the month from it.
//
// Nothing here touches the ledger. The one thing saved is which category was
// chosen for each merchant, so the next file fills itself in.
function BankImportTab({ state, existingCategories }) {
  const { toast } = useToast();
  const [rows, setRowsState] = useState(kept.rows);
  const [leftOut, setLeftOutState] = useState(kept.leftOut);
  const setRows = useCallback((fn) => setRowsState((prev) => (kept.rows = typeof fn === "function" ? fn(prev) : fn)), []);
  const setLeftOut = useCallback((fn) => setLeftOutState((prev) => (kept.leftOut = typeof fn === "function" ? fn(prev) : fn)), []);
  const [eqAccountId, setEqAccountId] = useState(() => state.accounts.find((a) => a.excludeFromTotal)?.id || state.accounts[0]?.id || "");
  const [busy, setBusy] = useState(false);
  const [remembered, setRemembered] = useState([]);
  useEffect(() => {
    db.getMerchantCategories().then(setRemembered).catch(() => setRemembered([]));
  }, []);

  const spendableDebts = useMemo(() => (state.debts || []).filter((d) => d.spendable), [state.debts]);
  // Capital One rows become debt charges, so names already used there come first.
  const debtCategories = useMemo(
    () => Array.from(new Set((state.debtCharges || []).map((c) => (c.category || "").trim()).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [state.debtCharges]
  );
  const allCategories = useMemo(() => Array.from(new Set([...existingCategories, ...debtCategories])).sort((a, b) => a.localeCompare(b)), [existingCategories, debtCategories]);
  const suggest = (row) =>
    row.source === "c1"
      ? categoryFor(row, remembered, debtCategories) || categoryFor(row, remembered, existingCategories)
      : categoryFor(row, remembered, existingCategories) || categoryFor(row, remembered, debtCategories);

  const importFiles = async () => {
    setBusy(true);
    try {
      const texts = await importTextFiles();
      if (!texts) return;
      let next = rows;
      let nextLeftOut = leftOut;
      let added = 0;
      let repeated = 0;
      const problems = [];
      for (const text of texts) {
        const { source, rows: parsed, skipped, leftOut: notSpending } = parseBankFile(text);
        if (!source) {
          problems.push("One file isn't an EQ Bank Card or Capital One export.");
          continue;
        }
        if (skipped.length) problems.push(`${plural(skipped.length, "row")} couldn't be read (line ${skipped[0].line}: ${skipped[0].reason}).`);
        const merged = mergeBankRows(
          next,
          parsed.map((r) => {
            const row = { ...r, id: uid(), source, tag: "" };
            return { ...row, category: suggest(row), debtId: source === "c1" ? debtFor(row, spendableDebts) : "" };
          })
        );
        next = merged.rows;
        added += merged.added;
        repeated += merged.repeated;
        nextLeftOut = mergeBankRows(nextLeftOut, notSpending.map((r) => ({ ...r, source }))).rows;
      }
      setRows(next);
      setLeftOut(nextLeftOut);
      const parts = [added ? `Added ${plural(added, "transaction")}.` : "No new transactions found."];
      if (repeated) parts.push(`${plural(repeated, "was", "were")} already in the list.`);
      toast([...parts, ...problems].join(" "), problems.length || !added ? "error" : "success");
    } catch (e) {
      toast(`Couldn't read that file: ${e?.message || e}`, "error");
    } finally {
      setBusy(false);
    }
  };

  const updateRow = (id, patch) => setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  const removeRow = (id) => setRows((prev) => prev.filter((r) => r.id !== id));
  const clearAll = () => {
    setRows([]);
    setLeftOut([]);
  };
  // Once a category is settled for one row, blank rows from the same merchant take it too.
  const fillSameMerchant = (row) => {
    const category = row.category.trim();
    if (!category) return;
    const key = merchantKey(row.description);
    setRows((prev) => prev.map((r) => (r.source === row.source && !r.category.trim() && merchantKey(r.description) === key ? { ...r, category } : r)));
  };

  const inLedger = useMemo(() => findInLedger(rows, state, eqAccountId), [rows, state, eqAccountId]);
  // Already in the ledger means left out, unless the person ticks it back on.
  const isIncluded = (r) => r.include ?? inLedger.get(r.id) !== "already";
  const included = rows.filter(isIncluded);
  const needsCategory = (r) => !r.category.trim();
  const needsDebt = (r) => r.source === "c1" && !r.debtId;
  // A card expense has to belong to a real month; a debt charge doesn't.
  const missingMonth = (r) => r.source === "eq" && !matchMonthByDate(r.date, state.months);
  const incomplete = included.filter((r) => needsCategory(r) || needsDebt(r));
  const missingMonths = Array.from(new Set(included.filter(missingMonth).map((r) => monthLabelFromDate(r.date))));
  const alreadyCount = rows.filter((r) => inLedger.get(r.id) === "already").length;
  const maybeCount = included.filter((r) => inLedger.get(r.id) === "maybe").length;
  const hasInterest = included.some((r) => /interest/i.test(r.bankCategory || ""));

  const exportCsv = async () => {
    const lines = ["Category,Amount,Tag,Account,Debt,Date"];
    for (const r of included) {
      const account = r.source === "eq" ? state.accounts.find((a) => a.id === eqAccountId)?.name || "" : "";
      const debt = r.source === "c1" ? state.debts.find((d) => d.id === r.debtId)?.name || "" : "";
      lines.push([csvField(r.category.trim()), r.amount, csvField(r.tag || ""), csvField(account), csvField(debt), csvField(r.date)].join(","));
    }
    try {
      const path = await exportTextFile("bank-import.csv", lines.join("\n") + "\n");
      if (!path) return;
      // Last choice wins where one merchant was given different categories.
      const learned = new Map(included.map((r) => [`${targetKind(r.source)}|${merchantKey(r.description)}`, { source: targetKind(r.source), merchant: merchantKey(r.description), category: r.category.trim() }]));
      await db.saveMerchantCategories([...learned.values()]);
      setRemembered(await db.getMerchantCategories());
      const tabs = [included.some((r) => r.source === "eq") && "Card Spending", included.some((r) => r.source === "c1") && "Debt Spending"].filter(Boolean);
      toast(`Saved ${plural(included.length, "row")} to ${path}. Now use "Import CSV" at the top of ${tabs.join(" and again on ")}${tabs.length > 1 ? " — the same file works for both" : ""}.`, "success");
    } catch (e) {
      toast(`Export failed: ${e?.message || e}`, "error");
    }
  };

  const totalFor = (source) => included.filter((r) => r.source === source).reduce((s, r) => s + r.amount, 0);
  const credits = leftOut.filter((r) => r.kind === "credit");
  const routine = leftOut.length - credits.length;

  return (
    <div className="section">
      <div className="section-head">
        <h2>Bank Import</h2>
      </div>
      <p className="empty" style={{ marginBottom: 16 }}>
        Open the files exactly as you downloaded them from EQ Bank or Capital One. Check the categories, export one CSV,
        then import that same file on Card Spending and Debt Spending; each takes its own rows. Categories you choose are
        remembered for next time. Nothing here changes your ledger.
      </p>

      <div className="month-toolbar" style={{ flexWrap: "wrap" }}>
        <button className="btn-secondary" onClick={importFiles} disabled={busy}>
          <Upload size={13} /> Open bank files…
        </button>
        {(rows.length > 0 || leftOut.length > 0) && (
          <button className="btn-secondary" onClick={clearAll}>
            <Trash2 size={13} /> Clear all
          </button>
        )}
      </div>

      {rows.length > 0 && (
        <>
          <div className="grid-2" style={{ maxWidth: 420, marginTop: 14 }}>
            {rows.some((r) => r.source === "eq") && (
              <label className="field">
                <span>EQ Bank Card rows draw from</span>
                <AccountSelect accounts={state.accounts} value={eqAccountId} onChange={setEqAccountId} />
              </label>
            )}
            <div className="field">
              <span>&nbsp;</span>
              <button className="btn-primary" onClick={exportCsv} disabled={!included.length || incomplete.length > 0 || missingMonths.length > 0}>
                <Download size={14} /> Export CSV ({plural(included.length, "row")})
              </button>
            </div>
          </div>
          <p className="small-label" style={{ marginTop: 8 }}>
            {["eq", "c1"].filter((s) => rows.some((r) => r.source === s)).map((s) => `${BANK[s]}: ${money(totalFor(s))}`).join(" · ")}
          </p>

          {incomplete.length > 0 && (
            <p className="due-date-hint" style={{ color: "var(--deficit)" }}>
              <FileSpreadsheet size={13} /> {plural(incomplete.length, "row still needs", "rows still need")} a category{incomplete.some(needsDebt) ? " or debt" : ""} before you can export.
              {incomplete.some(needsDebt) && !spendableDebts.length && " Tick \"Spendable\" on your Capital One card in the Debts tab first."}
            </p>
          )}
          {missingMonths.length > 0 && (
            <p className="due-date-hint" style={{ color: "var(--deficit)" }}>
              Add {missingMonths.join(" and ")} on the Months tab first, or untick those rows: card spending needs a month to go in. Your work here is kept.
            </p>
          )}
          {alreadyCount > 0 && <p className="due-date-hint">{plural(alreadyCount, "transaction is", "transactions are")} already in your ledger, so left unticked.</p>}
          {maybeCount > 0 && <p className="due-date-hint">{plural(maybeCount, "transaction looks", "transactions look")} like an entry you added without a date. Untick any that are the same.</p>}
          {hasInterest && <p className="due-date-hint">Interest charges are included. Untick them if you already used "Apply monthly interest" on the Debts tab.</p>}

          <ScrollTable>
            {rows.map((r) => {
              const on = isIncluded(r);
              const flagged = on && (needsCategory(r) || needsDebt(r) || missingMonth(r));
              const status = inLedger.get(r.id);
              return (
                <div className={`ledger-row${flagged ? " over" : ""}`} key={r.id} style={on ? undefined : { opacity: 0.55 }}>
                  <input type="checkbox" checked={on} onChange={(e) => updateRow(r.id, { include: e.target.checked })} aria-label={`Include ${r.description}`} />
                  <span className="row-name mono" style={{ flex: "0 0 86px", fontSize: 11 }}>{r.date}</span>
                  <span className="bank-row-desc" title={`${BANK[r.source]}: ${r.description}`}>
                    {r.description}
                    {status && <span className="excluded-tag">{status === "already" ? "in ledger" : "maybe in ledger"}</span>}
                  </span>
                  <input
                    className="text-input tag-input"
                    style={{ flex: "1 1 160px" }}
                    placeholder="Category…"
                    aria-label={`Category for ${r.description}`}
                    list="bank-import-categories"
                    value={r.category}
                    onChange={(e) => updateRow(r.id, { category: e.target.value })}
                    onBlur={() => fillSameMerchant(r)}
                  />
                  {r.source === "c1" && (spendableDebts.length > 1 || needsDebt(r)) && (
                    <DebtSelect debts={spendableDebts} value={r.debtId} onChange={(v) => updateRow(r.id, { debtId: v })} />
                  )}
                  <span className="amount-input" style={{ display: "flex", alignItems: "center", justifyContent: "flex-end" }}>
                    {r.amount.toFixed(2)}
                  </span>
                  <button className="icon-btn" onClick={() => removeRow(r.id)} title="Remove this row">
                    <Trash2 size={13} />
                  </button>
                </div>
              );
            })}
          </ScrollTable>
          <datalist id="bank-import-categories">
            {allCategories.map((c) => <option key={c} value={c} />)}
          </datalist>
        </>
      )}

      {leftOut.length > 0 && (
        <p className="empty small" style={{ marginTop: 10 }}>
          Left out because {leftOut.length === 1 ? "it isn't a purchase" : "they aren't purchases"}:{" "}
          {[
            routine && plural(routine, "card load or payment", "card loads and payments"),
            ...credits.map((c) => `${c.description} ${money(c.amount)} (${c.date})`),
          ].filter(Boolean).join(", ")}.
          {credits.length > 0 && " Refunds and cashback aren't imported; add them yourself if you want them counted."}
        </p>
      )}
    </div>
  );
}

// A capped-height scrollable list — same contained-scroll pattern as
// ScrollPanel (Shared.jsx), just not imported from there since that one
// hides its own scrollbar track; a long bank statement benefits from a
// visible one.
function ScrollTable({ children }) {
  return (
    <div style={{ maxHeight: 520, overflowY: "auto", marginTop: 12, border: "1px solid var(--paper-line)", borderRadius: "var(--radius-sm)", padding: "2px 10px" }}>
      {children}
    </div>
  );
}

export default React.memo(BankImportTab);
