// "Trợ lý của anh" (24/12/2026 23h, anh chọn trên thẻ quyết định):
// bám sát lịch Zalo – FB và sổ Khách & chủ nhà, tự xử lý như anh, chỉ để lại cho anh việc giá / cọc / hẹn xem / lỗi không tự sửa được.
// Chạy trong tab app.html của Admin, 10 phút/lần (7h30–22h30), khoá job "assist.anh" để nhiều tab không chạy trùng.
import { sb } from "./supa.js?v=20261224zs";
import { esc, needFits, suggestUnits } from "./data.js?v=20261224zs";

const OWNER = "tab-" + Math.random().toString(36).slice(2, 8);
const VN = d => new Date(d).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" });
const vnDay = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
const dayStart = () => new Date(vnDay() + "T00:00:00+07:00").toISOString();
const vnHour = (d = Date.now()) => +new Date(d).toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh", hour: "numeric", hour12: false }) % 24;
const D0 = Math.floor(Date.UTC(2026, 11, 24) / 864e5);
export const phaseOf = (h, t = Date.now()) => h < 8 || h >= 22 ? "nghỉ" : ((h - 8) + Math.floor((t + 7 * 3600e3) / 864e5) - D0) % 2 === 0 ? "Zalo" : "Facebook";
const LST = { moi: "Mới", da_nhan: "Đã nhắn", dang_cham: "Đang chăm", co_nhu_cau: "Có nhu cầu", hen_xem: "Hẹn xem nhà", da_chot: "Đã chốt", khong_nhu_cau: "Không có nhu cầu" };
const RETRY = /anh đang dùng zalo|hoãn|mất kết nối|timeout|quá thời gian/i;

async function log(kind, body, ref = null, key = null) {
  if (key) {   // cảnh báo / việc chờ anh: cùng 1 việc chỉ ghi 1 lần trong 3 giờ
    const { data } = await sb.from("assist_log").select("id").eq("kind", kind).eq("ref->>key", key).gte("at", new Date(Date.now() - 3 * 3600e3).toISOString()).limit(1);
    if (data?.length) return;
    ref = { ...(ref || {}), key };
  }
  await sb.from("assist_log").insert({ kind, body: String(body).slice(0, 1000), ref });
}

/* ---------- 1 lượt kiểm ---------- */
async function tick() {
  const { data: ok } = await sb.rpc("job_lock", { p_job: "assist.anh", p_owner: OWNER, p_ttl: 540 });
  if (!ok) return;
  let err = null; const did = [];
  try {
    const h = vnHour(), now = Date.now(), today = dayStart();
    // A. Tiện ích Chrome còn chạy không (8h–22h)
    if (h >= 8 && h < 22) {
      const { data: dg } = await sb.from("zalo_inbox").select("body").eq("grp", "diag").order("id", { ascending: false }).limit(1);
      let d = {}; try { d = JSON.parse(dg?.[0]?.body || "{}"); } catch {}
      const age = d.t ? (now - new Date(d.t)) / 6e4 : 999;
      if (age > 25) await log("canh_bao", `Tiện ích Chrome im ${age > 900 ? "lâu" : Math.round(age) + " phút"}: máy ngủ, Chrome tắt hoặc mất mạng. Zalo và FB đang không chạy.`, null, "ext_off");
      else if (d.hidden) await log("canh_bao", "Tab Zalo đang bị che hoặc thu nhỏ: Zalo ngừng đọc nhóm, ngừng trả lời. Anh bấm sang tab Zalo cho nó hiện lên.", null, "zalo_hidden");
    }
    // B. Tin nhắn chủ động bị hoãn → tự xếp lại; lỗi mở nhầm người → để anh
    const { data: F } = await sb.from("zalo_out").select("id,kind,name,phone,err,ref").eq("day", vnDay()).eq("status", "fail").limit(50);
    let re = 0;
    for (const f of F || []) {
      const n = +(f.ref?.retry || 0);
      if (RETRY.test(f.err || "") && n < 2) { await sb.from("zalo_out").update({ status: "queued", err: null, ref: { ...(f.ref || {}), retry: n + 1 } }).eq("id", f.id); re++; }
      else if (!RETRY.test(f.err || "")) await log("anh", `Zalo không mở đúng người để nhắn "${f.name || f.phone}" (${f.kind === "hoi_lai" ? "hỏi còn/hết" : f.kind === "cham" ? "chăm khách" : "khai thác chủ"}): ${String(f.err || "").split("|")[0].trim()}. Anh nhắn tay hoặc sửa tên danh bạ cho đúng.`, { out_id: f.id, phone: f.phone }, "out_fail_" + f.id);
    }
    if (re) { did.push(`xếp gửi lại ${re} tin Zalo bị hoãn`); await log("lam", `Xếp gửi lại ${re} tin Zalo chủ động bị hoãn lúc anh đang dùng Zalo.`); }
    // C. FB: đăng lỗi nhiều, giờ FB không ra kết quả
    const { data: FE } = await sb.from("fb_out").select("note").eq("status", "err").gte("at", new Date(now - 2 * 3600e3).toISOString());
    if ((FE || []).length >= 3) await log("canh_bao", `FB đăng lỗi ${FE.length} lần trong 2 giờ qua (${[...new Set(FE.map(x => x.note))].slice(0, 2).join("; ")}). Trợ lý FB tự thử lại ở giờ FB sau; vẫn lỗi thì em sửa tiện ích.`, null, "fb_err_" + vnDay() + "_" + Math.floor(h / 2));
    // D. Sổ khách & chủ nhà
    // D1. người mới có SĐT mà chưa ai hẹn nhắn → hẹn nhắn ngay hôm nay (trợ lý Zalo nhắn trong giờ Zalo)
    const { data: N } = await sb.from("leads").select("id,name").eq("status", "moi").is("due_at", null).not("phone", "is", null).limit(30);
    if (N?.length) { await sb.from("leads").update({ due_at: new Date().toISOString(), next_step: "Trợ lý: nhắn làm quen, hỏi nhu cầu" }).in("id", N.map(x => x.id));
      did.push(`hẹn nhắn ${N.length} người mới`); await log("lam", `Hẹn trợ lý Zalo nhắn hôm nay ${N.length} người mới trong sổ: ${N.map(x => x.name || "?").slice(0, 8).join(", ")}.`); }
    // D2. có tin mới của họ → đọc hội thoại, tự cập nhật sổ như anh (trạng thái, nhu cầu, việc tiếp theo, hẹn ngày)
    const { data: IN } = await sb.from("lead_msgs").select("lead_id,at").eq("dir", "in").gte("at", new Date(now - 3 * 864e5).toISOString()).order("at", { ascending: false }).limit(200);
    const lastIn = {}; (IN || []).forEach(m => { if (!lastIn[m.lead_id]) lastIn[m.lead_id] = m.at; });
    const ids = Object.keys(lastIn);
    if (ids.length) {
      const { data: L } = await sb.from("leads").select("id,name,who,status,need,next_step,due_at,call_me,updated_at").in("id", ids);
      const { data: seen } = await sb.from("assist_log").select("ref").eq("kind", "lam").not("ref->>lead", "is", null).gte("at", new Date(now - 3 * 864e5).toISOString()).limit(500);
      const doneAt = {}; (seen || []).forEach(s => { const k = s.ref.lead; if (!doneAt[k] || s.ref.in_at > doneAt[k]) doneAt[k] = s.ref.in_at; });
      const todo = (L || []).filter(l => l.status !== "da_chot" && (!doneAt[l.id] || lastIn[l.id] > doneAt[l.id])).slice(0, 4);
      for (const l of todo) {
        const { data: M } = await sb.from("lead_msgs").select("dir,body,at").eq("lead_id", l.id).order("at", { ascending: false }).limit(16);
        const msgs = (M || []).reverse().map(m => ({ dir: m.dir, text: m.body, at: m.at }));
        let ai; try { const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "lead", who: l.who, name: l.name, status: l.status, need: l.need, next_step: l.next_step, msgs } });
          if (error || data?.error) throw new Error(data?.error || error.message); ai = data; } catch (e) { err = "Đọc hội thoại lỗi: " + (e.message || e); break; }
        const st = LST[ai.status] ? ai.status : l.status;
        const keep = ["hen_xem", "da_chot"].includes(l.status) && !["hen_xem", "da_chot", "khong_nhu_cau"].includes(st);   // không tự hạ trạng thái anh đã chốt
        const upd = { status: keep ? l.status : st, updated_at: new Date().toISOString() };
        if (String(ai.need || "").trim()) upd.need = String(ai.need).trim().slice(0, 400);
        if (String(ai.next_step || "").trim()) { upd.next_step = ("Trợ lý: " + String(ai.next_step).trim()).slice(0, 500); upd.due_at = new Date(now + Math.min(30, Math.max(0, +ai.due_days || 0)) * 864e5).toISOString(); }
        if (ai.call_me) upd.call_me = true;
        await sb.from("leads").update(upd).eq("id", l.id);
        const ch = [upd.status !== l.status && `${LST[l.status] || l.status} → ${LST[upd.status]}`, upd.need && upd.need !== l.need && `nhu cầu: ${upd.need}`, upd.next_step && `việc tiếp: ${upd.next_step.replace(/^Trợ lý: /, "")}`].filter(Boolean).join(" · ");
        await log("lam", `Sổ khách: ${l.name || "?"} (${l.who === "chu" ? "chủ" : "khách"}) ${ch || "không đổi"}${ai.ly_do ? ". " + ai.ly_do : ""}`, { lead: l.id, in_at: lastIn[l.id] });
        if (ai.call_me) await log("anh", `${l.name || "?"} cần anh xử lý: ${ai.ly_do || upd.next_step || ""}`, { lead: l.id }, "call_" + l.id);
        did.push("cập nhật sổ " + (l.name || "?"));
      }
    }
    // D3. khách chỉ có FB (không SĐT) tới hẹn → trợ lý Zalo không nhắn được → để anh
    const { data: NP } = await sb.from("leads").select("id,name,need").is("phone", null).lte("due_at", new Date().toISOString()).not("status", "in", "(da_chot,khong_nhu_cau)").limit(10);
    for (const l of NP || []) await log("anh", `${l.name || "Khách FB"} tới hẹn nhưng chưa có SĐT/Zalo (${String(l.need || "").slice(0, 80)}). Anh nhắn Messenger xin số.`, { lead: l.id }, "nophone_" + l.id + "_" + vnDay());
    // D4. 25/12 anh dặn: căn MỚI hợp khách chỉ có FB (chưa có SĐT Zalo) → đưa "Việc chờ anh" kèm nút 📤 Gửi khách (đủ ảnh + bài + vì sao hợp)
    { const { data: NU } = await sb.from("units").select("id,code,zone,type,area,price,deal,status,pending,dir,view,furnish,tier").eq("status", "ok").eq("pending", false).gte("created_at", new Date(now - 2 * 864e5).toISOString()).limit(80);
      if (NU?.length) {
        const { data: FL } = await sb.from("leads").select("id,name,phone,need,status").eq("who", "khach").not("status", "in", "(da_chot,khong_nhu_cau)").not("need", "is", null).limit(400);
        const { data: OLD } = await sb.from("assist_log").select("ref").eq("kind", "anh").not("ref->>fit", "is", null).gte("at", new Date(now - 30 * 864e5).toISOString()).limit(2000);
        const seen = new Set((OLD || []).map(r => r.ref?.lead + ":" + r.ref?.unit)); let n = 0;
        for (const l of FL || []) { if (n >= 8) break;
          if (/^0\d{9}$/.test(String(l.phone || "").replace(/\D/g, "").replace(/^84/, "0"))) continue;   // có Zalo → trợ lý Zalo tự gửi
          const fits = NU.filter(u => !seen.has(l.id + ":" + u.id) && needFits(u, l.need || "")); if (!fits.length) continue;
          const best = suggestUnits(l.need || "", fits, { max: 1 })[0], u = best?.u || fits[0];
          const why = [...(best?.why || []), ...(best?.miss || []).map(m => "chênh " + m)].join(", ");
          const intro = `Em vừa có căn mới hợp nhu cầu mình đang tìm (${String(l.need || "").slice(0, 80)})${why ? ": " + why : ""}. Thông tin + ảnh căn bên dưới nha.`;
          await sb.from("assist_log").insert({ kind: "anh", body: `Căn mới hợp ${l.name || "khách FB"} (chưa có Zalo): ${why || "đúng nhu cầu"}. Anh bấm 📤 Gửi khách rồi dán vào Messenger.`, ref: { fit: 1, lead: l.id, unit: u.id, intro } });
          n++; did.push("căn mới hợp khách FB: " + (l.name || "?")); }
      } }
    await log("tick", did.length ? did.join(", ") : "Kiểm xong, không có gì cần làm thêm", { h, phase: phaseOf(h) });
  } catch (e) { err = String(e.message || e); }
  await sb.rpc("job_unlock", { p_job: "assist.anh", p_owner: OWNER, p_status: err ? "error" : "ok", p_err: err });
}
let started = false;
export function startAssist() {
  if (started) return; started = true;
  setTimeout(tick, 20e3); setInterval(tick, 10 * 60e3);
}

/* ---------- Trang "Trợ lý của anh" ---------- */
export async function loadAssist(box) {
  box.innerHTML = `<div class="muted">Đang tải…</div>`;
  const t0 = dayStart(), now = Date.now(), h = vnHour();
  const q = p => p.then(r => r.data || []);
  const [ZI, ZC, ZO, FP, FO, FH, LD, LG, CH, JR] = await Promise.all([
    q(sb.from("zalo_inbox").select("at,status").neq("grp", "diag").gte("at", t0).limit(3000)),
    q(sb.from("zalo_chat_log").select("at").eq("dir", "out").gte("at", t0).limit(3000)),
    q(sb.from("zalo_out").select("id,kind,status,name,phone,err,sent_at,created_at").eq("day", vnDay()).limit(500)),
    q(sb.from("fb_posts").select("created_at,kind,status").gte("created_at", t0).limit(3000)),
    q(sb.from("fb_out").select("at,status,note").gte("at", t0).limit(500)),
    q(sb.from("fb_hours").select("*").order("id", { ascending: false }).limit(14)),
    q(sb.from("leads").select("id,name,who,status,need,next_step,due_at,call_me,created_at,phone").limit(3000)),
    q(sb.from("assist_log").select("*").gte("at", new Date(now - 24 * 3600e3).toISOString()).order("id", { ascending: false }).limit(300)),
    q(sb.from("zalo_chat").select("conv,name,why,draft,updated_at").eq("escalate", true).order("updated_at", { ascending: false }).limit(30)),
    q(sb.from("job_runs").select("*").eq("job", "assist.anh"))]);
  const hr = x => vnHour(x);
  const by = (A, col, f = () => true) => { const m = {}; A.filter(f).forEach(x => { const k = hr(x[col]); m[k] = (m[k] || 0) + 1; }); return m; };
  const zi = by(ZI, "at", x => x.status !== "skip"), zc = by(ZC, "at"), zo = by(ZO.filter(x => x.sent_at), "sent_at"), fp = by(FP, "created_at"),
    fk = by(FP, "created_at", x => ["khach_tim", "chu_dang"].includes(x.kind)), fc = by(FP, "created_at", x => x.status === "done"), fo = by(FO, "at", x => x.status === "ok"), fe = by(FO, "at", x => x.status === "err");
  const rows = []; for (let k = 8; k <= Math.min(21, Math.max(8, h)); k++) {
    const p = phaseOf(k), Z = [zi[k] && zi[k] + " tin nhóm", zc[k] && zc[k] + " trả lời", zo[k] && zo[k] + " nhắn chủ động"].filter(Boolean).join(", "),
      F = [fp[k] && fp[k] + " bài đọc", fk[k] && fk[k] + " khách/chủ", fc[k] && fc[k] + " đã bình luận", fo[k] && fo[k] + " đăng", fe[k] && `<span style="color:#d92d20">${fe[k]} đăng lỗi</span>`].filter(Boolean).join(", ");
    rows.push(`<tr${k === h ? ' style="background:#fff7ed"' : ""}><td><b>${k}h</b></td><td>${p}</td><td>${Z || '<span class="muted">-</span>'}</td><td>${F || '<span class="muted">-</span>'}</td></tr>`);
  }
  // việc chờ anh
  const W = [];
  CH.forEach(c => W.push(`💬 <b>${esc(c.name || "?")}</b>: ${esc(c.draft?.status === "draft" ? "Người lạ, trợ lý soạn sẵn, anh bấm Gửi" : c.why || "Cần anh trả lời")} <button class="btn sm" type="button" data-ago="zchat">Mở Trực tin</button>`));
  LD.filter(l => l.call_me && !["da_chot", "khong_nhu_cau"].includes(l.status)).forEach(l => W.push(`📞 <b>${esc(l.name || "?")}</b> cần anh gọi: ${esc(l.next_step || l.need || "")} <button class="btn sm" type="button" data-ago="leads">Mở sổ</button>`));
  LD.filter(l => l.status === "hen_xem" && l.due_at && new Date(l.due_at) < now + 864e5).forEach(l => W.push(`🏠 <b>${esc(l.name || "?")}</b> hẹn xem nhà ${VN(l.due_at)}: ${esc(l.need || "")}`));
  const shown = new Set(); LG.filter(x => x.kind === "anh" && !x.done).forEach(x => { if (shown.has(x.body)) return; shown.add(x.body); W.push(x.ref?.fit ? `🆕 ${esc(x.body)} <button class="btn sm primary" type="button" data-fitsend="${esc(x.ref.unit)}" data-intro="${esc(x.ref.intro || "")}">📤 Gửi khách</button> <button class="btn sm" type="button" data-fitdone="${x.id}">✓ Đã gửi</button>` : `⚠ ${esc(x.body)}`); });
  const CB = LG.filter(x => x.kind === "canh_bao" && now - new Date(x.at) < 3 * 3600e3);
  // sổ khách
  const act = LD.filter(l => !["da_chot", "khong_nhu_cau"].includes(l.status));
  const cntSt = s => LD.filter(l => l.status === s).length;
  const newT = LD.filter(l => l.created_at >= t0).length, dueT = act.filter(l => l.due_at && new Date(l.due_at) <= new Date(vnDay() + "T23:59:59+07:00")).length, late = act.filter(l => l.due_at && now - new Date(l.due_at) > 864e5).length;
  const zoS = ZO.filter(x => x.status === "sent").length, zoQ = ZO.filter(x => x.status === "queued").length, zoF = ZO.filter(x => x.status === "fail").length;
  const LAM = LG.filter(x => x.kind === "lam").slice(0, 25), tick = LG.find(x => x.kind === "tick"), jr = JR[0];
  const { data: DAN } = await sb.from("ai_memory").select("id,body,created_at").eq("kind", "luat").like("body", "[Trợ lý của anh]%").order("id", { ascending: false }).limit(60);
  const danBox = `<div class="panel" style="padding:10px 12px;margin-bottom:10px;border:1px solid var(--navy,#16325c)"><h4 style="margin:0 0 4px;font-size:15px">Dặn trợ lý</h4>
    <div class="muted" style="font-size:12.5px;margin-bottom:6px">Anh gõ thẳng cách anh muốn làm, ví dụ: "Khách hỏi thuê dưới 7tr thì gửi studio Rainbow", "Chủ nhà Origami không cần hỏi lại trước 3 ngày", "Bình luận FB không nhắc tới phí". Trợ lý Zalo, FB và sổ khách đều làm theo từ lượt sau.</div>
    <textarea id="anhDan" rows="3" style="width:100%;box-sizing:border-box;font:inherit;padding:8px;border:1px solid var(--line);border-radius:6px" placeholder="Anh dặn trợ lý…"></textarea>
    <div style="display:flex;gap:8px;margin-top:6px"><button class="btn primary sm" type="button" data-dan>Lưu lời dặn</button></div>
    ${(DAN || []).length ? `<div style="display:grid;gap:4px;margin-top:8px;font-size:13px">${DAN.map(d => `<div style="display:flex;gap:8px;align-items:flex-start;border-top:1px solid var(--line);padding-top:4px"><span style="flex:1">${esc(d.body.replace(/^\[Trợ lý của anh\]\s*/, ""))} <span class="muted">· ${VN(d.created_at)}</span></span><button class="btn sm" type="button" data-dandel="${d.id}">Xoá</button></div>`).join("")}</div>` : ""}</div>`;
  box.innerHTML = `
  <p style="margin:0 0 10px;font-size:13.5px">Giờ này (${h}h) là giờ <b>${phaseOf(h)}</b>. Trợ lý kiểm 10 phút/lần từ 7h30 đến 22h30${tick ? `, lần gần nhất ${VN(tick.at)}` : ", chưa chạy lần nào (giữ tab này mở)"}${jr?.last_status === "error" ? `. <span style="color:#d92d20">Lần trước lỗi: ${esc(jr.last_error || "")}</span>` : ""}.</p>
  ${CB.length ? `<div style="border:1px solid #fda29b;background:#fef3f2;border-radius:6px;padding:8px 10px;margin-bottom:10px;font-size:13.5px">${CB.map(x => "⛔ " + esc(x.body)).join("<br>")}</div>` : ""}
  <div class="panel" style="padding:10px 12px;margin-bottom:10px"><h4 style="margin:0 0 6px;font-size:15px">Việc chờ anh (${W.length})</h4>
    ${W.length ? `<div style="display:grid;gap:6px;font-size:13.5px">${W.slice(0, 30).map(x => `<div>${x}</div>`).join("")}</div>` : `<div class="muted" style="font-size:13.5px">Không có việc nào cần anh.</div>`}</div>
  ${danBox}
  <div class="panel" style="padding:10px 12px;margin-bottom:10px"><h4 style="margin:0 0 6px;font-size:15px">Lịch chạy Zalo – FB hôm nay</h4>
    <div style="font-size:13px;margin-bottom:6px">Nhắn chủ động: ${zoS} đã gửi, ${zoQ} đang chờ, ${zoF} lỗi · Trực tin: ${ZC.length} tin trả lời · Tin nhóm nhập hàng: ${ZI.length} · FB: ${FP.length} bài đọc, ${FP.filter(x => x.status === "done").length} bình luận, ${FO.filter(x => x.status === "ok").length} lần đăng, ${FO.filter(x => x.status === "err").length} lỗi</div>
    <div style="overflow-x:auto"><table style="width:100%;font-size:12.5px;border-collapse:collapse"><tr style="text-align:left"><th>Giờ</th><th>Phiên</th><th>Zalo làm được</th><th>FB làm được</th></tr>${rows.join("")}</table></div>
    ${FH.length ? `<div class="muted" style="font-size:12px;margin-top:6px">Đo giờ FB gần nhất: ${FH.slice(0, 4).map(x => `${String(x.hk).slice(-2)}h ${x.strat} ${(+x.score || 0).toFixed(0)} điểm`).join(" · ")}</div>` : ""}</div>
  <div class="panel" style="padding:10px 12px;margin-bottom:10px"><h4 style="margin:0 0 6px;font-size:15px">Sổ khách & chủ nhà</h4>
    <div style="font-size:13.5px">${LD.length} người (${LD.filter(l => l.who === "khach").length} khách, ${LD.filter(l => l.who === "chu").length} chủ) · mới hôm nay <b>${newT}</b> · tới hẹn hôm nay <b>${dueT}</b> · quá hẹn hơn 1 ngày <b style="color:${late ? "#d92d20" : "inherit"}">${late}</b></div>
    <div style="font-size:13px;margin-top:4px">${Object.keys(LST).map(s => `${LST[s]}: <b>${cntSt(s)}</b>`).join(" · ")}</div>
    <button class="btn sm" type="button" data-ago="leads" style="margin-top:6px">Mở sổ khách & chủ nhà</button></div>
  <div class="panel" style="padding:10px 12px"><h4 style="margin:0 0 6px;font-size:15px">Trợ lý đã tự làm (24 giờ qua)</h4>
    ${LAM.length ? `<div style="display:grid;gap:4px;font-size:13px">${LAM.map(x => `<div><span class="muted">${VN(x.at)}</span> ${esc(x.body)}</div>`).join("")}</div>` : `<div class="muted" style="font-size:13px">Chưa có việc nào.</div>`}
    <details style="margin-top:8px"><summary class="muted" style="font-size:12.5px;cursor:pointer">Trợ lý được tự làm gì</summary><ul style="font-size:12.5px;margin:6px 0 0;padding-left:18px">
      <li>Kiểm tiện ích Chrome còn chạy, tab Zalo có bị che không. Có vấn đề thì báo đỏ trên đầu trang này.</li>
      <li>Tin Zalo chủ động bị hoãn (lúc anh đang dùng Zalo) thì tự xếp gửi lại, tối đa 2 lần. Mở nhầm người thì để anh.</li>
      <li>Người mới vào sổ có SĐT thì hẹn trợ lý Zalo nhắn làm quen trong ngày.</li>
      <li>Họ nhắn lại thì đọc cả hội thoại, tự cập nhật trạng thái, nhu cầu, việc tiếp theo và ngày hẹn trong sổ. Không tự hạ trạng thái Hẹn xem / Đã chốt.</li>
      <li>Giá, cọc, hẹn xem, phí, khách muốn chốt: không tự xử lý, đưa vào "Việc chờ anh".</li>
      <li>Khách chỉ có FB, chưa có SĐT mà tới hẹn: đưa vào "Việc chờ anh" để anh nhắn Messenger.</li></ul></details></div>`;
}

// Ô "Dặn trợ lý": lưu thành luật trong Bộ nhớ trợ lý (ai_memory), máy chủ ai-hoi đọc ở mọi việc Zalo / FB / sổ khách
export async function danHandle(e, box, toast) {
  if (e.target.closest("[data-dan]")) {
    const t = box.querySelector("#anhDan").value.trim(); if (!t) return toast("Anh gõ lời dặn trước");
    const { error } = await sb.rpc("ai_mem_add", { p_body: "[Trợ lý của anh] " + t.slice(0, 1000), p_kind: "luat", p_scope: "admin" });
    if (error) return toast("Chưa lưu được: " + error.message);
    await log("lam", "Nhận lời dặn mới của anh: " + t.slice(0, 300)); toast("Trợ lý đã nhận lời dặn"); return loadAssist(box);
  }
  const del = e.target.closest("[data-dandel]")?.dataset.dandel;
  if (del) { if (!confirm("Bỏ lời dặn này?")) return; const { error } = await sb.from("ai_memory").delete().eq("id", del); if (error) return toast("Chưa xoá được: " + error.message); toast("Đã bỏ lời dặn"); loadAssist(box); }
}
