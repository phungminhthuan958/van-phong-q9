// 31/12 anh chốt bản mới, bước 1 "Sổ người" (Admin): mọi chủ, khách, sales trên Zalo/Messenger ở 1 chỗ.
// - Công tắc tự nhắn: chung Zalo, chung Messenger (ai_memory "TU_GUI_ZALO|FB: mo|tat <giờ>"), mặc định TẮT, chỉ anh bấm.
// - Từng người: anh xem, nhắn trước, xác nhận vai (1 người có thể 2 vai), nam/nữ, xưng hô → DUYỆT (= bật AI cho người đó, dùng luôn về sau).
// - Ghi chú giao việc từng người: não đọc trước khi viết, ưu tiên hơn luật chung (trừ giá, cọc, giảm phí).
// - AI viết thử KHÔNG gửi, anh bấm "Giống anh" / "Không giống" + sửa câu → lưu mẫu cho não học.
// Lưu: assist_log kind "hoso" (ref {conv,vai,gioi,goi,xung,can,noi,hua,giao}), kind "duyet" (ref {conv, ok}), kind "cham_ai".
import { sb } from "./supa.js?v=20270104b";
import { ICO_ZALO, ICO_FB } from "./he-thong.js?v=20270104b";

async function allRows(mk, max = 10000) { const out = []; for (let i = 0; i < max; i += 1000) { const { data, error } = await mk().range(i, Math.min(i + 999, max - 1)); if (error) return out.length ? { data: out } : { data: null, error }; out.push(...(data || [])); if ((data || []).length < 1000) break; } return { data: out }; }
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const nx = s => String(s || "").replace(/\s+/g, " ").trim();
const hhmm = t => { if (!t) return ""; const v = new Date(+new Date(t) + 7 * 3600e3), now = new Date(Date.now() + 7 * 3600e3), hm = v.toISOString().slice(11, 16);
  return v.toISOString().slice(0, 10) === now.toISOString().slice(0, 10) ? hm : v.toISOString().slice(8, 10) + "/" + v.toISOString().slice(5, 7) + " " + hm; };
const ngay = t => t ? new Date(+new Date(t) + 7 * 3600e3).toISOString().slice(8, 10) + "/" + new Date(+new Date(t) + 7 * 3600e3).toISOString().slice(5, 7) : "";
const vnDay = (d = new Date()) => new Date(+d + 7 * 3600e3).toISOString().slice(0, 10);
const VAI = [["khach", "Khách"], ["chu", "Chủ"], ["sales", "Sales"]];
const UI = { q: "", f: "cho", open: "", msg: {}, viet: {}, draft: {} };

async function congTac() {
  const { data } = await sb.from("ai_memory").select("id,body").like("body", "TU_GUI_%").order("id", { ascending: false }).limit(10);
  const g = k => { const r = (data || []).find(x => String(x.body).startsWith(k + ":")); const m = String(r?.body || "").match(/:\s*(mo|tat)\s*(\S*)/); return { id: r?.id, mo: m?.[1] === "mo", at: m?.[2] || "" }; };
  return { zalo: g("TU_GUI_ZALO"), fb: g("TU_GUI_FB") };
}
async function setCongTac(k, mo, cur) {
  const body = `${k}: ${mo ? "mo " + new Date().toISOString() : "tat " + new Date().toISOString()}`;
  if (cur?.id) return sb.from("ai_memory").update({ body, active: false }).eq("id", cur.id);
  return sb.from("ai_memory").insert({ kind: "du_an", scope: "admin", body, active: false });
}

async function load() {
  const [{ data: Z }, { data: H }, { data: D }] = await Promise.all([
    allRows(() => sb.from("zalo_chat").select("conv,name,who,need,last_in,last_in_at,last_reply_at,escalate,why,lead_id,updated_at").order("updated_at", { ascending: false }), 3000),
    allRows(() => sb.from("assist_log").select("ref,at").eq("kind", "hoso").order("id"), 20000),
    allRows(() => sb.from("assist_log").select("ref,at").eq("kind", "duyet").order("id"), 20000)]);
  const HS = new Map(), DU = new Map();
  (H || []).forEach(r => r.ref?.conv && HS.set(r.ref.conv, r.ref));
  (D || []).forEach(r => r.ref?.conv && DU.set(r.ref.conv, { ok: !!r.ref.ok, at: r.at }));
  const P = (Z || []).filter(z => /^(u-|fb:)/.test(z.conv || ""));
  const ids = [...new Set(P.map(z => z.lead_id).filter(Boolean))];
  const LD = new Map();
  for (let i = 0; i < ids.length; i += 150) { const { data } = await sb.from("leads").select("id,status,next_step,due_at").in("id", ids.slice(i, i + 150)); (data || []).forEach(l => LD.set(l.id, l)); }
  return P.map(z => ({ ...z, fb: z.conv.startsWith("fb:"), hs: HS.get(z.conv) || null, du: DU.get(z.conv) || null, lead: LD.get(z.lead_id) || null }));
}

const trangThai = p => {
  if (!p.du?.ok) return ["moi", "⚪ Chưa duyệt"];
  if (p.lead?.status === "khong_nhu_cau") return ["ngung", "⏹ Ngưng chăm (hết nhu cầu)"];
  if (p.escalate && /^Người chưa duyệt|anh/i.test(p.why || "")) return ["dung", "⏸ Đang để anh: " + nx(p.why).slice(0, 60)];
  return ["ai", "🟢 AI tự nhắn"];
};

async function chat(conv) {
  const { data } = await sb.from("zalo_chat_log").select("id,dir,body,at,ext").eq("conv", conv).in("dir", ["in", "out", "fail"]).order("at", { ascending: false }).limit(40);
  return (data || []).reverse().map(m => ({ who: m.dir === "in" ? "ho" : m.dir === "fail" ? "loi" : /^bot:/.test(m.ext || "") ? "bot" : "anh", body: m.body, at: m.at }));
}
async function guiTuWeb(p, text) {
  const ref = { conv: p.conv, tu_anh: true, draft: { send: text, items: [] }, ...(p.fb ? { fb: true } : {}) };
  let d = new Date();
  for (let k = 0; k < 6; k++) { const { error } = await sb.from("zalo_out").insert({ day: vnDay(d), kind: "duyet", phone: p.fb ? p.conv : "anh:" + Date.now(), name: p.name, body: text, status: "queued", ref });
    if (!error) return null; if (!/duplicate|unique/i.test(error.message)) return error.message; d = new Date(+d + 864e5); }
  return "trùng tin chờ gửi, đợi tin trước đi xong";
}

function form(p, i) {
  const h = p.hs || {}, vai = h.vai || (p.who && ["khach", "chu", "sales"].includes(p.who) ? [p.who] : []);
  const M = UI.msg[p.conv], V = UI.viet[p.conv];
  return `<div class="sn-b">
    <div class="sn-g"><b>Là ai</b> ${VAI.map(([k, l]) => `<label><input type="checkbox" data-sv="${k}" ${vai.includes(k) ? "checked" : ""}> ${l}</label>`).join("")}
      <span style="margin-left:10px"><b>Giới</b> ${[["nam", "Nam"], ["nu", "Nữ"]].map(([k, l]) => `<label><input type="radio" name="sg${i}" value="${k}" data-sgioi ${h.gioi === k ? "checked" : ""}> ${l}</label>`).join("")}</span></div>
    <div class="sn-g"><b>Gọi họ</b> <select data-sgoi>${["", "anh", "chị", "em", "cô", "chú", "bạn"].map(x => `<option ${h.goi === x ? "selected" : ""} value="${x}">${x || "chưa rõ"}</option>`).join("")}</select>
      <b>Mình xưng</b> <select data-sxung>${["em", "anh", "mình"].map(x => `<option ${(h.xung || "em") === x ? "selected" : ""}>${x}</option>`).join("")}</select></div>
    <label class="sn-l">Cần gì<input data-scan value="${esc(h.can || p.need || "")}" placeholder="vd thuê 2PN ~8tr, S1–S3, có nội thất"></label>
    <label class="sn-l">Đã nói gì (cô đọng)<textarea rows="2" data-snoi placeholder="vd đã gửi 3 căn S2, chê xa thang">${esc(h.noi || "")}</textarea></label>
    <label class="sn-l">Mình đã hứa gì<input data-shua value="${esc(h.hua || "")}" placeholder="vd thứ 7 gửi thêm căn tầng cao"></label>
    <label class="sn-l">✍️ Anh giao việc cho AI với người này<textarea rows="2" data-sgiao placeholder="vd chỉ gửi căn dưới 8tr, đừng hỏi lại nhu cầu, mỗi tuần hỏi thăm 1 lần">${esc(h.giao || "")}</textarea></label>
    <div class="sn-a"><button class="btn sm" type="button" data-sluu="${i}">💾 Lưu hồ sơ</button>
      ${p.du?.ok ? `<button class="btn sm ghost" type="button" data-sduyet="${i}" data-ok="0">⏸ Tắt AI người này</button>` : `<button class="btn sm primary" type="button" data-sduyet="${i}" data-ok="1">✅ Duyệt: cho AI tự nhắn</button>`}
      <button class="btn sm ghost" type="button" data-sviet="${i}">🤖 AI viết thử (không gửi)</button></div>
    ${V ? `<div class="sn-v">${V.wait ? "Đang viết…" : V.err ? "⚠ " + esc(V.err) : `<div class="muted">Họ: ${esc(nx(V.ho).slice(0, 160))}</div><div class="sn-vt">${esc(V.text || "(AI im, không trả lời" + (V.viec === "de_anh" ? ": để anh" : "") + ")")}</div>
      ${V.kq ? `<div class="muted">✓ Đã chấm: ${V.kq === "giong" ? "giống anh" : "không giống"}</div>` : `<div class="sn-a"><button class="btn sm" type="button" data-scham="${i}" data-kq="giong">👍 Giống anh</button><button class="btn sm ghost" type="button" data-scham="${i}" data-kq="lech">👎 Không giống, sửa câu</button></div>`}`}</div>` : ""}
    <div class="sn-ms">${M ? M.length ? M.map(m => `<div class="sn-m ${m.who}"><div class="sn-w">${{ ho: "Họ", anh: "Anh", bot: "🤖 AI", loi: "⚠ Lỗi" }[m.who]} · ${hhmm(m.at)}</div>${esc(m.body).replace(/\n/g, "<br>")}</div>`).join("") : '<div class="muted">Chưa có tin</div>' : '<div class="muted">Đang tải tin…</div>'}</div>
    <div class="sn-c"><textarea rows="1" data-sdraft="${i}" placeholder="Anh nhắn ${esc(p.name || "")}…">${esc(UI.draft[p.conv] || "")}</textarea><button class="btn sm primary" type="button" data-ssend="${i}">Gửi</button></div>
  </div>`;
}

export async function loadSoNguoi(el, { toast } = {}) {
  if (!el) return;
  el.innerHTML = '<div class="muted">Đang tải sổ người…</div>';
  let P = [], CT = null;
  try { [P, CT] = await Promise.all([load(), congTac()]); } catch (e) { el.innerHTML = `<div class="muted">Chưa tải được: ${esc(e.message)}</div>`; return; }
  const list = () => { const q = UI.q.toLowerCase();
    return P.filter(p => (!q || String(p.name || "").toLowerCase().includes(q) || String(p.hs?.can || p.need || "").toLowerCase().includes(q)) &&
      (UI.f === "tat" || (UI.f === "cho" ? !p.du?.ok && p.last_in_at && Date.now() - new Date(p.last_in_at) < 30 * 864e5 : UI.f === "ai" ? trangThai(p)[0] === "ai" : UI.f === "dung" ? ["dung", "ngung"].includes(trangThai(p)[0]) : true))).slice(0, 80); };
  const paint = () => { const L = list(), nCho = P.filter(p => !p.du?.ok && p.last_in_at && Date.now() - new Date(p.last_in_at) < 30 * 864e5).length, nAi = P.filter(p => trangThai(p)[0] === "ai").length;
    el.innerHTML = `<h4>👥 Sổ người <span class="muted" style="font-weight:500">— chủ, khách, sales trên Zalo + Messenger. Anh xem, nhắn, xác nhận rồi duyệt; duyệt rồi AI mới tự nhắn người đó</span></h4>
    <div class="sn-sw">${[["zalo", ICO_ZALO + " Tự nhắn Zalo"], ["fb", ICO_FB + " Tự nhắn Messenger"]].map(([k, l]) => `<button type="button" class="sn-t ${CT[k].mo ? "on" : ""}" data-sct="${k}">${l}: <b>${CT[k].mo ? "MỞ" : "TẮT"}</b>${CT[k].mo && CT[k].at ? ` <span class="muted">từ ${hhmm(CT[k].at)}</span>` : ""}</button>`).join("")}
      <div class="muted" style="flex-basis:100%;font-size:12px">Mở thì AI chỉ trả lời tin tới SAU lúc mở, của người đã duyệt; tin cũ vẫn để anh. Người lạ trên Messenger AI không tự mở lời. Anh tự nhắn vào cuộc nào thì AI tạm dừng cuộc đó tới khi anh duyệt lại.</div></div>
    <div class="sn-f"><input type="search" placeholder="Tìm tên / nhu cầu…" value="${esc(UI.q)}" data-sq>
      ${[["cho", `Chờ anh duyệt (${nCho})`], ["ai", `AI đang chăm (${nAi})`], ["dung", "Đang dừng / ngưng"], ["tat", "Tất cả"]].map(([k, l]) => `<button type="button" class="btn sm${UI.f === k ? " primary" : " ghost"}" data-sf="${k}">${l}</button>`).join("")}</div>
    ${L.length ? L.map((p, i) => { const [k, t] = trangThai(p), vai = (p.hs?.vai || (p.who ? [p.who] : [])).map(v => ({ khach: "Khách", chu: "Chủ", sales: "Sales" }[v] || v)).join(" + ");
      return `<div class="sn-r${UI.open === p.conv ? " open" : ""}"><button class="sn-h" type="button" data-so="${i}"><span class="sn-n">${p.fb ? ICO_FB : ICO_ZALO} ${esc(p.name || p.conv)}</span>${vai ? `<span class="sn-tag">${esc(vai)}</span>` : ""}<span class="sn-st ${k}">${esc(t)}</span>
        <span class="sn-p">${p.last_in ? "Tin cuối của họ " + hhmm(p.last_in_at) + ": " + esc(nx(p.last_in).slice(0, 80)) : ""}${p.last_reply_at ? ` · AI nhắn ${hhmm(p.last_reply_at)}` : ""}${p.lead?.due_at ? ` · chăm tiếp ${ngay(p.lead.due_at)}` : ""}${p.hs?.giao ? " · ✍️ có giao việc" : ""}</span></button>
        ${UI.open === p.conv ? form(p, i) : ""}</div>`; }).join("") : '<div class="muted">Không có ai trong mục này</div>'}
    <style>.sn-sw{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 10px}.sn-t{all:unset;cursor:pointer;padding:8px 12px;border-radius:10px;border:1px solid #d5dce6;display:inline-flex;gap:6px;align-items:center}.sn-t.on{background:#dff3e4;border-color:#7cc58f}
    .sn-f{display:flex;flex-wrap:wrap;gap:6px;margin-bottom:6px}.sn-f input{flex:1 1 180px;min-width:0;font-size:16px;padding:6px 10px;border:1px solid #d5dce6;border-radius:10px}
    .sn-r{border-top:1px solid var(--line)}.sn-h{all:unset;box-sizing:border-box;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;width:100%;padding:10px 2px;cursor:pointer}.sn-n{font-weight:600;display:inline-flex;gap:6px;align-items:center}
    .sn-tag{font-size:11px;padding:2px 6px;border-radius:9px;background:#eef}.sn-st{font-size:12px;margin-left:auto}.sn-st.ai{color:#1a7f37}.sn-st.moi{color:#9a6700}.sn-st.dung,.sn-st.ngung{color:#666}
    .sn-p{flex-basis:100%;color:var(--muted);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.sn-b{padding:0 0 12px;display:flex;flex-direction:column;gap:8px}
    .sn-g{display:flex;flex-wrap:wrap;gap:6px 10px;align-items:center;font-size:14px}.sn-l{display:flex;flex-direction:column;gap:3px;font-size:13px;color:var(--muted)}.sn-l input,.sn-l textarea,.sn-g select{font-size:16px;padding:6px 8px;border:1px solid #d5dce6;border-radius:8px;color:inherit}
    .sn-a{display:flex;flex-wrap:wrap;gap:6px}.sn-v{border:1px dashed #b9a6f0;border-radius:10px;padding:8px;background:#f7f4ff}.sn-vt{margin:4px 0;white-space:pre-wrap}
    .sn-ms{display:flex;flex-direction:column;gap:5px;max-height:50vh;overflow:auto}.sn-m{max-width:85%;padding:6px 10px;border-radius:12px;background:#f1f2f4;font-size:14px;align-self:flex-start;word-break:break-word}.sn-m.anh{align-self:flex-end;background:#d9ecff}.sn-m.bot{align-self:flex-end;background:#ece4ff}.sn-m.loi{align-self:flex-end;background:#ffe1e1}.sn-w{font-size:11px;color:var(--muted)}
    .sn-c{display:flex;gap:6px;align-items:flex-end}.sn-c textarea{flex:1;min-width:0;font-size:16px;border:1px solid #d5dce6;border-radius:18px;padding:8px 12px;resize:none}</style>`;
    const ms = el.querySelector(".sn-ms"); if (ms) ms.scrollTop = ms.scrollHeight; };
  paint();
  const cur = () => list();
  const doc = (r) => { const b = r.closest(".sn-r"); return {
    vai: [...b.querySelectorAll("[data-sv]")].filter(x => x.checked).map(x => x.dataset.sv), gioi: b.querySelector("[data-sgioi]:checked")?.value || "",
    goi: b.querySelector("[data-sgoi]")?.value || "", xung: b.querySelector("[data-sxung]")?.value || "em", can: nx(b.querySelector("[data-scan]")?.value).slice(0, 300),
    noi: String(b.querySelector("[data-snoi]")?.value || "").trim().slice(0, 800), hua: nx(b.querySelector("[data-shua]")?.value).slice(0, 300), giao: String(b.querySelector("[data-sgiao]")?.value || "").trim().slice(0, 800) }; };
  const luu = async (p, h) => {
    const { error } = await sb.from("assist_log").insert({ kind: "hoso", body: `Hồ sơ ${p.name || p.conv}: ${h.vai.join("+") || "?"}${h.giao ? " · giao: " + h.giao.slice(0, 80) : ""}`, ref: { conv: p.conv, ...h }, done: true });
    if (error) return error.message;
    if (h.vai.length) await sb.from("zalo_chat").update({ who: h.vai[0] }).eq("conv", p.conv).then(() => {}, () => {});
    // xưng hô anh chốt → não dùng luôn (sổ "goi": "em" = anh xưng a gọi e; còn lại xưng em gọi anh/chị…)
    const g = h.xung === "anh" ? "em" : ["anh", "chị", "em"].includes(h.goi) ? h.goi : "";
    if (g) await sb.from("zalo_chat_log").upsert({ conv: p.conv, dir: "note", ext: "goi", at: new Date().toISOString(), body: g + ' · {"A":{"anh":9},"H":{"anh":9},"anh":1}' }, { onConflict: "conv,ext" }).then(() => {}, () => {});
    p.hs = { conv: p.conv, ...h }; return null; };
  el.oninput = e => { if (e.target.matches("[data-sq]")) { UI.q = e.target.value; const pos = e.target.selectionStart; paint(); const q = el.querySelector("[data-sq]"); q.focus(); q.setSelectionRange(pos, pos); }
    const d = e.target.dataset?.sdraft; if (d != null) UI.draft[cur()[+d].conv] = e.target.value; };
  el.onclick = async e => {
    const sct = e.target.closest("[data-sct]")?.dataset.sct; if (sct) { const k = sct === "zalo" ? "TU_GUI_ZALO" : "TU_GUI_FB", mo = !CT[sct].mo;
      if (!confirm(mo ? `MỞ tự nhắn ${sct === "zalo" ? "Zalo" : "Messenger"}? AI chỉ trả lời tin MỚI tới từ giờ, của người anh đã duyệt.` : `TẮT tự nhắn ${sct === "zalo" ? "Zalo" : "Messenger"}?`)) return;
      const { error } = await setCongTac(k, mo, CT[sct]); if (error) return toast?.("Chưa lưu được: " + error.message);
      await sb.from("assist_log").insert({ kind: "nao", body: `[công tắc] Anh ${mo ? "MỞ" : "TẮT"} tự nhắn ${sct === "zalo" ? "Zalo" : "Messenger"}` }).then(() => {}, () => {});
      CT = await congTac(); paint(); toast?.((mo ? "Đã MỞ" : "Đã TẮT") + " tự nhắn, có hiệu lực trong 1 phút"); return; }
    const sf = e.target.closest("[data-sf]")?.dataset.sf; if (sf) { UI.f = sf; UI.open = ""; paint(); return; }
    const so = e.target.closest("[data-so]")?.dataset.so; if (so != null) { const p = cur()[+so]; UI.open = UI.open === p.conv ? "" : p.conv; paint();
      if (UI.open && !UI.msg[p.conv]) { UI.msg[p.conv] = await chat(p.conv).catch(() => []); paint(); } return; }
    const sl = e.target.closest("[data-sluu]")?.dataset.sluu; if (sl != null) { const p = cur()[+sl], err = await luu(p, doc(e.target)); if (err) return toast?.("Chưa lưu được: " + err); toast?.("Đã lưu hồ sơ " + (p.name || "")); paint(); return; }
    const sd = e.target.closest("[data-sduyet]"); if (sd) { const p = cur()[+sd.dataset.sduyet], ok = sd.dataset.ok === "1", h = doc(sd);
      if (ok && !h.vai.length) return toast?.("Anh chọn người này là Khách / Chủ / Sales trước rồi duyệt");
      if (ok) { const err = await luu(p, h); if (err) return toast?.("Chưa lưu được: " + err); }
      const { error } = await sb.from("assist_log").insert({ kind: "duyet", body: `${ok ? "✅ Anh duyệt" : "⏸ Anh tắt AI"}: ${p.name || p.conv}`, ref: { conv: p.conv, ok }, done: true });
      if (error) return toast?.("Chưa lưu được: " + error.message);
      if (ok) await sb.from("zalo_chat").update({ escalate: false, why: null }).eq("conv", p.conv).like("why", "Người chưa duyệt%").then(() => {}, () => {});
      p.du = { ok, at: new Date().toISOString() }; toast?.(ok ? "Đã duyệt. AI nhắn người này khi công tắc " + (p.fb ? "Messenger" : "Zalo") + " MỞ" : "Đã tắt AI với người này"); paint(); return; }
    const sv = e.target.closest("[data-sviet]")?.dataset.sviet; if (sv != null) { const p = cur()[+sv]; UI.viet[p.conv] = { wait: 1 }; paint();
      const { vietThu } = await import("./zalo-nhap.js?v=20270104b"); UI.viet[p.conv] = await vietThu(p.conv).catch(er => ({ err: er.message })); paint(); return; }
    const sc = e.target.closest("[data-scham]"); if (sc) { const p = cur()[+sc.dataset.scham], V = UI.viet[p.conv], kq = sc.dataset.kq; let sua = "";
      if (kq === "lech") { sua = prompt("Anh sẽ nhắn thế nào? (gõ y như anh nhắn)\n\nAI viết: " + String(V.text || "").slice(0, 200)) || ""; if (!sua.trim()) return; }
      const cut = x => String(x || "").replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***").replace(/\s+/g, " ").replace(/"/g, "'").slice(0, 300);
      await sb.from("assist_log").insert({ kind: "cham_ai", body: `${p.name || p.conv}: AI «${cut(V.text).slice(0, 160)}» → ${kq === "giong" ? "giống anh" : "anh sửa «" + cut(sua) + "»"}`, ref: { conv: p.conv, kq, ai: V.text, sua, ho: V.ho }, done: true });
      if (sua) await sb.rpc("ai_mem_add", { p_body: `Anh sửa câu AI: HỌ nhắn "${cut(V.ho)}" → ANH trả lời "${cut(sua)}" (AI từng viết "${cut(V.text).slice(0, 160)}" là SAI). Gặp tình huống giống thì làm y như anh.`, p_kind: "mau", p_scope: "admin" }).then(() => {}, () => {});
      V.kq = kq; paint(); toast?.("Đã lưu chấm điểm"); return; }
    const ss = e.target.closest("[data-ssend]")?.dataset.ssend; if (ss != null) { const p = cur()[+ss], t = String(UI.draft[p.conv] || "").trim(); if (!t) return toast?.("Anh gõ tin trước");
      e.target.disabled = true; const err = await guiTuWeb(p, t.slice(0, 3000)); e.target.disabled = false; if (err) return toast?.("Chưa gửi được: " + err);
      UI.draft[p.conv] = ""; (UI.msg[p.conv] = UI.msg[p.conv] || []).push({ who: "anh", body: t + " (⏳ máy tính đang gửi)", at: new Date().toISOString() }); paint(); toast?.("Đã chuyển máy tính gửi cho " + (p.name || "")); return; }
  };
}
