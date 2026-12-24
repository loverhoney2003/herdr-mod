// The dialog link.js opens, with props { url }. Enter copies, Esc cancels.
import { View, div } from "gpui-kit";
import { v_flex, h_flex } from "gpui-base";
import { props, closeOverlay, theme } from "herdr";

export default class CopyLink extends View {
  init(_props, cx) {
    this.handle = cx.focus_handle();
    this.handle.focus();
  }

  copy(cx) {
    const p = props();
    cx.write_to_clipboard(p.url);
    closeOverlay(p.overlay);
  }

  render(cx) {
    const t = theme(), p = props() ?? {};
    const button = (id, label, bg, fg, act) => h_flex().id(id).h(32).px(14).items_center().rounded(8).bg(bg).text_color(fg)
      .cursor_pointer().hover((s) => s.opacity(0.88)).on_click((_e, cx) => act(cx)).child(label);
    return v_flex().id("copy-link").track_focus(this.handle)
      .on_key_down((e, cx) => {
        if (e.key === "enter") this.copy(cx);
        else if (e.key === "escape") closeOverlay(props().overlay);
        else return;
        cx.stop_propagation();
      })
      .size_full().min_h(0).p(18).gap(12).bg(t.popover).text_size(13).text_color(t.foreground)
      .child(div().text_size(15).font_semibold().child("Link"))
      .child(div().id("copy-link-url").flex_1().min_h(0).overflow_y_scrollbar().text_color(t.muted).child(p.url ?? ""))
      .child(h_flex().justify_end().gap(8)
        .child(button("open", "Open", t.raised, t.foreground, (cx) => { cx.open_url(p.url); closeOverlay(p.overlay); }))
        .child(button("copy", "Copy URL", t.solid, t.solid_foreground, (cx) => this.copy(cx))));
  }
}
