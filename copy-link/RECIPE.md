# copy-link

Ctrl-click a web link in a Herdr terminal and see where it really goes before opening it. Many programs print links as plain words with the address hidden behind them, so selecting the text copies the words, not the URL. This mod shows the full URL in a small dialog, with one button to copy it and one to open it. It works in local and SSH terminals.

![copy-link](preview.png)

## What you see

One centered dialog, 620 x 210, on `theme().popover` with 18px padding and 12px gaps, text 13px. From top to bottom:

- **Title**, "Link", 15px semibold.
- **The URL**, in full, in `theme().muted`. It wraps, and scrolls when it is longer than the space.
- **Two buttons** at the bottom right, 32px high, radius 8px: "Open" on `theme().raised`, and "Copy URL" on `theme().solid`.

## How it behaves

- Ctrl-click (Cmd-click on macOS) on any `http` or `https` link opens the dialog instead of the browser.
- "Copy URL" or Enter copies the URL and closes the dialog.
- "Open" opens the URL in the default browser and closes the dialog.
- Esc closes it and does nothing else.
- Buttons fade slightly on hover. Nothing else moves, and agent statuses are not shown.

## Built from

- `mods/copy-link/mod.json`: `"place": "none"` and one `link_handlers` rule, kind `url`, pattern `(?i)^https?://`.
- `link.js`: exports `handleLink({ link })`. It calls `openOverlay` with `kind: "dialog"` and `props: { url: link.url }`, then returns `"handled"`.
- `main.js`: the dialog. It uses `props`, `closeOverlay` and `theme` from `herdr`, and `cx.write_to_clipboard` and `cx.open_url`.
- It runs no programs, makes no network requests and reads or writes no files.

## Watch out

- Shipped layouts can't take link handlers. Use a layout of your own (`layout.clone`); Herdr then adds `copy-link` to its `link_handlers`.
- It takes every web link. Another mod that handles URLs only gets them if it comes first in `link_handlers`.
- Only `http` and `https` are matched. Other schemes open as usual.
- Built on Herdr 0.1.21 and tested on Windows 11, not yet on macOS or Linux desktops.

## Done when

- `herdr-app check` passes on the mod folder.
- Ctrl-clicking an OSC 8 link whose text is not its URL shows the real URL.
- Enter puts exactly that URL on the clipboard and closes the dialog.
- "Open" opens it in the browser. Esc closes the dialog and leaves the clipboard alone.
