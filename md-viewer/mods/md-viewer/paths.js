import { exec, focused, home, panes, readTextFile, run, setShared, shared } from "herdr";

export const isAbsolute = (p) => /^([/\\]|[a-z]:[/\\])/i.test(p);
export const baseName = (p) => p.split(/[\\/]/).pop();
export const folderOf = (p) => p.replace(/[\\/][^\\/]*$/, "") || "/";
export const join = (dir, p) => `${dir.replace(/[\\/]$/, "")}/${p.replace(/^\.\//, "")}`;

// The first existing file: from the terminal's folder, then its repo's root.
export async function resolve(raw, cwd, on) {
  let path = raw;
  if (/^file:/i.test(path)) path = decodeURIComponent(path.replace(/^file:\/\/[^/]*/i, "")).replace(/^\/([a-z]:)/i, "$1");
  path = path.replace(/#.*$/, "").replace(/(\.(?:md|markdown|mdx)):\d.*$/i, "$1");
  if (path.startsWith("~/")) {
    const base = on ? (await exec("sh", ["-c", 'printf %s "$HOME"'], { on })).stdout : home();
    path = join(base, path.slice(2));
  }
  if (isAbsolute(path)) return (await readTextFile(path, { on })) === null ? null : path;
  if (!cwd) return null;
  if ((await readTextFile(join(cwd, path), { on })) !== null) return join(cwd, path);
  const top = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on }).catch(() => null);
  const root = top?.code === 0 ? top.stdout.trim() : null;
  return root && (await readTextFile(join(root, path), { on })) !== null ? join(root, path) : null;
}

// One tab per file, machine and space. Herdr doesn't say which file a tab shows, so remember it:
// { [tabKey]: { tab, terminal, at } }, where terminal is the one the file was last opened from.
const TABS = "md-viewer.tabs", KEEP = 200;
export const tabInfo = (key) => shared(TABS)?.[key] ?? null;

function remember(key, info) {
  const { [key]: _old, ...rest } = shared(TABS) ?? {};
  setShared(TABS, Object.fromEntries([...Object.entries(rest), [key, info]].slice(-KEEP)));
}

// The same file written another way (slashes, case on Windows, "..") gives the same key.
function tabKey(file, on, space) {
  const windows = /^([a-z]:|\\\\)/i.test(file), out = [];
  for (const part of (windows ? file.replace(/\\/g, "/").toLowerCase() : file).split("/")) {
    if (part === "..") out.pop();
    else if (part !== ".") out.push(part);
  }
  return `${on ?? ""}|${space ?? ""}|${out.join("/")}`;
}

export async function openTab(file, on, space, terminal) {
  space ??= focused()?.space;
  const key = tabKey(file, on, space), known = tabInfo(key), now = Date.now();
  if (known?.tab && panes().some((x) => x.mod === "md-viewer" && x.tab === known.tab)) {
    if (terminal) remember(key, { ...known, terminal });
    return run("tab.select", { id: known.tab });
  }
  if (known && !known.tab && now - known.at < 3000) return; // a double click: it is opening
  remember(key, { tab: null, terminal: terminal ?? null, at: now });
  const args = { name: baseName(file), ...(space ? { space } : {}), mod: "md-viewer", props: { file, on: on ?? null, terminal: terminal ?? null, tabKey: key } };
  // The command line's tab.new answers with the new tab's id; run() doesn't.
  const r = await exec("herdr-app", ["do", "tab.new", JSON.stringify(args)], { timeout: 10000 }).catch(() => null);
  if (r?.code !== 0) return run("tab.new", args);
  remember(key, { tab: JSON.parse(r.stdout).tab, terminal: terminal ?? null, at: now });
}
