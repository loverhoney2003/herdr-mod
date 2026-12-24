# md-viewer

Review the Markdown your coding agent writes without leaving Herdr. Ctrl-click a `.md` path in a terminal and it opens rendered in its own tab. Select a passage to note what should change, send all the notes to an agent in one message, then compare the file before and after its edits. Files on this computer and on SSH machines both work. The interface is in Traditional Chinese.

![md-viewer](preview.png)

## What you see

A tab filled with the document on `theme().background`:

- **Top bar**, 40px, a 1px line under it: the machine and path in `theme().dim`, then "對照修改（n 處）" when there are edits to compare, then `A−`, `A+` and "重新載入" (reload).
- **The page**, centered, at most 1100px wide, 17px text by default. Passages with a note are tinted: `ansi3` for drafts, `ansi4` once sent.
- **Notes column**, 320px on the right, only when there are notes: "備註 n", a "送給 agent（n）" button that counts drafts, and one card per note with the quoted passage, the note, its state, and edit and delete.
- **Composer**, along the bottom while a passage is selected: a 120px text box, then "清除" (clear), "取消" (cancel) and "加入備註" (add note).
- **Send dialog**, 760px wide and 520 to 720px tall: the agents on the file's machine with their status, an optional box for instructions that apply to every note ("補充說明"), warnings, a live preview of the whole message, and "取消" and "確認送出" (send).
- **Comparison**, in place of the page: the file as it was when sent on the left, as it is now on the right. Changed lines are tinted with `ansi1` and `ansi2`, the changed characters more strongly, and unchanged stretches fold into one line.
- **File list**, from the palette command "Open Markdown file": the Markdown files under the focused folder.

## How it behaves

- **Open:** Ctrl-click (Cmd-click on macOS) a `.md`, `.markdown` or `.mdx` path. A relative path is looked up from the terminal's folder, then from its Git root. A file has one tab per machine and space: opening it again, from a terminal, a link or the file list, goes back to that tab.
- **Note:** selecting text fills the composer with that text, ready to rewrite or add to. Ctrl+Enter saves, Esc cancels. A note identical to the passage can't be saved. Once you have typed something, selecting another passage doesn't replace it.
- **Jump:** clicking a card scrolls to its passage.
- **Send:** agents whose folder holds the file come first. Nothing can be sent to an agent that is blocked or in error; one that is working shows a warning, and so does one in another folder.
- **States:** a note is 草稿 (draft), 已送出 (sent) or 可能已送出 (perhaps sent, when delivery couldn't be confirmed). A card also says when its passage has changed since.
- **Extra instructions** survive closing the dialog or a failed send, and clear after a successful one.
- **Reload:** the file is checked every 3 seconds while a Markdown tab is on screen, and within half a second of switching to one. If it can't be read, the last content stays with a message.
- **Agent status** colors in the send dialog are the theme's `idle`, `working`, `blocked`, `done` and `error`.

## Built from

- `mods/md-viewer/mod.json`: `"place": "none"`, a `file` link rule for the three extensions, and the palette entry.
- `link.js` handles the click, `paths.js` finds the file and opens the tab, `main.js` draws the page, notes, comparison and file list, `send.js` the send dialog, `notes.js` stores notes and writes the message, `base.js` keeps the copy to compare with, and `diff.js` compares.
- Props: `{ file, on, terminal, tabKey }` for a tab, plus `{ key, ids }` for the send dialog. With no props it shows the file list.
- From `herdr`: `shared`, `setShared`, `readTextFile`, `exec`, `agents`, `panes`, `spaces`, `focused`, `openOverlay`, `notify`, and the command `tab.new`.
- Programs it runs: `herdr-app do tab.new` to open a tab, `git rev-parse` for the repository root, `hc send` to deliver the message, and `sh` with `find`, or PowerShell on Windows, for the file list. On remote machines the same commands run there.
- Files it writes: only copies for the comparison, in `data/md-viewer-before/` in the Herdr home. Notes are in shared state. It never changes the document.

## Watch out

- Shipped layouts can't take link handlers. Use a layout of your own (`layout.clone`); Herdr then adds `md-viewer` to its `link_handlers`.
- The message sent to the agent is in Traditional Chinese too. To change the language, edit the strings in `main.js`, `send.js` and `notes.js`.
- Messages over 20,000 characters can't be sent, because Windows limits the length of a command line. The comparison shows at most 600 rows, and the file list 300 files.
- Herdr doesn't tell a mod which file a tab shows, and `run("tab.new")` doesn't return the new tab. The command line does, so the mod opens tabs with it and keeps the ids in shared state (`md-viewer.tabs`, the last 200).
- Folder watching is local only, so the mod reads the file on a timer instead.
- Notes find their passage by its text. When that text is edited away, the note stays but is marked as changed.
- Dialog sizes don't follow the window by themselves: the height comes from the page's area, so it also fits when Herdr is zoomed.
- Built on Herdr 0.1.21 and tested on Windows 11 with local files and a Linux machine over SSH, not yet on macOS or Linux desktops.

## Done when

- `herdr-app check` passes on the mod folder.
- Ctrl-clicking a relative `.md` path opens it rendered in a new tab, locally and over SSH.
- Selecting a passage fills the composer, and saving adds a card and tints the passage.
- Sending delivers one message with the instructions, every passage, its line numbers and its note, and marks the notes as sent.
- After the file changes, "對照修改" shows the old and new text side by side.
- Canceling the send dialog keeps the extra instructions.
