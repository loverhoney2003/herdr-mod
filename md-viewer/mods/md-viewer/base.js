// The file as it was when a review was sent: what "before" means in the comparison.
import { shared, setShared, appHome } from "herdr";
import * as fs from "fs/promises";

const folder = () => `${appHome()}/data/md-viewer-before`;
const metaKey = (key) => key.replace(/^md-review:/, "md-review-before:");
function name(key) { // two 32-bit FNV-style hashes
  let a = 0x811c9dc5, b = 0x9e3779b9;
  for (let i = 0; i < key.length; i++) { a = Math.imul(a ^ key.charCodeAt(i), 16777619); b = Math.imul(b ^ key.charCodeAt(i), 2654435761); }
  return `${(a >>> 0).toString(16)}${(b >>> 0).toString(16)}.md`;
}

export const baseInfo = (key) => shared(metaKey(key)) ?? null; // { at }
export const readBase = (key) => fs.readFile(`${folder()}/${name(key)}`, "utf8");
export async function writeBase(key, text) {
  await fs.mkdir(folder(), { recursive: true });
  await fs.writeFile(`${folder()}/${name(key)}`, text);
  setShared(metaKey(key), { at: Date.now() });
}
export async function clearBase(key) {
  setShared(metaKey(key), null);
  await fs.unlink(`${folder()}/${name(key)}`).catch(() => {});
}
