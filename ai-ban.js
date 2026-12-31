// 27/12 23h anh duyệt: "🤖 Bộ não AI" trong Cài đặt › Dạy trợ lý (chỉ Admin).
// Chọn bản (Gemini miễn phí / Claude: Haiku tin thường + Sonnet câu ra tiền, Gemini dự phòng), xem mỗi ngày xài bao nhiêu, ước còn bao nhiêu.
// Cài đặt lưu thành dòng ai_memory TẮT (không vào lời nhắc trợ lý): "AI_BAN: claude|gemini", "AI_NAP: <đô> | <ngày nạp>".
// Khoá Claude anh tự dán vào Supabase › Edge Functions › Secrets (ANTHROPIC_API_KEY), không qua web, không vào mã nguồn.
import { sb } from "./supa.js?v=20270105f";
// 31/12: Supabase trả TỐI ĐA 1.000 dòng mỗi lần dù limit lớn hơn → đọc theo trang (trả { data, error } như truy vấn thường)
async function allRows(mk, max = 10000) { const out = []; for (let i = 0; i < max; i += 1000) { const { data, error } = await mk().range(i, Math.min(i + 999, max - 1)); if (error) return out.length ? { data: out } : { data: null, error }; out.push(...(data || [])); if ((data || []).length < 1000) break; } return { data: out }; }

const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const vnDay = (t = Date.now()) => new Date(t + 7 * 3600e3).toISOString().slice(0, 10);
const TEN = m => /sonnet/i.test(m) ? "Sonnet" : /haiku/i.test(m) ? "Haiku" : /opus/i.test(m) ? "Opus" : m || "?";

async function rowOf(pre) {
  const { data } = await sb.from("ai_memory").select("id,body").like("body", pre + "%").order("id", { ascending: false }).limit(1);
  return data?.[0] || null;
}
async function setRow(pre, val) {
  const r = await rowOf(pre), body = `${pre} ${val}`;
  if (r) return sb.from("ai_memory").update({ body, active: false }).eq("id", r.id);
  return sb.from("ai_memory").insert({ kind: "du_an", scope: "admin", body, active: false });
}

export async function loadAiBan(box) {
  if (!box) return;
  const [ban, nap] = await Promise.all([rowOf("AI_BAN:"), rowOf("AI_NAP:")]);
  const isC = /claude/i.test(ban?.body || "");
  const [, napUsd = "", napDay = ""] = String(nap?.body || "").match(/AI_NAP:\s*([\d.,]+)\s*\|\s*(\d{4}-\d{2}-\d{2})/) || [];
  const since = napDay ? new Date(napDay + "T00:00:00+07:00").toISOString() : new Date(Date.now() - 30 * 864e5).toISOString();
  const { data: L } = await allRows(() => sb.from("assist_log").select("at,ref").eq("kind", "ai_dung").gte("at", since).order("at", { ascending: false }), 5000);
  const rows = L || [], today = vnDay();   // lượt thử cũng tốn tiền thật → tính luôn
  const sum = f => rows.filter(f).reduce((a, x) => a + (+x.ref?.usd || 0), 0);
  const per = {}; rows.filter(x => vnDay(new Date(x.at).getTime()) === today).forEach(x => { const k = TEN(x.ref?.m); per[k] = per[k] || { n: 0, usd: 0, err: 0 }; per[k].n++; per[k].usd += +x.ref?.usd || 0; if (x.ref?.err) per[k].err++; });
  const tong = sum(() => true), that = rows.filter(x => !x.ref?.thu);   // ước số ngày chỉ theo lượt chạy thật (lượt thử không phản ánh 1 ngày thường)
  const days = new Set(that.map(x => vnDay(new Date(x.at).getTime()))).size, tb = days ? that.reduce((a, x) => a + (+x.ref?.usd || 0), 0) / days : 0;
  const con = napUsd ? +String(napUsd).replace(",", ".") - tong : null;
  const errs = rows.filter(x => x.ref?.err).slice(0, 3);
  const het = errs.some(x => /credit balance|billing|402/i.test(x.ref.err));
  box.innerHTML = `<div class="panel" style="padding:10px;margin:0 0 12px;display:grid;gap:8px">
    <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap"><b>🤖 Bộ não AI</b>
      <span class="muted" style="font-size:13px">Đang chạy: <b>${isC ? "Claude (Haiku tin thường, Sonnet câu ra tiền), Gemini dự phòng" : "Gemini miễn phí"}</b></span>
      <button class="btn sm${isC ? " ghost" : ""}" type="button" data-aiban="${isC ? "gemini" : "claude"}" style="margin-left:auto">${isC ? "Về Gemini" : "Bật Claude"}</button>
      <button class="btn sm ghost" type="button" data-aithu>Thử Claude (không gửi)</button></div>
    ${het ? `<div style="color:#f08a6b">Claude báo hết tiền: web đang tự dùng Gemini. Nạp thêm rồi bấm Bật Claude lại.</div>` : ""}
    <div style="font-size:13px">Hôm nay: ${Object.keys(per).length ? Object.entries(per).map(([k, v]) => `${k} ${v.n} lượt · ${v.usd.toFixed(3)} đô${v.err ? ` · ${v.err} lỗi (đã về Gemini)` : ""}`).join(" — ") : "chưa dùng Claude"}</div>
    <div style="font-size:13px">${napUsd ? `Đã nạp ${esc(napUsd)} đô ngày ${esc(napDay)} · đã xài ${tong.toFixed(2)} đô · <b style="color:${con < +napUsd * 0.2 ? "#f08a6b" : "inherit"}">ước còn ${con.toFixed(2)} đô</b> ${tb > 0 && days >= 2 ? `(~${Math.max(0, Math.floor(con / tb))} ngày nếu xài như trung bình)` : "(chạy thật đủ 2 ngày mới ước được số ngày)"}` : `30 ngày qua xài ${tong.toFixed(2)} đô. Nạp tiền xong ghi số vào đây để web ước còn bao nhiêu.`}</div>
    <form data-ainap style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;font-size:13px"><span>Đã nạp</span><input name="usd" inputmode="decimal" placeholder="10" value="${esc(napUsd)}" style="width:70px"><span>đô, ngày</span><input name="day" type="date" value="${esc(napDay || today)}"><button class="btn sm ghost">Lưu</button></form>
    ${errs.length ? `<div class="muted" style="font-size:12px">Lỗi gần nhất: ${errs.map(x => esc(String(x.ref.err).slice(0, 90))).join(" · ")}</div>` : ""}
    <div data-aiout class="muted" style="font-size:12.5px"></div></div>`;
  box.querySelector("[data-aiban]").onclick = async e => {
    const v = e.target.dataset.aiban;
    if (v === "claude" && !confirm("Bật Claude cho tin gửi khách và chủ? Hết tiền hoặc lỗi thì web tự về Gemini.")) return;
    const { error } = await setRow("AI_BAN:", v); if (error) return alert("Chưa lưu được: " + error.message); loadAiBan(box); };
  box.querySelector("[data-ainap]").onsubmit = async e => { e.preventDefault(); const f = e.target, usd = String(f.usd.value).replace(",", ".").trim();
    if (!(+usd > 0)) return alert("Ghi số đô đã nạp, vd 10");
    const { error } = await setRow("AI_NAP:", `${+usd} | ${f.day.value || today}`); if (error) return alert("Chưa lưu được: " + error.message); loadAiBan(box); };
  box.querySelector("[data-aithu]").onclick = () => thuClaude(box.querySelector("[data-aiout]"));
}

// Thử không gửi: 3 hội thoại giả qua đúng đường trực tin (thu_claude bắt buộc dùng Claude, không ghi vào tiền thật, không gửi ai).
const THU = [
  ["tin thường", [{ dir: "in", text: "Chào em, chị đang tìm thuê căn 2pn tầm 7tr ở Grand Park" }], "nhu cầu thuê 2PN 7tr"],
  ["xin xem nhà", [{ dir: "out", text: "S2.05.1203 | 7,5 triệu | HĐMB, 2PN full nội thất" }, { dir: "in", text: "Căn này ok, mai 10h chị qua xem được không em" }], "khách thuê 2PN"],
  ["trả giá", [{ dir: "out", text: "S2.05.1203 | 7,5 triệu | HĐMB" }, { dir: "in", text: "7tr được không em, được thì chị lấy" }], "khách thuê 2PN"]];
const U = [{ id: "t1", ma: "S2.05.1203", loai_gd: "Cho thuê", loai: "2PN", dt: "59m2", gia: "7.5 triệu", noi_that: "Full", phap_ly: "HĐMB" }];
async function thuClaude(out) {
  out.textContent = "Đang thử 3 câu…";
  const res = [];
  for (const [ten, msgs, known] of THU) {
    const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "reply", name: "Thử", msgs, known, units: U, goi: "chị", goi_so: 1, thu_claude: true } });
    res.push(`<div><b>${esc(ten)}</b> · ${esc(data?.model || "?")}${/claude/i.test(data?.model || "") ? "" : " ⚠ chưa chạy Claude (chưa có khoá hoặc chưa cập nhật máy chủ)"}: ${esc(error ? error.message : (data?.viec || "") + " · " + (data?.reply || "(không nhắn)"))}</div>`);
    out.innerHTML = res.join("");
  }
}
