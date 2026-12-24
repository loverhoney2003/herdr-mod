// Before/after comparison: lines first, then the changed characters inside paired lines. No imports.

// Longest common subsequence as [i, j] pairs, or null when it would take too long.
function common(a, b, cells = 1000000) {
  let head = 0, ea = a.length, eb = b.length;
  while (head < ea && head < eb && a[head] === b[head]) head++;
  while (ea > head && eb > head && a[ea - 1] === b[eb - 1]) { ea--; eb--; }
  const n = ea - head, m = eb - head, pairs = [];
  for (let i = 0; i < head; i++) pairs.push([i, i]);
  if (n * m > cells) return null;
  if (n && m) {
    const w = m + 1, best = new Uint32Array((n + 1) * w);
    for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--)
      best[i * w + j] = a[head + i] === b[head + j] ? best[(i + 1) * w + j + 1] + 1 : Math.max(best[(i + 1) * w + j], best[i * w + j + 1]);
    for (let i = 0, j = 0; i < n && j < m;) {
      if (a[head + i] === b[head + j]) pairs.push([head + i++, head + j++]);
      else if (best[(i + 1) * w + j] >= best[i * w + j + 1]) i++;
      else j++;
    }
  }
  for (let i = 0; i < a.length - ea; i++) pairs.push([ea + i, eb + i]);
  return pairs;
}

const tokens = (s) => s.match(/[A-Za-z0-9_]+|\s+|[\uD800-\uDBFF][\uDC00-\uDFFF]|[^]/g) ?? [];

// Changed ranges on each side of one edited line, and how much of it stayed the same (0 to 1).
export function inline(a, b) {
  const ta = tokens(a), tb = tokens(b), pairs = common(ta, tb, 250000);
  if (!pairs) return { a: [[0, a.length]], b: [[0, b.length]], same: 0 };
  const same = pairs.reduce((n, [i]) => n + ta[i].length, 0) * 2 / Math.max(1, a.length + b.length);
  const ranges = (list, kept) => {
    const out = []; let at = 0;
    list.forEach((tok, i) => {
      if (!kept.has(i)) {
        const last = out[out.length - 1];
        // One unchanged character between two changes reads as noise: join them.
        if (last && at - last[1] <= 1) last[1] = at + tok.length; else out.push([at, at + tok.length]);
      }
      at += tok.length;
    });
    return out;
  };
  return { a: ranges(ta, new Set(pairs.map((p) => p[0]))), b: ranges(tb, new Set(pairs.map((p) => p[1]))), same };
}

// Lines up a removed block with an added one, pairing lines that resemble each other, in order.
function align(del, add) {
  const n = del.length, m = add.length;
  if (n * m > 400) return [...del.map((a) => ({ a })), ...add.map((b) => ({ b }))];
  const cost = del.map((a) => add.map((b) => (a.text.trim() && b.text.trim() ? inline(a.text, b.text) : { same: 0 })));
  const best = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
  const match = (i, j) => (cost[i][j].same >= 0.35 ? cost[i][j].same + best[i + 1][j + 1] : -1);
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) best[i][j] = Math.max(match(i, j), best[i + 1][j], best[i][j + 1]);
  const out = []; let i = 0, j = 0;
  while (i < n && j < m) {
    if (match(i, j) === best[i][j]) {
      out.push({ a: { ...del[i], ranges: cost[i][j].a }, b: { ...add[j], ranges: cost[i][j].b } }); i++; j++;
    } else if (best[i + 1][j] >= best[i][j + 1]) out.push({ a: del[i++] });
    else out.push({ b: add[j++] });
  }
  while (i < n) out.push({ a: del[i++] });
  while (j < m) out.push({ b: add[j++] });
  return out;
}

// { rows, count }: rows are { a?, b?, same? } or { skip: lines }; a and b are { no, text, ranges? }.
export function compare(before, after, context = 2) {
  const A = before.split(/\r?\n/), B = after.split(/\r?\n/);
  let pairs = common(A, B);
  if (!pairs) { // too different to match line by line: keep only the shared start and end
    pairs = []; let h = 0, e = 0;
    while (h < A.length && h < B.length && A[h] === B[h]) { pairs.push([h, h]); h++; }
    while (e < A.length - h && e < B.length - h && A[A.length - 1 - e] === B[B.length - 1 - e]) e++;
    for (let k = e; k > 0; k--) pairs.push([A.length - k, B.length - k]);
  }
  const all = []; let i = 0, j = 0, count = 0;
  const line = (list, k) => ({ no: k + 1, text: list[k] });
  for (const [x, y] of [...pairs, [A.length, B.length]]) {
    if (x > i || y > j) {
      count++;
      const del = [], add = [];
      while (i < x) del.push(line(A, i++));
      while (j < y) add.push(line(B, j++));
      all.push(...align(del, add));
    }
    if (x < A.length && y < B.length) { all.push({ a: line(A, x), b: line(B, y), same: true }); i = x + 1; j = y + 1; }
  }
  const near = new Array(all.length).fill(false);
  all.forEach((r, k) => { if (!r.same) for (let q = Math.max(0, k - context); q <= Math.min(all.length - 1, k + context); q++) near[q] = true; });
  const rows = [];
  all.forEach((r, k) => {
    if (near[k]) rows.push(r);
    else if (rows[rows.length - 1]?.skip) rows[rows.length - 1].skip++;
    else rows.push({ skip: 1 });
  });
  return { rows, count };
}

// Markdown that shows `text` literally, with its ranges moved to match.
export function literal(text, ranges = []) {
  let out = ""; const at = new Array(text.length + 1);
  for (let i = 0; i < text.length; i++) {
    at[i] = out.length;
    const c = text[i];
    if (c === "\t") out += "\u00a0\u00a0";
    else if (c === " ") out += i === 0 || text[i - 1] === " " || i === text.length - 1 ? "\u00a0" : " ";
    else out += /[!-/:-@[-`{-~]/.test(c) ? `\\${c}` : c;
  }
  at[text.length] = out.length;
  return { text: out, ranges: ranges.map(([s, e]) => [at[s], at[e]]) };
}
