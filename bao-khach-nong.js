/* 25/12 anh duyệt (thẻ quyết định "App ntfy"): khách để SĐT hoặc xin hẹn xem → báo NGAY về điện thoại anh qua app ntfy.
   Tab web Admin (máy tính luôn mở) kiểm mỗi phút. Kênh ntfy lưu trong Bộ nhớ trợ lý (dòng NTFY_TOPIC, tắt, chỉ Admin), KHÔNG để trong mã nguồn công khai.
   Tin báo chỉ có tên + nhu cầu, KHÔNG có SĐT. Chống báo trùng bằng assist_log kind "ntfy". */
import { sb } from "./supa.js?v=20261225p";

let started = false;
export async function startHotNotify() {
  if (started) return; started = true;
  const { data } = await sb.from("ai_memory").select("body").like("body", "NTFY_TOPIC:%").limit(1);
  const topic = String(data?.[0]?.body || "").slice(11).trim(); if (!/^[\w-]{10,64}$/.test(topic)) return;
  const tick = async () => {
    try {
      const since = new Date(Date.now() - 15 * 60e3).toISOString();
      const { data: L } = await sb.from("leads").select("id,name,who,dept,source,need,status,phone,created_at,updated_at").or(`created_at.gte.${since},and(status.eq.hen_xem,updated_at.gte.${since})`).limit(30);
      const hot = (L || []).flatMap(l => [
        l.phone && ["khach", "chu"].includes(l.who) && new Date(l.created_at) >= new Date(since) ? { l, ev: "sdt" } : null,
        l.status === "hen_xem" ? { l, ev: "hen" } : null].filter(Boolean));
      if (!hot.length) return;
      const { data: done } = await sb.from("assist_log").select("ref").eq("kind", "ntfy").gte("at", new Date(Date.now() - 3 * 864e5).toISOString()).limit(500);
      const seen = new Set((done || []).map(r => r.ref?.lead + ":" + r.ref?.ev));
      for (const { l, ev } of hot) {
        if (seen.has(l.id + ":" + ev)) continue;
        await sb.from("assist_log").insert({ kind: "ntfy", body: (ev === "hen" ? "Báo hẹn xem: " : "Báo khách mới: ") + (l.name || ""), ref: { lead: l.id, ev }, done: true });
        const kenh = /facebook|fb/i.test((l.dept || "") + (l.source || "")) ? "FB" : /zalo/i.test((l.dept || "") + (l.source || "")) ? "Zalo" : /web|trang/i.test(l.source || "") ? "web" : (l.dept || "");
        const title = ev === "hen" ? "📅 Khách xin hẹn xem" : l.who === "chu" ? "🏠 Chủ nhà mới để SĐT" : "🔥 Khách mới để SĐT";
        const body = `${l.name || "Khách"}${kenh ? " (" + kenh + ")" : ""}: ${String(l.need || "chưa rõ nhu cầu").slice(0, 160)}`;
        await fetch("https://ntfy.sh/" + topic, { method: "POST", body, headers: { Title: encodeURIComponent(title).length === title.length ? title : "=?UTF-8?B?" + btoa(unescape(encodeURIComponent(title))) + "?=", Priority: "high", Tags: ev === "hen" ? "calendar" : "fire", Click: "https://mtgroupq9.com/app.html?go=leads" } }).catch(() => {});
      }
    } catch { /* bỏ qua, phút sau thử lại */ }
  };
  tick(); setInterval(tick, 60e3);
}
