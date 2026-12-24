// Ctrl-click a .md path in a terminal: open it rendered, in its own tab.
import { notify } from "herdr";
import { resolve, openTab } from "./paths.js";

export async function handleLink({ link, source }) {
  try {
    const file = await resolve(link.path ?? link.raw, source.cwd, source.machine);
    if (file) await openTab(file, source.machine, source.space, source.terminal);
    else notify({ title: "Markdown file not found", body: `${link.raw} (from ${source.cwd ?? "unknown folder"})`, level: "warning" });
  } catch (e) {
    notify({ title: "Cannot open Markdown file", body: String(e), level: "error" });
  }
  return "handled";
}
