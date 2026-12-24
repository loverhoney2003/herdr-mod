// The "send to agent" dialog: pick an agent on the file's machine, add instructions, read the message, confirm.
import { div } from "gpui-kit";
import { v_flex, h_flex, TextareaState, Textarea } from "gpui-base";
import { props, theme, agents, panes, exec, readTextFile, closeOverlay, notify } from "herdr";
import { folderOf } from "./paths.js";
import { readNotes, patchNotes, readExtra, writeExtra, message } from "./notes.js";
import { baseInfo, writeBase } from "./base.js";

const LIMIT = 20000; // Windows caps a command line at 32,767 characters.
const STATUS = { idle: "閒置", done: "已完成", working: "工作中", blocked: "等待你回應", error: "錯誤" };
const machineOf = (address) => (address.includes("/") ? address.split("/")[0] : null);
const norm = (p) => p.replace(/\\/g, "/").replace(/\/$/, "");
const inside = (file, dir) => Boolean(dir) && norm(file).startsWith(`${norm(dir)}/`);

export class SendPanel {
  constructor(cx) {
    this.roots = {};
    this.error = null;
    this.notes = null;
    const p = props();
    this.extra = TextareaState.new({ placeholder: "例如：語氣要正式、不要動表格、改完先不要 commit", rows: 3 });
    this.extra.set_value(readExtra(p.key));
    this.extra.on("change", (_e, cx) => { writeExtra(p.key, this.extra.value()); cx.notify(); });
    this.extra.on("focus", (_e, cx) => { this.typing = true; cx.notify(); });
    this.extra.on("blur", (_e, cx) => { this.typing = false; cx.notify(); });
    this.target = this.candidates()[0]?.preferred ? this.candidates()[0].address : null;
    cx.spawn(async (cx) => {
      try {
        const text = await readTextFile(p.file, { on: p.on });
        if (text === null) this.error = "找不到這份檔案";
        else {
          this.ids = p.ids;
          this.text = text;
          this.notes = readNotes(p.key).filter((n) => p.ids.includes(n.id));
        }
        this.fileRoot = await this.root(folderOf(p.file));
      } catch (e) { this.error = `無法讀取檔案：${e}`; }
      cx.notify();
      for (const a of this.candidates()) if (a.cwd) this.roots[a.address] = await this.root(a.cwd);
      cx.notify();
    });
  }

  // What will be sent, or null until the file is read.
  get message() {
    return this.notes && message(props().file, this.text, this.notes, this.extra.value());
  }

  async root(cwd) {
    const r = await exec("git", ["rev-parse", "--show-toplevel"], { cwd, on: props().on }).catch(() => null);
    return r?.code === 0 ? norm(r.stdout.trim()) : null;
  }

  candidates() {
    const p = props();
    return agents().filter((a) => machineOf(a.address) === (p.on ?? null)).map((a) => {
      const cwd = panes().find((x) => x.terminal === a.address)?.cwd ?? null;
      const rank = a.address === p.terminal ? 0 : inside(p.file, cwd) ? 1 : 2;
      return { ...a, cwd, rank, preferred: rank < 2 };
    }).sort((a, b) => a.rank - b.rank);
  }

  elsewhere(a) {
    if (!a.cwd || !(a.address in this.roots)) return false;
    const root = this.roots[a.address];
    return root && this.fileRoot ? root !== this.fileRoot : !inside(props().file, a.cwd);
  }

  send(cx) {
    const p = props(), agent = this.candidates().find((a) => a.address === this.target);
    const text = this.message, extra = this.extra.value();
    if (this.busy || !text || text.length > LIMIT || !agent || this.stopped(agent)) return;
    this.busy = true; this.error = null; cx.notify();
    // While earlier notes are still out, keep comparing with the version they were sent from.
    const waiting = readNotes(p.key).some((n) => n.status !== "draft" && !this.ids.includes(n.id));
    // Until hc answers, nobody knows whether it arrived: say so if this is cut short.
    patchNotes(p.key, this.ids, { status: "unsure", to: agent.address });
    cx.spawn(async (cx) => {
      let failed = null;
      if (!waiting || !baseInfo(p.key)) await writeBase(p.key, this.text)
        .catch((e) => notify({ title: "無法保存修改前的版本", body: `這次不會有前後對照：${e}`, level: "warning" }));
      try {
        // hc waits up to 60 s for a person's unfinished draft.
        const r = await exec("hc", ["send", agent.address, text], { timeout: 120000 });
        if (r.code !== 0) failed = (r.stderr || r.stdout).trim() || `hc exit ${r.code}`;
        // Pasted and submitted, but an agent that wasn't busy never started on it.
        else if (agent.status !== "working" && JSON.parse(r.stdout || "{}").started === false) failed = "訊息已貼上，但 agent 沒有開始處理。";
      } catch (e) { failed = String(e); }
      this.busy = false;
      if (failed) this.error = `無法確認是否送達，請先查看 agent 畫面再決定是否重送。\n${failed}`;
      else {
        patchNotes(p.key, this.ids, { status: "sent", sentAt: Date.now() });
        if (this.extra.value() === extra) writeExtra(p.key, "");
        notify({ title: `已送出 ${this.ids.length} 則備註`, body: `${agent.space_name} / ${agent.tab_name}`, level: "success", action: { name: "agent.focus", args: { terminal: agent.address } } });
        closeOverlay(p.overlay);
      }
      cx.notify();
    });
  }

  stopped = (a) => a.status === "blocked" || a.status === "error";

  render() {
    const t = theme(), p = props(), list = this.candidates(), picked = list.find((a) => a.address === this.target);
    const text = this.message, tooLong = (text?.length ?? 0) > LIMIT;
    const ready = Boolean(text && picked && !this.stopped(picked) && !tooLong && !this.busy);
    const warnings = [];
    if (picked?.status === "working") warnings.push("這個 agent 正在工作，訊息可能會排隊或插入目前的工作。");
    if (picked && this.stopped(picked)) warnings.push("這個 agent 正在等你回應或發生錯誤，請先到它的畫面處理。");
    if (picked && this.elsewhere(picked)) warnings.push(`這個 agent 在另一個資料夾工作：${picked.cwd}`);
    if (tooLong) warnings.push("內容太長，請先刪除或分批送出。");
    return v_flex().id("md-send").size_full().min_h(0).p(18).gap(10).bg(t.popover).text_color(t.foreground).text_size(13)
      .child(div().text_size(15).font_semibold().child(`送給 agent（${p.ids.length} 則備註）`))
      .child(v_flex().id("md-agents").h(Math.min(190, Math.max(1, list.length) * 36)).flex_none().overflow_y_scrollbar().gap(2)
        .children(list.map((a) => h_flex().id(`md-agent-${a.address}`).flex_none().px(10).py(7).gap(10).items_center().rounded(7).cursor_pointer()
          .bg(a.address === this.target ? t.selected : t.popover).hover((s) => s.bg(t.hover))
          .on_click((_e, cx) => { if (!this.busy) { this.target = a.address; cx.notify(); } })
          .child(div().size(8).rounded(4).flex_none().bg(t[a.status] ?? t.unknown))
          .child(div().flex_none().child(`${a.space_name} / ${a.tab_name}`))
          .child(div().flex_1().min_w(0).truncate().text_color(t.dim).child(`${a.address} · ${a.cwd ?? ""}`))
          .child(div().flex_none().text_color(t.muted).child(STATUS[a.status] ?? a.status))))
        .when(!list.length, (el) => el.child(div().p(8).text_color(t.dim).child("這台機器上沒有 agent"))))
      .child(v_flex().flex_none().gap(6)
        .child(div().text_color(t.muted).child("補充說明（選填，適用於這次所有修改）"))
        .child(Textarea.new(this.extra).w_full().h(76).p(8).rounded(8).border_1().border_color(this.typing ? t.accent : t.input).bg(t.background).text_color(t.foreground)))
      .children(warnings.map((w) => div().flex_none().text_color(t.blocked).child(w)))
      .child(div().id("md-send-preview").flex_1().min_h(0).overflow_y_scrollbar().p(12).rounded(8).border_1().border_color(t.border).bg(t.background)
        .child(v_flex().children((text ?? "讀取中…").split("\n").map((l) => div().min_h(18).child(l)))))
      .when(Boolean(this.error), (el) => el.child(div().flex_none().text_color(t.ansi1).child(this.error)))
      .child(h_flex().flex_none().justify_end().gap(8)
        .child(h_flex().id("md-send-cancel").h(32).px(14).items_center().rounded(8).bg(t.raised).cursor_pointer()
          .on_click(() => closeOverlay(p.overlay)).child("取消"))
        .child(h_flex().id("md-send-ok").h(32).px(14).items_center().rounded(8).bg(t.solid).text_color(t.solid_foreground)
          .opacity(ready ? 1 : 0.4).when(ready, (el) => el.cursor_pointer().on_click((_e, cx) => this.send(cx)))
          .child(this.busy ? "送出中…" : "確認送出")));
  }
}
