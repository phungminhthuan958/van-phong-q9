/* 25/12 Quản lý tổng soát: "Việc chờ anh" mỗi trang 1 số (0 / 8 / 15) → 1 NGUỒN DUY NHẤT cho Hôm nay, Trợ lý của anh, Báo cáo vận hành.
   Gồm: hội thoại Zalo 🔔 cần anh (kể cả xin hẹn xem), khách cần anh gọi, khách hẹn xem, việc trợ lý để lại (assist_log "anh" chưa xong, 3 ngày). */
import { sb } from "./supa.js?v=20261227d";

export async function choAnh() {
  const since = new Date(Date.now() - 3 * 864e5).toISOString();
  const [CH, LD, LG] = await Promise.all([
    sb.from("zalo_chat").select("conv,name,why,draft,updated_at").eq("escalate", true).order("updated_at", { ascending: false }).limit(60).then(r => r.error ? null : r.data || []),
    sb.from("leads").select("id,name,phone,who,status,need,next_step,due_at,call_me,updated_at").or("call_me.eq.true,status.eq.hen_xem").not("status", "in", "(da_chot,khong_nhu_cau)").limit(200).then(r => r.error ? null : r.data || []),
    sb.from("assist_log").select("id,at,kind,body,ref,done").eq("kind", "anh").eq("done", false).gte("at", since).order("id", { ascending: false }).limit(200).then(r => r.error ? null : r.data || [])]);
  if (!CH || !LD || !LG) return null;
  const W = [];
  CH.forEach(c => W.push({ k: /hẹn xem/i.test(c.why || "") ? "hen" : "zalo", icon: /hẹn xem/i.test(c.why || "") ? "📅" : "💬", name: c.name || c.conv,
    text: c.draft?.status === "draft" ? "Người lạ, trợ lý soạn sẵn, anh bấm Gửi" : c.why || "Cần anh trả lời", go: "zchat", at: c.updated_at, conv: c.conv }));
  LD.filter(l => l.status === "hen_xem").forEach(l => W.push({ k: "hen", icon: "🏠", name: l.name || l.phone, text: "Hẹn xem nhà" + (l.due_at ? " " + new Date(l.due_at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }) : "") + (l.need ? ": " + l.need : ""), go: "leads", at: l.updated_at, lead: l.id }));
  LD.filter(l => l.call_me && l.status !== "hen_xem").forEach(l => W.push({ k: "goi", icon: "📞", name: l.name || l.phone, text: "Cần anh gọi: " + (l.next_step || l.need || ""), go: "leads", at: l.updated_at, lead: l.id }));
  const seen = new Set();
  LG.forEach(x => { if (seen.has(x.body)) return; seen.add(x.body); W.push({ k: x.ref?.fit ? "fit" : x.ref?.hen ? "hen" : "anh", icon: x.ref?.fit ? "🆕" : x.ref?.hen ? "📅" : "⚠", name: "", text: x.body, go: x.ref?.fit ? "anh" : x.ref?.conv ? "zchat" : "anh", at: x.at, log: x }); });
  return W;
}
