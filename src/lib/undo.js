import { runAction } from "./db.js";
import { revert } from "./history.js";

// Turn a raw DB error into a short, plain-language sentence. The common one is
// a foreign-key failure from deleting something still referenced elsewhere.
export function friendlyDeleteError(err, label) {
  const text = String(err?.message || err || "");
  if (/FOREIGN KEY constraint failed/i.test(text) || /code:\s*787/.test(text)) {
    return `${label} is still in use elsewhere, so it can't be deleted. Remove or reassign what references it first.`;
  }
  return `Couldn't delete ${label.toLowerCase()}: ${text}`;
}

// Shared delete-with-undo flow: perform the delete, refresh, and offer an Undo
// on the toast. Undo reverts the delete from the change history, so it brings
// back everything the delete took with it (a debt's charges, a goal's
// auto-contribution) without the caller having to know what that was. A failed
// delete is caught and shown as a dismissable error toast rather than
// bubbling up as an unhandled rejection.
export async function undoableDelete({ label, doDelete, onChanged, toast }) {
  let batch;
  try {
    batch = await runAction(`Deleted ${label}`, async (b) => {
      await doDelete();
      return b;
    });
  } catch (err) {
    toast(friendlyDeleteError(err, label), "error");
    return;
  }
  onChanged();
  toast(`${label} deleted.`, "info", {
    actionLabel: "Undo",
    onAction: async () => {
      try {
        await revert({ batch }, { label: `Brought back ${label}` });
      } catch (err) {
        toast(err.message, "error");
      } finally {
        onChanged();
      }
    },
  });
}
