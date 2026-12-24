import { exec, home, readTextFile, run } from "herdr";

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

export function openTab(file, on, space, terminal) {
  run("tab.new", { name: baseName(file), ...(space ? { space } : {}), mod: "md-viewer", props: { file, on: on ?? null, terminal: terminal ?? null } });
}
