import React, { useState, useEffect, useMemo } from "react";
import { Undo2, History, ChevronDown, ChevronRight, Search } from "lucide-react";
import { getChangeLog, groupChanges, describeAction, describeRow, buildNames, previewRevert, revert } from "../lib/history.js";
import { useToast } from "./Toast.jsx";

const PAGE = 1000; // recorded rows per load, not entries

const dayLabel = (at) => new Date(`${at.slice(0, 10)}T00:00:00`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

// Every change to the ledger, newest first, with a way to put back one change
// or everything since a point. See history.js for how.
function HistoryTab({ state, onChanged }) {
  const { toast, confirm } = useToast();
  const [rows, setRows] = useState(null);
  const [pages, setPages] = useState(1);
  const [query, setQuery] = useState("");
  const [openBatch, setOpenBatch] = useState(null);
  const [busy, setBusy] = useState(false);

  // `state` is replaced on every reload, so this follows any change in the app.
  useEffect(() => {
    let stale = false;
    getChangeLog({ limit: PAGE * pages })
      .then((r) => !stale && setRows(r))
      .catch((e) => !stale && toast(`Couldn't read the history: ${e?.message || e}`, "error"));
    return () => { stale = true; };
  }, [state, pages, toast]);

  const names = useMemo(() => buildNames(state, rows || []), [state, rows]);
  const actions = useMemo(
    () => groupChanges(rows || []).map((a) => ({ ...a, title: describeAction(a, names), details: a.rows.map((r) => describeRow(r, names)) })),
    [rows, names]
  );
  const q = query.trim().toLowerCase();
  const shown = q ? actions.filter((a) => a.title.toLowerCase().includes(q) || a.details.some((d) => d.toLowerCase().includes(q))) : actions;
  const more = rows && rows.length === PAGE * pages;

  const run = async (target, { question, label, done }) => {
    setBusy(true);
    try {
      const { changes, warnings } = await previewRevert(target, state);
      if (!changes) {
        toast("Nothing to revert: it's already back to how it was.", "info");
        return;
      }
      const notes = warnings.length ? ` ${warnings.slice(0, 2).join(" ")}${warnings.length > 2 ? ` (${warnings.length - 2} more like this.)` : ""}` : "";
      if (!(await confirm(`${question}${notes} You can undo this from the History tab too.`, { confirmLabel: "Revert", danger: warnings.length > 0 }))) return;
      await revert(target, { label, state });
      toast(done, "success");
    } catch (e) {
      toast(e?.message || String(e), "error");
    } finally {
      setBusy(false);
      onChanged();
    }
  };

  const revertOne = (a) => run({ batch: a.batch }, { question: `Revert "${a.title}"?`, label: `Reverted: ${a.title}`, done: "Change reverted." });
  const goBack = (a) => {
    const count = actions.filter((x) => x.firstId >= a.firstId).length;
    const when = `${dayLabel(a.at)}, ${a.at.slice(11, 16)}`;
    return run({ afterId: a.firstId - 1 }, {
      question: `Put the whole ledger back to how it was just before "${a.title}" (${when})? That undoes ${count} change${count === 1 ? "" : "s"}, including this one.`,
      label: `Went back to before ${a.at.slice(0, 16)}`,
      done: "Ledger put back.",
    });
  };

  return (
    <div className="section">
      <div className="section-head"><h2>History</h2></div>
      <p className="empty" style={{ marginBottom: 12 }}>
        Every change to this ledger, newest first. Revert one change on its own, or go back to before it and undo
        everything since. Recording started when this version was installed; for anything older, use Backups.
      </p>
      <label className="history-search">
        <Search size={14} />
        <input className="text-input" placeholder="Search changes…" value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>

      {rows && !shown.length && <p className="empty">{q ? "No changes match that." : "No changes recorded yet."}</p>}
      {shown.map((a, i) => {
        const newDay = i === 0 || shown[i - 1].at.slice(0, 10) !== a.at.slice(0, 10);
        const expandable = a.rows.length > 1 || a.details[0] !== a.title;
        const isOpen = openBatch === a.batch;
        return (
          <React.Fragment key={a.batch}>
            {newDay && <h3 className="history-day">{dayLabel(a.at)}</h3>}
            <div className={`history-entry${a.reverted ? " reverted" : ""}`}>
              <span className="history-time mono">{a.at.slice(11, 16)}</span>
              <button
                type="button"
                className="history-title"
                disabled={!expandable}
                aria-expanded={expandable ? isOpen : undefined}
                onClick={() => setOpenBatch(isOpen ? null : a.batch)}
              >
                {expandable && (isOpen ? <ChevronDown size={13} /> : <ChevronRight size={13} />)}
                <span className="history-text">{a.title}</span>
                {a.rows.length > 1 && <span className="small-label">{a.rows.length} rows</span>}
                {a.reverted && <span className="excluded-tag">reverted</span>}
              </button>
              {!a.reverted && (
                <span className="history-actions">
                  <button className="btn-secondary" disabled={busy} onClick={() => revertOne(a)} title="Undo only this change">
                    <Undo2 size={13} /> Revert
                  </button>
                  <button className="btn-secondary" disabled={busy} onClick={() => goBack(a)} title="Undo this change and everything after it">
                    <History size={13} /> Go back to before this
                  </button>
                </span>
              )}
            </div>
            {isOpen && expandable && (
              <ul className="history-details">
                {a.details.slice(0, 200).map((d, j) => <li key={j}>{d}</li>)}
                {a.details.length > 200 && <li>…and {a.details.length - 200} more</li>}
              </ul>
            )}
          </React.Fragment>
        );
      })}
      {more && (
        <button className="btn-secondary" style={{ marginTop: 14 }} onClick={() => setPages((p) => p + 1)}>Show older changes</button>
      )}
    </div>
  );
}

export default React.memo(HistoryTab);
