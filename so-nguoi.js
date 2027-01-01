// 31/12 anh chốt bản mới, bước 1 "Sổ người" (Admin): mọi chủ, khách, sales trên Zalo/Messenger ở 1 chỗ.
// - Công tắc tự nhắn: chung Zalo, chung Messenger (ai_memory "TU_GUI_ZALO|FB: mo|tat <giờ>"), mặc định TẮT, chỉ anh bấm.
// - Từng người: anh xem, nhắn trước, xác nhận vai (1 người có thể 2 vai), nam/nữ, xưng hô → DUYỆT (= bật AI cho người đó, dùng luôn về sau).
// - Ghi chú giao việc từng người: não đọc trước khi viết, ưu tiên hơn luật chung (trừ giá, cọc, giảm phí).
// - AI viết thử KHÔNG gửi, anh bấm "Giống anh" / "Không giống" + sửa câu → lưu mẫu cho não học.
// - Bước 2: "🧾 AI cô đọng" điền Cần / Đã nói / Đã hứa / Việc tiếp + ngày chăm tiếp (anh xem rồi Lưu); ngày chăm → lọc "Chăm hôm nay".
// Lưu: assist_log kind "hoso" (ref {conv,vai,gioi,goi,xung,can,noi,hua,viec,hen,giao}), kind "duyet" (ref {conv, ok}), kind "cham_ai".
// Soát 31/12 tối (Quản lý tổng): sổ dựng cả từ zalo_chat_log (có người không có dòng zalo_chat), giữ chữ đang gõ, bỏ nhóm/người nhà khỏi danh sách duyệt,
// điền sẵn vai theo tên (CN/Chủ = chủ, Sale = sales, KM/KT = khách), nhãn trạng thái theo công tắc, "xem thêm", gửi ảnh.
import { sb } from "./supa.js?v=20270106m";
import { ICO_ZALO, ICO_FB } from "./he-thong.js?v=20270106m";

async function allRows(mk, max = 10000) { const out = []; for (let i = 0; i < max; i += 1000) { const { data, error } = await mk().range(i, Math.min(i + 999, max - 1)); if (error) return out.length ? { data: out } : { data: null, error }; out.push(...(data || [])); if ((data || []).length < 1000) break; } return { data: out }; }
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nx = s => String(s || "").replace(/\s+/g, " ").trim();
const vn = t => new Date(+new Date(t) + 7 * 3600e3).toISOString();
const hhmm = t => { if (!t) return ""; const v = vn(t), now = vn(Date.now()); return v.slice(0, 10) === now.slice(0, 10) ? v.slice(11, 16) : v.slice(8, 10) + "/" + v.slice(5, 7) + " " + v.slice(11, 16); };
const vnDay = (d = new Date()) => vn(d).slice(0, 10);
const VAI = [["khach", "Khách"], ["chu", "Chủ"], ["sales", "Sales"]];
const UI = { q: "", f: "cho", open: "", msg: {}, viet: {}, draft: {}, form: {}, img: {}, n: 60, cd: {} };
// nhóm, trang, ứng dụng, người nhà / người trong công ty: không đưa vào danh sách duyệt
const KHAC = /an\s*t[íi]n\s*gia|mtgroup|\bmtg\b|zalo\s*(official|pay)|zbusiness|^(ba|bố|mẹ|má|vợ|chồng)$|official|thông báo|thong bao|ngân hàng|ngan hang|bank|shinhan|thegioididong|dienmayxanh|timviec|vieclam|game|shopee|lazada|grab|tiki|viettel|mobifone|vinaphone|fpt|shop|store|center|news|^nh[oó]m|^group|cty|c[oô]ng\s*ty|congdong|c[ộo]ng\s*đ[ồo]ng|nhathuoc|nhà\s*thuốc|^tiem|tiệm|^team|chotot|chợ\s*tốt|survival|homeplus|phukien|phụ\s*kiện|garage|spa\b|lock|đăng\s*ký\s*xem|dang\s*ky\s*xem|chém\s*gió|chem\s*gio|hàng\s*nắm\s*chủ|hang\s*nam\s*chu|premium|foods?\b/i;
const bo = s => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/đ/gi, "d").toLowerCase();
// soát lần 3: tên dính liền (lấy từ mã hội thoại, vd "cns103...", "kmtrinh") cũng đoán được vai
const vaiTen = n => { n = String(n || "").normalize("NFC").trim(); const v = [], x = bo(n), lien = !/\s/.test(n);
  const B = "(?=[\\s.:,_-]|s?\\d|$)"; if (lien ? /^(cn|chunha|chu\d)/.test(x) : new RegExp("^(cn|chu)" + B, "i").test(x)) v.push("chu"); if (lien ? /^(sales?|sl\d)/.test(x) : new RegExp("^(sales?|sl)" + B, "i").test(x)) v.push("sales"); if (new RegExp("^(km|kt|khach)" + (lien ? "" : B), "i").test(x)) v.push("khach"); return v; };
// không phải người: tên kiểu trang / dịch vụ, hoặc chỉ có tin tới mà tên toàn chữ số
const khongNguoi = (n, coOut) => KHAC.test(n) || KHAC.test(bo(n)) || (!coOut && /\d{3,}/.test(n) && !vaiTen(n).length);

async function congTac() {
  const { data } = await sb.from("ai_memory").select("id,body").like("body", "TU_GUI_%").order("id", { ascending: false }).limit(10);
  const g = k => { const r = (data || []).find(x => String(x.body).startsWith(k + ":")); const m = String(r?.body || "").match(/:\s*(mo|tat)\s*(\S*)/); return { id: r?.id, mo: m?.[1] === "mo", at: m?.[2] || "" }; };
  return { zalo: g("TU_GUI_ZALO"), fb: g("TU_GUI_FB") };
}
async function setCongTac(k, mo, cur) {
  const body = `${k}: ${mo ? "mo" : "tat"} ${new Date().toISOString()}`;
  if (cur?.id) return sb.from("ai_memory").update({ body, active: false }).eq("id", cur.id);
  return sb.from("ai_memory").insert({ kind: "du_an", scope: "admin", body, active: false });
}

async function load() {
  const since = new Date(Date.now() - 60 * 864e5).toISOString();
  const [{ data: Z }, { data: G }, { data: H }, { data: D }] = await Promise.all([
    allRows(() => sb.from("zalo_chat").select("conv,name,who,need,last_in,last_in_at,last_reply_at,escalate,why,lead_id,updated_at").order("updated_at", { ascending: false }), 5000),
    allRows(() => sb.from("zalo_chat_log").select("conv,dir,body,at,ext").in("dir", ["in", "out"]).gte("at", since).order("at", { ascending: false }), 20000),
    allRows(() => sb.from("assist_log").select("ref,at").eq("kind", "hoso").order("id"), 20000),
    allRows(() => sb.from("assist_log").select("ref,at").eq("kind", "duyet").order("id"), 20000)]);
  const HS = new Map(), DU = new Map(), ZM = new Map((Z || []).map(z => [z.conv, z])), LG = new Map();
  (H || []).forEach(r => r.ref?.conv && HS.set(r.ref.conv, r.ref));
  (D || []).forEach(r => r.ref?.conv && DU.set(r.ref.conv, { ok: !!r.ref.ok, at: r.at }));
  // nhật ký tin: tin cuối của họ / của mình theo từng cuộc (bảng zalo_chat có thể thiếu người hoặc giờ cũ)
  for (const m of G || []) { if (!/^(u-|fb:)/.test(m.conv || "")) continue; const g = LG.get(m.conv) || {}; if (!g.at) g.at = m.at;
    if (m.dir === "in" && !g.in) g.in = m; if (m.dir === "out") g.coOut = 1; if (m.dir === "out" && !g.out) g.out = { ...m, bot: /^bot:/.test(m.ext || "") }; LG.set(m.conv, g); }
  const convs = [...new Set([...LG.keys(), ...(Z || []).map(z => z.conv).filter(c => /^(u-|fb:)/.test(c || ""))])];
  const ids = [...new Set(convs.map(c => ZM.get(c)?.lead_id).filter(Boolean))], LD = new Map();
  for (let i = 0; i < ids.length; i += 150) { const { data } = await sb.from("leads").select("id,status,next_step,due_at").in("id", ids.slice(i, i + 150)); (data || []).forEach(l => LD.set(l.id, l)); }
  return convs.map(conv => { const z = ZM.get(conv) || { conv }, g = LG.get(conv) || {};
    const name = z.name || (conv.startsWith("fb:") ? "Messenger " + conv.slice(3, 12) : conv.slice(2).replace(/[-_]+/g, " "));
    const li = g.in && (!z.last_in_at || g.in.at > z.last_in_at) ? { t: g.in.body, at: g.in.at } : { t: z.last_in, at: z.last_in_at };
    return { ...z, conv, name, fb: conv.startsWith("fb:"), last_in: li.t, last_in_at: li.at, last_out: g.out || null, last_at: g.at || z.updated_at,
      khac: z.who === "khac" || z.who === "nha" || (["khach", "chu", "sales"].includes(z.who) || HS.get(conv)?.vai?.length ? /an\s*t[íi]n\s*gia|mtgroup|\bmtg\b/i.test(name) : khongNguoi(name, g.coOut || z.last_reply_at)), hs: HS.get(conv) || null, du: DU.get(conv) || null, lead: LD.get(z.lead_id) || null };
  }).sort((a, b) => String(b.last_at || "").localeCompare(String(a.last_at || "")));
}

let CT = null;
const trangThai = p => {
  const sw = CT?.[p.fb ? "fb" : "zalo"]?.mo;
  if (p.khac && !p.du?.ok) return ["khac", "Nhóm / người nhà / khác"];
  if (!p.du?.ok) return ["moi", "⚪ Chưa duyệt"];
  if (p.lead?.status === "khong_nhu_cau") return ["ngung", "⏹ Ngưng chăm (hết nhu cầu)"];
  if (p.last_out && !p.last_out.bot && p.last_out.at > p.du.at) return ["dung", "⏸ Anh vừa nhắn: AI dừng, bật lại khi anh muốn"];
  if (!sw) return ["duyet", `✅ Đã duyệt · công tắc ${p.fb ? "Messenger" : "Zalo"} đang TẮT`];
  return ["ai", "🟢 AI tự nhắn"];
};

async function chat(conv) {
  const { data } = await sb.from("zalo_chat_log").select("id,dir,body,at,ext").eq("conv", conv).in("dir", ["in", "out", "fail"]).order("at", { ascending: false, nullsFirst: false }).limit(50);
  return (data || []).reverse().map(m => ({ who: m.dir === "in" ? "ho" : m.dir === "fail" ? "loi" : /^bot:/.test(m.ext || "") ? "bot" : "anh", body: m.body, at: m.at }));
}
async function guiTuWeb(p, text, photo) {
  const ref = { conv: p.conv, tu_anh: true, draft: { send: text, items: photo ? [{ photos: [photo], text: "" }] : [] }, ...(p.fb ? { fb: true } : {}) };
  let d = new Date();
  for (let k = 0; k < 6; k++) { const { error } = await sb.from("zalo_out").insert({ day: vnDay(d), kind: "duyet", phone: p.fb ? p.conv : "anh:" + Date.now(), name: p.name, body: text || "[gửi ảnh]", status: "queued", ref });
    if (!error) return null; if (!/duplicate|unique/i.test(error.message)) return error.message; d = new Date(+d + 864e5); }
  return "trùng tin chờ gửi, đợi tin trước đi xong";
}
// giá trị ô: chữ anh đang gõ (UI.form) > hồ sơ đã lưu > đoán từ tên / sổ cũ
const fv = (p, k) => { const f = UI.form[p.conv] || {}; if (k in f) return f[k]; const h = p.hs || {};
  if (k === "vai") return h.vai || (vaiTen(p.name).length ? vaiTen(p.name) : ["khach", "chu", "sales"].includes(p.who) ? [p.who] : []);
  if (k === "can") return h.can ?? p.need ?? ""; if (k === "xung") return h.xung || "em"; if (k === "viec") return h.viec ?? p.lead?.next_step ?? "";
  if (k === "hen") return h.hen || (p.lead?.due_at ? vnDay(new Date(p.lead.due_at)) : ""); return h[k] ?? ""; };

const msHtml = M => M ? M.length ? M.map(m => `<div class="sn-m ${m.who}"><div class="sn-w">${{ ho: "Họ", anh: "Anh", bot: "🤖 AI", loi: "⚠ Lỗi" }[m.who]} · ${hhmm(m.at)}</div>${esc(m.body).replace(/\n/g, "<br>")}</div>`).join("") : '<div class="muted">Chưa có tin</div>' : '<div class="muted">Đang tải tin…</div>';
// 31/12 19h16 anh: xưng hô phải đủ (cô, dì, chú, bác, anh, chị, em, cha con, mẹ con…) cho phù hợp nhất
const GOI = ["", "anh", "chị", "em", "cô", "dì", "chú", "bác", "cậu", "mợ", "thím", "dượng", "ông", "bà", "cha", "ba", "mẹ", "má", "con", "cháu", "bạn"];
const XUNG = ["em", "anh", "chị", "con", "cháu", "cô", "chú", "mình"];
// chọn cách gọi → tự gợi ý mình xưng (anh đổi lại được): người lớn tuổi → con; gọi em/con/cháu → anh
export const xungGoiY = g => ["cô", "dì", "chú", "bác", "cậu", "mợ", "thím", "dượng", "ông", "bà", "cha", "ba", "mẹ", "má"].includes(g) ? "con" : ["em", "con", "cháu"].includes(g) ? "anh" : g === "bạn" ? "mình" : "em";
function form(p, i) {
  const vai = fv(p, "vai"), M = UI.msg[p.conv], V = UI.viet[p.conv], gioi = fv(p, "gioi"), goi = fv(p, "goi"), xung = fv(p, "xung");
  // 31/12 19h07 anh: "cần gọn lại" → 1 dòng chip Là ai / Giới / Gọi / Xưng, khung chat lên trên, hồ sơ chi tiết gấp lại
  return `<div class="sn-b">
    <div class="sn-g sn-chip">${VAI.map(([k, l]) => `<label><input type="checkbox" data-sv="${k}" ${vai.includes(k) ? "checked" : ""}>${l}</label>`).join("")}<i class="sn-sep"></i>${[["nam", "Nam"], ["nu", "Nữ"]].map(([k, l]) => `<label><input type="radio" name="sg${i}" value="${k}" data-sgioi ${gioi === k ? "checked" : ""}>${l}</label>`).join("")}<i class="sn-sep"></i>
      <span class="sn-sl">gọi <select data-sgoi>${GOI.map(x => `<option ${goi === x ? "selected" : ""} value="${x}">${x || "?"}</option>`).join("")}</select> xưng <select data-sxung>${XUNG.map(x => `<option ${xung === x ? "selected" : ""}>${x}</option>`).join("")}</select></span>${!p.hs && vaiTen(p.name).length ? '<span class="muted" style="font-size:12px">(đoán theo tên)</span>' : ""}</div>
    <div class="sn-ms">${msHtml(M)}</div>
    ${UI.img[p.conv] ? `<div><img src="${esc(UI.img[p.conv])}" style="max-width:120px;border-radius:8px"> <button class="btn sm ghost" type="button" data-simgx="${i}">✕ Bỏ ảnh</button></div>` : ""}
    <div class="sn-c">${p.fb ? "" : `<label class="sn-ib" title="Gửi ảnh">📷<input type="file" accept="image/*" data-simg="${i}" hidden></label>`}<textarea rows="1" data-sdraft="${i}" placeholder="Anh nhắn ${esc(p.name || "")}…">${esc(UI.draft[p.conv] || "")}</textarea><button class="btn sm primary" type="button" data-ssend="${i}">Gửi</button></div>
    <div class="sn-a"><span class="sn-ai"><b>Ai nhắn người này:</b> ${(() => { const ai = p.du?.ok && trangThai(p)[0] !== "dung";   // 31/12 19h16 anh: duyệt từng tài khoản = chọn ai được nhắn
        return `<button type="button" class="${ai ? "" : "on"}" ${ai ? `data-sduyet="${i}" data-ok="0"` : ""}>👤 Chỉ anh</button>${p.khac && !p.du?.ok ? "" : `<button type="button" class="${ai ? "on" : ""}" ${ai ? "" : `data-sduyet="${i}" data-ok="1"`}>🤖 Anh + AI</button>`}`; })()}</span>${p.khac && !p.du?.ok ? '<span class="muted" style="font-size:12px">nhóm / người nhà</span>' : ""}
      <button class="btn sm ghost" type="button" data-sviet="${i}">🤖 AI viết thử (không gửi)</button></div>
    ${V ? `<div class="sn-v">${V.wait ? "Đang viết…" : V.err ? "⚠ " + esc(V.err) : `<div class="muted">Họ: ${esc(nx(V.ho).slice(0, 160))}</div><div class="sn-vt">${esc(V.text || "(AI im, không trả lời" + (V.viec === "de_anh" ? ": để anh" : "") + ")")}</div>
      ${V.kq ? `<div class="muted">✓ Đã chấm: ${V.kq === "giong" ? "giống anh" : "không giống"}</div>` : `<div class="sn-a"><button class="btn sm" type="button" data-scham="${i}" data-kq="giong">👍 Giống anh</button><button class="btn sm ghost" type="button" data-scham="${i}" data-kq="lech">👎 Không giống, sửa câu</button></div>`}`}</div>` : ""}
    <details class="sn-d" data-shs="${esc(p.conv)}" ${UI.hsOpen?.[p.conv] ? "open" : ""}><summary>📝 Hồ sơ${fv(p, "can") ? ": " + esc(String(fv(p, "can")).slice(0, 60)) : ""}${fv(p, "hen") ? " · chăm " + esc(fv(p, "hen").slice(8, 10) + "/" + fv(p, "hen").slice(5, 7)) : ""}</summary>
    <div class="sn-a"><button class="btn sm ghost" type="button" data-scd="${i}">🧾 AI cô đọng</button>${UI.cd[p.conv] ? `<span class="muted" style="font-size:13px">${esc(UI.cd[p.conv])}</span>` : ""}</div>
    <label class="sn-l">Cần gì / có căn gì<input data-sf2="can" value="${esc(fv(p, "can"))}" placeholder="vd thuê 2PN ~8tr, S1–S3, có nội thất"></label>
    <label class="sn-l">Đã nói gì<textarea rows="2" data-sf2="noi" placeholder="vd đã gửi 3 căn S2, chê xa thang">${esc(fv(p, "noi"))}</textarea></label>
    <div class="sn-g"><label class="sn-l" style="flex:1 1 200px">Đã hứa gì<input data-sf2="hua" value="${esc(fv(p, "hua"))}"></label><label class="sn-l" style="flex:1 1 200px">Việc tiếp theo<input data-sf2="viec" value="${esc(fv(p, "viec"))}"></label>
      <label class="sn-l">Chăm tiếp<input type="date" data-sf2="hen" value="${esc(fv(p, "hen"))}"></label></div>
    <label class="sn-l">✍️ Giao việc cho AI<textarea rows="2" data-sf2="giao" placeholder="vd chỉ gửi căn dưới 8tr, mỗi tuần hỏi thăm 1 lần">${esc(fv(p, "giao"))}</textarea></label>
    <div class="sn-a"><button class="btn sm" type="button" data-sluu="${i}">💾 Lưu hồ sơ</button></div></details>
  </div>`;
}

export async function loadSoNguoi(el, { toast } = {}) {
  if (!el) return;
  el.innerHTML = '<div class="muted">Đang tải sổ người…</div>';
  let P = [];
  try { [P, CT] = await Promise.all([load(), congTac()]); } catch (e) { el.innerHTML = `<div class="muted">Chưa tải được: ${esc(e.message)}</div>`; return; }
  const gan = p => p.last_in_at && Date.now() - new Date(p.last_in_at) < 30 * 864e5;
  const locF = (p, f) => { const k = trangThai(p)[0], hen = fv(p, "hen");
    return f === "tat" ? true : f === "cho" ? k === "moi" && gan(p) : f === "ai" ? ["ai", "duyet"].includes(k) : f === "dung" ? ["dung", "ngung"].includes(k) : f === "hen" ? k !== "khac" && !!hen && hen <= vnDay() : f === "khac" ? k === "khac" : true; };
  const all = () => { const q = bo(UI.q).trim(), q2 = q.replace(/\s+/g, ""); return P.filter(p => { if (!q) return locF(p, UI.f); const n = bo(p.name), c = bo(fv(p, "can")); return (n.includes(q) || n.replace(/\s+/g, "").includes(q2) || bo(p.conv).includes(q2) || c.includes(q)) && locF(p, UI.f); }); };
  const list = () => all().slice(0, UI.n);
  // bước 5: AI tập theo mẫu câu anh dạy, anh chấm. Không gửi ai.
  const tapHtml = () => { const T = UI.tap; if (!T) return '<div class="muted">Đang tải mẫu câu…</div>';
    if (!T.L.length) return '<div class="muted">Chưa có mẫu câu nào trong bộ nhớ AI</div>';
    const done = T.L.filter(t => t.kq).length, ok = T.L.filter(t => t.kq === "giong").length;
    return `<div class="muted" style="margin:6px 0">AI viết như lúc nhắn thật cho từng tình huống trong mẫu câu của anh, không gửi cho ai. Anh chấm 👍 hoặc sửa câu 👎, câu anh sửa được lưu cho AI học. Đã chấm ${done}/${T.L.length}, giống anh ${ok}.</div>
    <div class="sn-a" style="margin-bottom:6px"><button class="btn sm primary" type="button" data-tapn="5">🤖 Viết 5 câu chưa viết</button></div>
    ${T.L.map((t, i) => `<div class="sn-r"><div class="sn-b" style="padding-top:8px"><div><b>Họ:</b> ${esc(t.ho)}</div>
      <div class="sn-vt" style="color:#1a7f37"><b>Anh:</b> ${esc(t.anh)}${t.ghi ? ` <span class="muted">(${esc(t.ghi)})</span>` : ""}</div>
      ${t.wait ? '<div class="muted">Đang viết…</div>' : t.err ? `<div class="e">⚠ ${esc(t.err)}</div>` : t.ai != null ? `<div class="sn-v"><b>🤖 AI:</b> <span class="sn-vt">${esc(t.ai || "(AI im" + (t.viec === "de_anh" ? ", để anh" : "") + ")")}</span>
        ${t.kq ? `<div class="muted">✓ ${t.kq === "giong" ? "Giống anh" : "Anh đã sửa: " + esc(t.sua)}</div>` : `<div class="sn-a"><button class="btn sm" type="button" data-tapk="${i}" data-kq="giong">👍 Giống anh</button><button class="btn sm ghost" type="button" data-tapk="${i}" data-kq="lech">👎 Không giống, sửa câu</button></div>`}</div>` : ""}
      <div class="sn-a"><button class="btn sm ghost" type="button" data-tapv="${i}">${t.ai != null ? "Viết lại" : "🤖 Viết thử"}</button></div></div></div>`).join("")}`; };
  const tapViet1 = async i => { const t = UI.tap.L[i]; t.wait = 1; t.err = ""; t.kq = ""; paint();
    try { const { tapViet } = await import("./zalo-nhap.js?v=20270106m"); const r = await tapViet(t); if (r.err) t.err = r.err; else { t.ai = r.text; t.viec = r.viec; } } catch (er) { t.err = er.message; }
    t.wait = 0; paint(); };
  const paint = () => { const A = all(), L = A.slice(0, UI.n), cnt = f => P.filter(p => locF(p, f)).length;
    el.innerHTML = `<h4>👥 Sổ người <span class="muted" style="font-weight:500">— chủ, khách, sales trên Zalo + Messenger. Anh xem, nhắn, xác nhận rồi duyệt; duyệt rồi AI mới tự nhắn người đó</span></h4>
    <div class="sn-sw">${[["zalo", ICO_ZALO + " Tự nhắn Zalo"], ["fb", ICO_FB + " Tự nhắn Messenger"]].map(([k, l]) => `<button type="button" class="sn-t ${CT[k].mo ? "on" : ""}" data-sct="${k}">${l}: <b>${CT[k].mo ? "MỞ" : "TẮT"}</b>${CT[k].mo && CT[k].at ? ` <span class="muted">từ ${hhmm(CT[k].at)}</span>` : ""}</button>`).join("")}
      <div class="muted" style="flex-basis:100%;font-size:12px">Mở thì AI chỉ trả lời tin tới SAU lúc mở, của người đã duyệt; tin cũ vẫn để anh. AI không tự mở lời với người mới, không tự trả lời trong nhóm. Anh tự nhắn vào cuộc nào thì AI dừng cuộc đó tới khi anh bật lại.</div></div>
    <div class="sn-f"><input type="search" placeholder="Tìm tên / nhu cầu…" value="${esc(UI.q)}" data-sq>
      ${[["cho", "Chờ anh duyệt"], ["hen", "Chăm hôm nay"], ["ai", "Đã duyệt"], ["dung", "Đang dừng / ngưng"], ["khac", "Nhóm / khác"], ["tat", "Tất cả"]].map(([k, l]) => `<button type="button" class="btn sm${UI.f === k ? " primary" : " ghost"}" data-sf="${k}">${l} (${cnt(k)})</button>`).join("")}<button type="button" class="btn sm${UI.f === "tap" ? " primary" : " ghost"}" data-sf="tap">🎓 AI tập theo mẫu</button></div>
    ${UI.f === "tap" ? tapHtml() : L.length ? L.map((p, i) => { const [k, t] = trangThai(p), vai = fv(p, "vai").map(v => ({ khach: "Khách", chu: "Chủ", sales: "Sales" }[v] || v)).join(" + "), hen = fv(p, "hen");
      return `<div class="sn-r${UI.open === p.conv ? " open" : ""}"><button class="sn-h" type="button" data-so="${i}"><span class="sn-n">${p.fb ? ICO_FB : ICO_ZALO} ${esc(p.name)}</span>${vai && k !== "khac" ? `<span class="sn-tag">${esc(vai)}</span>` : ""}<span class="sn-st ${k}">${esc(t)}</span>
        <span class="sn-p">${p.last_in ? "Họ nhắn " + hhmm(p.last_in_at) + ": " + esc(nx(p.last_in).slice(0, 80)) : ""}${p.last_out ? ` · ${p.last_out.bot ? "🤖 AI" : "Anh"} nhắn ${hhmm(p.last_out.at)}` : ""}${hen ? ` · chăm tiếp ${hen.slice(8, 10)}/${hen.slice(5, 7)}` : ""}${fv(p, "giao") ? " · ✍️ có giao việc" : ""}</span></button>
        ${UI.open === p.conv ? form(p, i) : ""}</div>`; }).join("") : '<div class="muted">Không có ai trong mục này</div>'}
    ${UI.f !== "tap" && A.length > L.length ? `<button class="btn sm ghost" type="button" data-smore="1" style="width:100%;margin-top:8px">Xem thêm (còn ${A.length - L.length} người)</button>` : ""}
    <style>#soBox{min-width:0;max-width:100%;overflow-x:hidden}.sn-sw{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 10px}.sn-t{all:unset;cursor:pointer;padding:8px 12px;border-radius:10px;border:1px solid #d5dce6;display:inline-flex;flex-wrap:wrap;gap:6px;align-items:center;max-width:100%;box-sizing:border-box}.sn-t.on{background:#dff3e4;border-color:#7cc58f}
    .sn-f{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}.sn-f input{flex:1 1 180px;min-width:0;font-size:16px;padding:6px 10px;border:1px solid #d5dce6;border-radius:10px}
    .sn-r{border-top:1px solid var(--line);min-width:0;max-width:100%}.sn-h{all:unset;box-sizing:border-box;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;width:100%;max-width:100%;min-width:0;padding:10px 2px;cursor:pointer}.sn-n{font-weight:600;display:inline-flex;gap:6px;align-items:center;min-width:0;overflow-wrap:anywhere}
    .sn-tag{font-size:11px;padding:2px 6px;border-radius:9px;background:#eef}.sn-st{font-size:12px;margin-left:auto}.sn-st.ai{color:#1a7f37}.sn-st.duyet{color:#1a7f37;opacity:.75}.sn-st.moi{color:#9a6700}.sn-st.dung,.sn-st.ngung,.sn-st.khac{color:#666}
    .sn-p{flex-basis:100%;min-width:0;max-width:100%;color:var(--muted);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sn-b{padding:0 0 12px;display:flex;flex-direction:column;gap:8px;min-width:0}
    .sn-g{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;font-size:14px}.sn-l{display:flex;flex-direction:column;gap:3px;font-size:13px;color:var(--muted);min-width:0}.sn-l input,.sn-l textarea,.sn-g select{font-size:16px;padding:6px 8px;border:1px solid #d5dce6;border-radius:8px;color:inherit;max-width:100%;box-sizing:border-box}
    .sn-a{display:flex;flex-wrap:wrap;gap:6px;align-items:center}.sn-v{border:1px dashed #b9a6f0;border-radius:10px;padding:8px;background:#f7f4ff}.sn-vt{margin:4px 0;white-space:pre-wrap}
    .sn-ms{display:flex;flex-direction:column;gap:5px;max-height:50vh;overflow:auto}.sn-m{max-width:85%;padding:6px 10px;border-radius:12px;background:#f1f2f4;font-size:14px;align-self:flex-start;word-break:break-word}.sn-m.anh{align-self:flex-end;background:#d9ecff}.sn-m.bot{align-self:flex-end;background:#ece4ff}.sn-m.loi{align-self:flex-end;background:#ffe1e1}.sn-w{font-size:11px;color:var(--muted)}
    .sn-c{display:flex;gap:6px;align-items:flex-end}.sn-c textarea{flex:1;min-width:0;font-size:16px;border:1px solid #d5dce6;border-radius:18px;padding:8px 12px;resize:none}.sn-ib{cursor:pointer;font-size:22px;padding:4px}
    .sn-ai{display:inline-flex;align-items:center;gap:0;font-size:13px;margin-right:6px}.sn-ai b{font-weight:600;margin-right:6px;color:var(--muted)}.sn-ai button{all:unset;cursor:pointer;padding:5px 11px;border:1px solid #d5dce6;font-size:13px}.sn-ai button:first-of-type{border-radius:14px 0 0 14px}.sn-ai button:last-of-type{border-radius:0 14px 14px 0;border-left:0}.sn-ai button.on{background:#132a4f;color:#fff;border-color:#132a4f;cursor:default}
    .sn-chip{gap:5px}.sn-chip label{display:inline-flex!important;flex-direction:row!important;align-items:center;margin:0;padding:3px 10px;border:1px solid #d5dce6;border-radius:14px;font-size:13px;font-weight:400;cursor:pointer;color:inherit;width:auto}
    .sn-chip label input{position:absolute;opacity:0;width:0;height:0;margin:0}.sn-chip label:has(input:checked){background:#1f6feb;border-color:#1f6feb;color:#fff}.sn-sep{width:1px;height:18px;background:#d5dce6;margin:0 2px}
    .sn-sl{display:inline-flex;align-items:center;gap:4px;font-size:13px;color:var(--muted)}.sn-sl select{width:auto!important;font-size:14px!important;padding:2px 4px!important}
    .sn-d{border:1px solid var(--line);border-radius:10px;padding:6px 10px}.sn-d>summary{cursor:pointer;font-size:14px;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sn-d[open]>summary{margin-bottom:6px}.sn-d[open]{display:flex;flex-direction:column;gap:8px}</style>`;
    const ms = el.querySelector(".sn-ms"); if (ms) ms.scrollTop = ms.scrollHeight; };
  paint();
  // 31/12 19h03 anh: tin nhắn lên web chậm → mỗi 10 giây xem tin mới (chỉ đọc tin từ lần xem trước, nhẹ), có tin mới thì báo + cập nhật danh sách và khung chat đang mở.
  // Đang gõ trong ô nào thì chỉ cập nhật khung chat, không vẽ lại cả trang (khỏi mất chữ, mất con trỏ).
  if (el.__soTimer) clearInterval(el.__soTimer);
  let moc = new Date().toISOString();
  el.__soTimer = setInterval(async () => {
    if (!el.isConnected) { clearInterval(el.__soTimer); return; } if (document.hidden || el.closest("[hidden]")) return;
    const { data: N } = await sb.from("zalo_chat_log").select("conv,dir,body,at,ext").in("dir", ["in", "out"]).gt("at", moc).order("at").limit(200); if (!N?.length) return;
    moc = N[N.length - 1].at; let moi = [];
    for (const m of N) { let p = P.find(x => x.conv === m.conv);
      if (!p) { if (!/^(u-|fb:)/.test(m.conv)) continue; p = { conv: m.conv, name: m.conv.startsWith("fb:") ? "Messenger " + m.conv.slice(3, 12) : m.conv.slice(2).replace(/[-_]+/g, " "), fb: m.conv.startsWith("fb:"), hs: null, du: null, lead: null }; P.unshift(p); }
      if (m.dir === "in") { p.last_in = m.body; p.last_in_at = m.at; moi.push(p.name); } else p.last_out = { ...m, bot: /^bot:/.test(m.ext || "") };
      p.last_at = m.at; if (UI.msg[m.conv]) { const L = UI.msg[m.conv].filter(x => !/⏳ máy tính đang gửi/.test(x.body)); L.push({ who: m.dir === "in" ? "ho" : /^bot:/.test(m.ext || "") ? "bot" : "anh", body: m.body, at: m.at }); UI.msg[m.conv] = L; } }
    P.sort((a, b) => String(b.last_at || "").localeCompare(String(a.last_at || "")));
    moi = [...new Set(moi)]; if (moi.length) toast?.("💬 Tin mới: " + moi.slice(0, 3).join(", ") + (moi.length > 3 ? ` và ${moi.length - 3} người khác` : ""));
    const f = document.activeElement; if (f && el.contains(f) && /^(INPUT|TEXTAREA|SELECT)$/.test(f.tagName)) { const ms = el.querySelector(".sn-ms"); if (ms && UI.open) { ms.innerHTML = msHtml(UI.msg[UI.open]); ms.scrollTop = ms.scrollHeight; } return; }
    paint();
  }, 10000);
  const pOf = r => list()[+r];
  const F = conv => (UI.form[conv] = UI.form[conv] || {});
  const doc = p => ({ vai: fv(p, "vai"), gioi: fv(p, "gioi"), goi: fv(p, "goi"), xung: fv(p, "xung"), can: nx(fv(p, "can")).slice(0, 300), noi: String(fv(p, "noi")).trim().slice(0, 800),
    hua: nx(fv(p, "hua")).slice(0, 300), viec: nx(fv(p, "viec")).slice(0, 300), hen: fv(p, "hen") || "", giao: String(fv(p, "giao")).trim().slice(0, 800) });
  const luu = async (p, h) => {
    const { error } = await sb.from("assist_log").insert({ kind: "hoso", body: `Hồ sơ ${p.name}: ${h.vai.join("+") || "?"}${h.giao ? " · giao: " + h.giao.slice(0, 80) : ""}`, ref: { conv: p.conv, ...h }, done: true });
    if (error) return error.message;
    if (p.lead_id && (h.hen || h.viec)) await sb.from("leads").update({ ...(h.hen ? { due_at: new Date(h.hen + "T09:00:00+07:00").toISOString() } : {}), ...(h.viec ? { next_step: h.viec } : {}) }).eq("id", p.lead_id).then(() => {}, () => {});
    // xưng hô anh chốt → não dùng luôn (sổ "goi": "em" = anh xưng a gọi e; còn lại xưng em gọi anh/chị)
    // cặp chuẩn cũ: gọi anh/chị xưng em → "anh"/"chị"; gọi em xưng anh → "em". Cặp khác lưu nguyên "gọi/xưng" (con/anh, cháu/anh, chị/mình…)
    const g = h.goi === "em" && h.xung === "anh" ? "em" : ["anh", "chị"].includes(h.goi) && (h.xung || "em") === "em" ? h.goi : h.goi ? h.goi + "/" + (h.xung || "em") : "";
    if (g) await sb.from("zalo_chat_log").upsert({ conv: p.conv, dir: "note", ext: "goi", at: new Date().toISOString(), body: g + ' · {"A":{"anh":9},"H":{"anh":9},"anh":1}' }, { onConflict: "conv,ext" }).then(() => {}, () => {});
    p.hs = { conv: p.conv, ...h }; delete UI.form[p.conv]; return null; };
  const keep = e => { const t = e.target, r = t.closest?.(".sn-r"); if (!r) return; const i = r.querySelector("[data-so]")?.dataset.so, p = i != null ? pOf(i) : null; if (!p) return; const f = F(p.conv);
    if (t.dataset.sv) f.vai = [...r.querySelectorAll("[data-sv]")].filter(x => x.checked).map(x => x.dataset.sv);
    else if (t.hasAttribute("data-sgioi")) f.gioi = t.value; else if (t.hasAttribute("data-sgoi")) { f.goi = t.value; if (t.value) { f.xung = xungGoiY(t.value); const xs = r.querySelector("[data-sxung]"); if (xs) xs.value = f.xung; } } else if (t.hasAttribute("data-sxung")) f.xung = t.value;
    else if (t.dataset.sf2) f[t.dataset.sf2] = t.value; };
  el.oninput = e => { if (e.target.matches("[data-sq]")) { UI.q = e.target.value; UI.n = 60; const pos = e.target.selectionStart; paint(); const q = el.querySelector("[data-sq]"); q.focus(); q.setSelectionRange(pos, pos); return; }
    const d = e.target.dataset?.sdraft; if (d != null) { UI.draft[pOf(d).conv] = e.target.value; return; } keep(e); };
  el.onchange = async e => { keep(e); const si = e.target.dataset?.simg; if (si == null || !e.target.files?.[0]) return; const f = e.target.files[0], p = pOf(si);
    if (f.size > 8e6) return toast?.("Ảnh lớn quá (tối đa 8MB)"); toast?.("Đang tải ảnh lên…");
    const path = "chat/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ((f.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg");
    const { error } = await sb.storage.from("unit-photos").upload(path, f, { contentType: f.type || "image/jpeg", upsert: false }); if (error) return toast?.("Chưa tải ảnh lên được: " + error.message);
    UI.img[p.conv] = sb.storage.from("unit-photos").getPublicUrl(path).data.publicUrl; paint(); };
  if (!el.__snTg) { el.__snTg = 1; el.addEventListener("toggle", e => { const d = e.target; if (d?.dataset?.shs != null) (UI.hsOpen = UI.hsOpen || {})[d.dataset.shs] = d.open; }, true); }
  el.onclick = async e => {
    const sct = e.target.closest("[data-sct]")?.dataset.sct; if (sct) { const k = sct === "zalo" ? "TU_GUI_ZALO" : "TU_GUI_FB", mo = !CT[sct].mo;
      if (!confirm(mo ? `MỞ tự nhắn ${sct === "zalo" ? "Zalo" : "Messenger"}? AI chỉ trả lời tin MỚI tới từ giờ, của người anh đã duyệt.` : `TẮT tự nhắn ${sct === "zalo" ? "Zalo" : "Messenger"}?`)) return;
      const { error } = await setCongTac(k, mo, CT[sct]); if (error) return toast?.("Chưa lưu được: " + error.message);
      await sb.from("assist_log").insert({ kind: "nao", body: `[công tắc] Anh ${mo ? "MỞ" : "TẮT"} tự nhắn ${sct === "zalo" ? "Zalo" : "Messenger"}` }).then(() => {}, () => {});
      CT = await congTac(); paint(); toast?.((mo ? "Đã MỞ" : "Đã TẮT") + " tự nhắn, có hiệu lực trong 1 phút"); return; }
    if (e.target.closest("[data-smore]")) { UI.n += 60; paint(); return; }
    const sf = e.target.closest("[data-sf]")?.dataset.sf; if (sf) { UI.f = sf; UI.open = ""; UI.n = 60; paint();
      if (sf === "tap" && !UI.tap) { const { tapMau } = await import("./zalo-nhap.js?v=20270106m"); UI.tap = { L: await tapMau().catch(() => []) }; paint(); } return; }
    const tv = e.target.closest("[data-tapv]")?.dataset.tapv; if (tv != null) { await tapViet1(+tv); return; }
    const tn = e.target.closest("[data-tapn]"); if (tn) { tn.disabled = true; const todo = UI.tap.L.map((t, i) => t.ai == null && !t.wait ? i : -1).filter(i => i >= 0).slice(0, 5); for (const i of todo) await tapViet1(i); return; }
    const tk = e.target.closest("[data-tapk]"); if (tk) { const t = UI.tap.L[+tk.dataset.tapk], kq = tk.dataset.kq; let sua = "";
      if (kq === "lech") { sua = prompt("Anh sẽ nhắn thế nào? (gõ y như anh nhắn)\n\nHọ: " + t.ho + "\nAI viết: " + String(t.ai || "").slice(0, 200)) || ""; if (!sua.trim()) return; }
      const cut = x => String(x || "").replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***").replace(/\s+/g, " ").replace(/"/g, "'").slice(0, 300);
      await sb.from("assist_log").insert({ kind: "cham_ai", body: `AI tập: «${cut(t.ho).slice(0, 80)}» AI «${cut(t.ai).slice(0, 140)}» → ${kq === "giong" ? "giống anh" : "anh sửa «" + cut(sua) + "»"}`, ref: { tap: t.id, kq, ai: t.ai, sua, ho: t.ho }, done: true });
      if (sua) await sb.rpc("ai_mem_add", { p_body: `Anh sửa câu trợ lý: HỌ nhắn "${cut(t.ho)}" → ANH trả lời "${cut(sua)}" (AI từng viết "${cut(t.ai).slice(0, 160)}" là SAI). Gặp tình huống giống thì làm y như anh.`, p_kind: "mau", p_scope: "admin" }).then(() => {}, () => {});
      t.kq = kq; t.sua = sua; paint(); toast?.("Đã lưu chấm điểm"); return; }
    const so = e.target.closest("[data-so]")?.dataset.so; if (so != null) { const p = pOf(so); UI.open = UI.open === p.conv ? "" : p.conv; paint();
      if (UI.open && !UI.msg[p.conv]) { UI.msg[p.conv] = await chat(p.conv).catch(() => []); paint(); } return; }
    const sl = e.target.closest("[data-sluu]")?.dataset.sluu; if (sl != null) { const p = pOf(sl), err = await luu(p, doc(p)); if (err) return toast?.("Chưa lưu được: " + err); toast?.("Đã lưu hồ sơ " + p.name); paint(); return; }
    const sd = e.target.closest("[data-sduyet]"); if (sd) { const p = pOf(sd.dataset.sduyet), ok = sd.dataset.ok === "1", h = doc(p);
      if (ok && !h.vai.length) return toast?.("Anh chọn người này là Khách / Chủ / Sales trước rồi duyệt");
      if (ok && !h.goi) return toast?.("Anh chọn cách gọi người này (anh, chị, cô, chú…) trước rồi mới cho AI nhắn");
      if (ok) { const err = await luu(p, h); if (err) return toast?.("Chưa lưu được: " + err); }
      const { error } = await sb.from("assist_log").insert({ kind: "duyet", body: `${ok ? "✅ Anh duyệt" : "⏸ Anh tắt AI"}: ${p.name}`, ref: { conv: p.conv, ok }, done: true });
      if (error) return toast?.("Chưa lưu được: " + error.message);
      if (ok) await sb.from("zalo_chat").update({ escalate: false, why: null }).eq("conv", p.conv).like("why", "Người chưa duyệt%").then(() => {}, () => {});
      p.du = { ok, at: new Date().toISOString() }; toast?.(ok ? "Đã duyệt. AI nhắn người này khi công tắc " + (p.fb ? "Messenger" : "Zalo") + " MỞ" : "Đã tắt AI với người này"); paint(); return; }
    const sv = e.target.closest("[data-sviet]")?.dataset.sviet; if (sv != null) { const p = pOf(sv);
      if (UI.form[p.conv] && Object.keys(UI.form[p.conv]).length) return toast?.("Anh bấm 💾 Lưu hồ sơ trước để AI đọc đúng ghi chú mới");
      UI.viet[p.conv] = { wait: 1 }; paint();
      const { vietThu } = await import("./zalo-nhap.js?v=20270106m"); UI.viet[p.conv] = await vietThu(p.conv).catch(er => ({ err: er.message })); paint(); return; }
    const cd = e.target.closest("[data-scd]")?.dataset.scd; if (cd != null) { const p = pOf(cd); UI.cd[p.conv] = "Đang cô đọng…"; paint();
      try { const { coDong } = await import("./zalo-nhap.js?v=20270106m"); const r = await coDong(p.conv);
        if (r.err) UI.cd[p.conv] = "⚠ " + r.err; else { const f = F(p.conv); ["can", "noi", "hua", "viec", "hen"].forEach(k => { if (r[k]) f[k] = r[k]; }); UI.cd[p.conv] = (r.warn ? "⚠ " + r.warn + ". " : "") + "AI đã điền, anh xem lại rồi bấm 💾 Lưu hồ sơ"; } }
      catch (er) { UI.cd[p.conv] = "⚠ " + er.message; } paint(); return; }
    const sc = e.target.closest("[data-scham]"); if (sc) { const p = pOf(sc.dataset.scham), V = UI.viet[p.conv], kq = sc.dataset.kq; let sua = "";
      if (kq === "lech") { sua = prompt("Anh sẽ nhắn thế nào? (gõ y như anh nhắn)\n\nAI viết: " + String(V.text || "").slice(0, 200)) || ""; if (!sua.trim()) return; }
      const cut = x => String(x || "").replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***").replace(/\s+/g, " ").replace(/"/g, "'").slice(0, 300);
      await sb.from("assist_log").insert({ kind: "cham_ai", body: `${p.name}: AI «${cut(V.text).slice(0, 160)}» → ${kq === "giong" ? "giống anh" : "anh sửa «" + cut(sua) + "»"}`, ref: { conv: p.conv, kq, ai: V.text, sua, ho: V.ho }, done: true });
      if (sua) await sb.rpc("ai_mem_add", { p_body: `Anh sửa câu trợ lý: HỌ nhắn "${cut(V.ho)}" → ANH trả lời "${cut(sua)}" (AI từng viết "${cut(V.text).slice(0, 160)}" là SAI). Gặp tình huống giống thì làm y như anh.`, p_kind: "mau", p_scope: "admin" }).then(() => {}, () => {});
      V.kq = kq; paint(); toast?.("Đã lưu chấm điểm"); return; }
    const ix = e.target.closest("[data-simgx]")?.dataset.simgx; if (ix != null) { delete UI.img[pOf(ix).conv]; paint(); return; }
    const ss = e.target.closest("[data-ssend]")?.dataset.ssend; if (ss != null) { const p = pOf(ss), t = String(UI.draft[p.conv] || "").trim(), ph = UI.img[p.conv] || ""; if (!t && !ph) return toast?.("Anh gõ tin trước");
      e.target.disabled = true; const err = await guiTuWeb(p, t.slice(0, 3000), ph); e.target.disabled = false; if (err) return toast?.("Chưa gửi được: " + err);
      UI.draft[p.conv] = ""; delete UI.img[p.conv]; (UI.msg[p.conv] = UI.msg[p.conv] || []).push({ who: "anh", body: (t || "[ảnh]") + " (⏳ máy tính đang gửi)", at: new Date().toISOString() }); paint(); toast?.("Đã chuyển máy tính gửi cho " + p.name); return; }
  };
}
