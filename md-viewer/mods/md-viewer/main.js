// With props { file, on }: that Markdown file, rendered, filling its tab.
// Select a passage to note it; notes go to an agent together (send.js, props { ids }).
// Without a file (from the palette): the .md files under the focused folder.
import { View, div } from "gpui-kit";
import { v_flex, h_flex, TextView, TextareaState, Textarea, ScrollHandle } from "gpui-base";
import { props, theme, shared, setShared, readTextFile, exec, focused, panes, spaces, closeOverlay, openOverlay, checking, notify, window } from "herdr";
import { resolve, openTab, folderOf, tabInfo } from "./paths.js";
import { notesKey, readNotes, writeNotes, patchNotes, locate, sortNotes } from "./notes.js";
import { SendPanel } from "./send.js";
import { compare, literal } from "./diff.js";
import { baseInfo, readBase, clearBase } from "./base.js";

const SIZE = "md-viewer.size", DEFAULT = 17;
const POLL = 3000, TICK = 500; // watchFolder is local only, so ask for the file instead
const FIND = 'find . -maxdepth 5 \\( -name node_modules -o -name .git -o -name .venv \\) -prune -o -type f \\( -iname "*.md" -o -iname "*.mdx" -o -iname "*.markdown" \\) -print 2>/dev/null | sort | head -300';
const FIND_WINDOWS = "[Console]::OutputEncoding=[Text.UTF8Encoding]::new($false); Get-ChildItem -Recurse -Depth 4 -File -Filter *.md -ErrorAction SilentlyContinue | Where-Object FullName -notmatch 'node_modules' | Select-Object -First 300 | ForEach-Object { (Resolve-Path -LiteralPath $_.FullName -Relative) -replace '\\\\','/' }";

export default class MarkdownViewer extends View {
  init(_props, cx) {
    this.text = null;
    this.files = null;
    this.message = "讀取中…";
    if (props()?.ids) { this.panel = new SendPanel(cx); return; }
    this.scroll = ScrollHandle.new();
    this.draft = null; // { source, start, quote } being noted, or { id, quote } being edited
    this.input = TextareaState.new({ placeholder: "寫下要 agent 怎麼改…（Ctrl+Enter 加入）", rows: 3 });
    this.input.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });
    this.input.on("change", (_e, cx) => cx.notify());
    this.input.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    if (checking()) return;
    this.load(cx);
    let last = Date.now(), tab = focused()?.tab;
    if (props()?.file) cx.timer.every(TICK, (cx) => {
      const now = Date.now(), switched = tab !== focused()?.tab;
      tab = focused()?.tab;
      if (!this.shown() || (!switched && now - last < POLL)) return;
      last = now;
      this.load(cx, true);
    });
  }

  // Hidden copies keep their timers: only ask while a Markdown tab is on screen.
  shown() {
    const tab = focused()?.tab;
    return Boolean(window()?.visible) && panes().some((x) => x.mod === "md-viewer" && x.tab === tab);
  }

  // quiet: the timer's check. It redraws only on a change and never blanks the page.
  load(cx, quiet = false) {
    if (this.loading) return;
    this.loading = true;
    const p = props() ?? {};
    cx.spawn(async (cx) => {
      const state = () => [this.text, this.problem, this.message, this.baseAt].join("\0"), before = state();
      try {
        if (p.file) {
          const text = await readTextFile(p.file, { on: p.on });
          this.problem = text === null ? "找不到檔案" : null;
          if (text !== null) this.text = text;
          const key = notesKey(p.on, p.file), at = baseInfo(key)?.at ?? null;
          if (at !== this.baseAt) { this.base = at ? await readBase(key).catch(() => null) : null; this.baseAt = at; }
          this.diff = this.base == null || this.text === null ? null : this.compared(this.base, this.text);
        } else await this.list();
      } catch (e) {
        this.problem = "暫時無法讀取";
        if (this.text === null) this.message = `無法讀取：${e}`;
      } finally { this.loading = false; }
      if (this.text === null && p.file && this.problem === "找不到檔案") this.message = this.problem;
      if (!quiet || before !== state()) cx.notify();
    });
  }

  compared(base, text) {
    const last = this.diff;
    return last && last.base === base && last.text === text ? last : { base, text, ...compare(base, text) };
  }

  async list() {
    const f = focused(), space = spaces().find((s) => s.active);
    const on = space?.machine ?? null;
    const cwd = panes().find((x) => x.pane === f?.pane)?.cwd || f?.cwd || space?.folder;
    if (!cwd) { this.message = "No folder"; return; }
    this.from = { cwd, on, space: space?.id };
    const windows = !on && /^[a-z]:/i.test(cwd);
    const r = windows
      ? await exec("powershell", ["-NoProfile", "-Command", FIND_WINDOWS], { cwd })
      : await exec("sh", ["-c", FIND], { cwd, on });
    this.files = r.stdout.split(/\r?\n/).filter(Boolean).map((x) => x.replace(/^\.\//, ""));
    if (!this.files.length) this.message = `No Markdown files in ${cwd}`;
  }

  follow(url, cx) {
    if (/^https?:/i.test(url)) return cx.open_url(url);
    const p = props();
    if (!/\.(md|markdown|mdx)(#.*)?$/i.test(url)) return;
    cx.spawn(async () => {
      const file = await resolve(url, folderOf(p.file), p.on).catch(() => null);
      if (file) await openTab(file, p.on, null, this.terminal());
      else notify({ title: "Markdown file not found", body: url, level: "warning" });
    });
  }

  // Nothing written yet: empty, or still just the passage it was filled with.
  untouched() {
    const plain = (x) => x.replace(/\s+/g, " ").trim(), value = plain(this.input.value());
    return !value || (!this.draft?.id && value === plain(this.draft?.quote ?? ""));
  }

  select(s, cx) {
    if (this.draft && !this.untouched()) return; // keep what's being written
    if (s) {
      const source = s.range ? this.text.slice(s.range.start, s.range.end) : null;
      this.draft = { quote: s.text, source: source || null, start: source ? s.range.start : null };
      this.input.set_value(s.text);
      this.held = false;
      cx.notify();
    } else {
      // Pressing inside the composer also clears the selection: that keeps the draft open.
      const draft = this.draft;
      cx.timer.after(200, (cx) => {
        if (this.draft === draft && !this.typing && !this.held && this.untouched()) this.endDraft(cx);
      });
    }
  }

  endDraft(cx) {
    this.draft = null;
    this.input.set_value("");
    this.input.blur();
    cx.notify();
  }

  save(cx) {
    const note = this.input.value().trim(), d = this.draft;
    if (!d || this.untouched()) return;
    if (d.id) patchNotes(this.key, [d.id], { note, status: "draft" });
    else writeNotes(this.key, [...readNotes(this.key), { id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`, ...d, note, status: "draft", created: Date.now() }]);
    this.endDraft(cx);
  }

  jump(note, cx) {
    const place = locate(this.text, note);
    if (!place?.end) return;
    this.comparing = false;
    cx.notify();
    cx.timer.after(60, (cx) => {
      // TextView reports no text positions: aim by how far into the source the passage is.
      this.aim = Math.max(0, (place.start / this.text.length) * this.scroll.content_size().height - 150);
      cx.notify();
      cx.timer.after(60, (cx) => { this.scroll.scroll_to_item(1); cx.notify(); });
    });
  }

  comparison(t, size) {
    const { rows, count } = this.diff, LIMIT = 600, dim = Math.max(11, size - 4);
    const cell = (side, line, color, key) => {
      const box = h_flex().flex_1().min_w(0).items_start().px(10).py(3).gap(10);
      if (!line) return box.bg(t.surface);
      const { text, ranges } = literal(line.text, line.ranges);
      let view = TextView.markdown(`md-${side}-${key}`, text).selectable(true).raw_html(false);
      for (const [a, b] of ranges) view = view.highlight_range(a, b, `${color.slice(0, 7)}66`);
      return box.when(Boolean(color), (el) => el.bg(`${color.slice(0, 7)}1f`))
        .child(div().w(36).flex_none().text_right().text_size(dim).text_color(t.dim).child(String(line.no)))
        .child(div().flex_1().min_w(0).child(line.text.trim() ? view : " "));
    };
    const heading = (label) => div().flex_1().min_w(0).px(10).py(8).text_size(13).font_semibold().text_color(t.muted).child(label);
    const sent = new Date(this.baseAt), two = (n) => String(n).padStart(2, "0");
    return v_flex().id("md-compare").flex_1().min_w(0).h_full().min_h(0)
      .child(h_flex().flex_none().border_b(1).border_color(t.border)
        .child(heading(`修改前（${sent.getMonth() + 1}/${sent.getDate()} ${two(sent.getHours())}:${two(sent.getMinutes())} 送出時）`))
        .child(div().w(1).h_full().bg(t.border)).child(heading("修改後（目前）")))
      .child(v_flex().id("md-compare-rows").flex_1().min_h(0).overflow_y_scrollbar().text_size(size)
        .when(!count, (el) => el.child(div().p(24).text_color(t.dim).child("和送出時相同，還沒有修改")))
        .when(count > 0, (el) => el.children(rows.slice(0, LIMIT).map((r, i) => r.skip
          ? div().flex_none().py(4).text_center().text_size(dim).text_color(t.dim).bg(t.surface).child(`⋯ ${r.skip} 行未變更`)
          : h_flex().flex_none().w_full().items_stretch()
            .child(cell("before", r.a, r.same ? "" : t.ansi1, i)).child(div().w(1).flex_none().bg(t.border)).child(cell("after", r.b, r.same ? "" : t.ansi2, i)))))
        .when(count > 0 && rows.length > LIMIT, (el) => el.child(div().p(16).text_color(t.blocked).child(`修改太多，只顯示前 ${LIMIT} 行`))));
  }

  composer(t) {
    const d = this.draft, ready = !this.untouched();
    return v_flex().id("md-composer").flex_none().p(12).gap(8).border_t(1).border_color(t.border).bg(t.surface).text_size(13)
      .on_mouse_down("left", () => { this.held = true; })
      .on_key_down((e, cx) => {
        if (e.key === "escape") this.endDraft(cx);
        else if (e.key === "enter" && (e.modifiers?.control || e.modifiers?.platform)) this.save(cx);
        else return;
        cx.stop_propagation();
      })
      .child(div().truncate().text_color(t.muted).child(`${d.id ? "修改備註" : "備註"}：「${d.quote.replace(/\s+/g, " ")}」`))
      .child(h_flex().gap(10).items_end()
        .child(Textarea.new(this.input).flex_1().min_w(0).h(120).p(8).rounded(8).border_1().border_color(this.typing ? t.accent : t.input).bg(t.background).text_color(t.foreground))
        .child(h_flex().id("md-note-clear").h(32).px(12).items_center().rounded(8).cursor_pointer().bg(t.raised).on_click((_e, cx) => { this.input.set_value(""); this.input.focus(); cx.notify(); }).child("清除"))
        .child(h_flex().id("md-note-cancel").h(32).px(12).items_center().rounded(8).cursor_pointer().bg(t.raised).on_click((_e, cx) => this.endDraft(cx)).child("取消"))
        .child(h_flex().id("md-note-save").h(32).px(12).items_center().rounded(8).cursor_pointer().bg(t.solid).text_color(t.solid_foreground).opacity(ready ? 1 : 0.4).on_click((_e, cx) => this.save(cx)).child(d.id ? "儲存" : "加入備註")));
  }

  // The terminal this file was last opened from.
  terminal() {
    const p = props();
    return tabInfo(p.tabKey)?.terminal ?? p.terminal ?? null;
  }

  // As tall as fits: the page's area plus the bars above it. A short pane still gets a usable dialog.
  dialogHeight() {
    return Math.max(520, Math.min(720, this.scroll.viewport_size().height + 80));
  }

  sidebar(t, p, notes) {
    const drafts = notes.filter((n) => n.status === "draft");
    const action = (id, label, act) => div().id(id).px(6).py(3).rounded(5).text_color(t.muted).cursor_pointer().hover((s) => s.bg(t.hover))
      .on_click((_e, cx) => { cx.stop_propagation(); act(cx); }).child(label);
    const remove = (n) => writeNotes(this.key, readNotes(this.key).filter((x) => x.id !== n.id));
    return v_flex().id("md-notes").w(320).flex_none().h_full().min_h(0).border_l(1).border_color(t.border).bg(t.surface).text_size(13)
      .child(h_flex().flex_none().p(12).items_center()
        .child(div().flex_1().font_semibold().child(`備註 ${notes.length}`))
        .when(drafts.length > 0, (el) => el.child(h_flex().id("md-send-open").h(30).px(12).items_center().rounded(8).cursor_pointer().bg(t.solid).text_color(t.solid_foreground)
          .on_click(() => openOverlay({ mod: "md-viewer", kind: "dialog", width: 760, height: this.dialogHeight(),
            props: { file: p.file, on: p.on ?? null, terminal: this.terminal(), key: this.key, ids: drafts.map((n) => n.id) } }))
          .child(`送給 agent（${drafts.length}）`))))
      .child(v_flex().id("md-note-list").flex_1().min_h(0).overflow_y_scrollbar().px(12).pb(12).gap(8)
        .children(notes.map((n) => {
          const place = locate(this.text, n);
          const state = [n.status === "sent" ? "已送出" : n.status === "unsure" ? "可能已送出" : "草稿",
            ...(place === "changed" ? ["原文已變更"] : place ? [] : ["無法標示位置"])].join(" · ");
          return v_flex().id(`md-note-${n.id}`).flex_none().p(10).gap(6).rounded(8).border_1().border_color(t.border).bg(t.background).cursor_pointer()
            .hover((s) => s.border_color(t.accent)).on_click((_e, cx) => this.jump(n, cx))
            .child(div().truncate().text_size(12).text_color(t.dim).child(n.quote.replace(/\s+/g, " ")))
            .child(div().child(n.note))
            .child(h_flex().gap(2).items_center().text_size(12)
              .child(div().flex_1().min_w(0).truncate().text_color(n.status === "unsure" || place === "changed" ? t.blocked : t.dim).child(state))
              .when(n.status === "unsure", (el) => el.child(action(`md-retry-${n.id}`, "改回草稿", () => patchNotes(this.key, [n.id], { status: "draft" }))))
              .child(action(`md-edit-${n.id}`, "修改", (cx) => {
                if (this.draft && !this.draft.id && !this.untouched()) return;
                this.comparing = false;
                this.draft = { id: n.id, quote: n.quote }; this.input.set_value(n.note); this.input.set_selected_range({ start: n.note.length, end: n.note.length }); this.input.focus(); cx.notify();
              }))
              .child(action(`md-del-${n.id}`, n.status === "sent" ? "完成" : "刪除", (cx) => { remove(n); if (this.draft?.id === n.id) this.endDraft(cx); })));
        })));
  }

  render(cx) {
    if (this.panel) return this.panel.render();
    const t = theme(), p = props() ?? {}, size = shared(SIZE) ?? DEFAULT;
    const button = (id, label, act) => div().id(id).px(10).py(4).rounded(6).text_color(t.muted).cursor_pointer()
      .hover((s) => s.bg(t.hover)).on_click((_e, cx) => act(cx)).child(label);
    const resize = (by) => setShared(SIZE, Math.max(12, Math.min(32, size + by)));
    const root = v_flex().id("md-viewer").size_full().min_h(0).bg(t.background).text_color(t.foreground);
    if (!p.file) {
      return root.p(12).gap(8)
        .child(div().px(8).text_size(14).font_semibold().child(this.from ? `Markdown in ${this.from.cwd}` : "Markdown files"))
        .child(v_flex().id("md-files").flex_1().min_h(0).overflow_y_scrollbar()
          .children((this.files ?? []).map((name) => div().id(`md-${name}`).px(8).py(6).rounded(6).text_size(14).cursor_pointer()
            .hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => {
              const { cwd, on, space } = this.from;
              // Closing the list first would stop this before the tab is remembered.
              cx.spawn(async () => {
                await openTab(`${cwd.replace(/[\\/]$/, "")}/${name}`, on, space);
                closeOverlay(p.overlay);
              });
            }).child(name)))
          .when(!this.files?.length, (el) => el.child(div().p(8).text_size(14).text_color(t.dim).child(this.message))));
    }
    this.key = notesKey(p.on, p.file);
    const notes = this.text === null ? [] : sortNotes(this.text, readNotes(this.key));
    const tint = (color, alpha) => `${color.slice(0, 7)}${alpha}`;
    const comparing = Boolean(this.comparing && this.diff);
    let body = null;
    if (this.text !== null) {
      body = TextView.markdown("md-text", this.text).selectable(true).raw_html(false)
        .on_link_click((url, cx) => this.follow(url, cx)).on_selection_change((s, cx) => this.select(s, cx));
      for (const n of notes) {
        const place = locate(this.text, n);
        if (place?.end) body = body.highlight_range(place.start, place.end, tint(n.status === "sent" ? t.ansi4 : t.ansi3, "40"));
      }
      const drafted = this.draft?.source ? locate(this.text, this.draft) : null; // the file may have moved under it
      if (drafted?.end) body = body.highlight_range(drafted.start, drafted.end, tint(t.accent, "50"));
    }
    return root
      .child(h_flex().h(40).flex_none().px(16).gap(4).items_center().border_b(1).border_color(t.border).text_size(13)
        .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(`${p.on ? `${p.on}: ` : ""}${p.file}`))
        .when(Boolean(this.problem) && this.text !== null, (el) => el.child(div().flex_none().text_color(t.blocked).child(`${this.problem}，顯示的是上次內容`)))
        .when(this.diff?.count > 0 || Boolean(this.comparing && this.diff), (el) => el
          .child(h_flex().id("md-compare-toggle").px(10).py(4).rounded(6).cursor_pointer().bg(t.raised).hover((s) => s.bg(t.hover))
            .on_click((_e, cx) => { this.comparing = !this.comparing; cx.notify(); })
            .child(this.comparing ? "回到文件" : `對照修改（${this.diff.count} 處）`))
          .when(Boolean(this.comparing), (el) => el.child(button("md-compare-done", "看過了，清除對照", (cx) => {
            this.comparing = false; this.base = this.diff = null; this.baseAt = null; clearBase(this.key); cx.notify();
          }))))
        .child(button("md-smaller", "A−", () => resize(-1)))
        .child(button("md-larger", "A+", () => resize(1)))
        .child(button("md-reload", "重新載入", (cx) => this.load(cx))))
      .child(h_flex().flex_1().min_h(0).w_full()
        .when(comparing, (el) => el.child(this.comparison(t, size)))
        .when(!comparing, (el) => el.child(div().id("md-scroll").relative().track_scroll(this.scroll).flex_1().min_w(0).h_full().overflow_y_scrollbar()
          .child(h_flex().w_full().justify_center().px(32).py(28)
            .child(div().w_full().max_w(1100).min_w(0).text_size(size)
              .child(body ?? div().text_color(t.dim).child(this.message))))
          .child(div().absolute().left(0).top(this.aim ?? 0).w(1).h(400))))
        .when(notes.length > 0, (el) => el.child(this.sidebar(t, p, notes))))
      .when(Boolean(this.draft) && !comparing, (el) => el.child(this.composer(t)));
  }
}
