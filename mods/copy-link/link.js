// Ctrl-click a web link in a terminal: show its real URL, to copy or open.
import { openOverlay } from "herdr";

export function handleLink({ link }) {
  openOverlay({ mod: "copy-link", kind: "dialog", width: 620, height: 210, props: { url: link.url } });
  return "handled";
}
