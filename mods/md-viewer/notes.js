// Review notes, one list per machine + file, whichever tab shows it.
import { shared, setShared } from "herdr";

export const notesKey = (on, file) => `md-review:${on ?? ""}:${file}`;
export const readNotes = (key) => shared(key) ?? [];
export const writeNotes = (key, notes) => setShared(key, notes.length ? notes : null);
export const patchNotes = (key, ids, patch) =>
  writeNotes(key, readNotes(key).map((n) => (ids.includes(n.id) ? { ...n, ...patch } : n)));

// Where a note's passage is now: { start, end }, "changed", or null (never had a position).
export function locate(text, note) {
  if (!note.source) return null;
  if (text.startsWith(note.source, note.start)) return { start: note.start, end: note.start + note.source.length };
  let best = -1;
  for (let i = text.indexOf(note.source); i >= 0; i = text.indexOf(note.source, i + 1)) {
    if (best < 0 || Math.abs(i - note.start) < Math.abs(best - note.start)) best = i;
  }
  return best < 0 ? "changed" : { start: best, end: best + note.source.length };
}

export function sortNotes(text, notes) {
  const at = (n) => { const p = locate(text, n); return p?.start ?? n.start ?? Infinity; };
  return [...notes].sort((a, b) => at(a) - at(b) || a.created - b.created);
}

// The dialog's extra instructions, kept until they are sent: closing it loses nothing.
const extraKey = (key) => key.replace(/^md-review:/, "md-review-extra:");
export const readExtra = (key) => shared(extraKey(key)) ?? "";
export const writeExtra = (key, extra) => setShared(extraKey(key), extra.trim() ? extra : null);

const lineAt = (text, offset) => text.slice(0, offset).split("\n").length;

function headingAt(text, offset) {
  let heading = null, fence = false;
  const eol = text.indexOf("\n", offset); // the passage may start in a heading
  for (const line of text.slice(0, eol < 0 ? text.length : eol).split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) fence = !fence;
    else if (!fence) heading = /^#{1,6}\s+(.+?)\s*#*$/.exec(line)?.[1] ?? heading;
  }
  return heading;
}

export function message(file, text, notes, extra = "") {
  const items = sortNotes(text, notes).map((n, i) => {
    const place = locate(text, n);
    let where = "（位置未知，請用原文尋找）";
    if (place === "changed") where = "（原文在備註後已變更，請判斷是否仍適用）";
    else if (place) {
      const heading = headingAt(text, place.start), a = lineAt(text, place.start), b = lineAt(text, place.end);
      where = `${heading ? `「${heading}」` : ""}第 ${a === b ? a : `${a}–${b}`} 行`;
    }
    const full = n.source || n.quote;
    const quote = full.length > 600 ? `${full.slice(0, 400)}\n…（中間省略）…\n${full.slice(-150)}` : full;
    return `[${i + 1}] ${where}\n原文：\n${quote.split(/\r?\n/).map((l) => `> ${l}`).join("\n")}\n備註：${n.note}`;
  });
  const more = extra.trim();
  return `請依審稿備註修改 ${file}\n只改備註${more ? "和補充說明" : ""}涉及的部分。備註若是原文的改寫，就用它取代原文；若是原文加上說明，就依說明修改。有疑問先問，不要自行猜測。\n\n${more ? `補充說明（適用於這次所有修改）：\n${more}\n\n` : ""}${items.join("\n\n")}\n\n完成後逐項回報：已修改／未修改及原因。`;
}
