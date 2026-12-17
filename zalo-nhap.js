// 17/12/2026 (bước 2 trợ lý web, anh duyệt 15/12): web tự nhập hàng từ 3 nhóm Zalo An Tín Gia.
// Tiện ích Chrome "Q9 Trợ lý nhập hàng" (thư mục extension/) đọc tin mới trong tab Zalo Web, gửi qua tab app.html này
// bằng window.postMessage({type:"q9-zalo-posts", posts:[{ext, grp, sender, text, at, photos:[dataURL]}]}).
// Mỗi bài: ghi hộp tin zalo_inbox (SQL 69) → Trợ lý (ai-hoi mode "parse") đọc + lọc ảnh nhạy cảm → so với bộ đọc sẵn (parseOne)
//   → chắc chắn thì tự nhập căn mới / cập nhật giá, ảnh / gỡ căn hết; chưa chắc thì "📥 Chờ xem" cho anh.
// Trợ lý KHÔNG: xoá căn, đổi phí/hoa hồng, nhắn ai. Chỉ chạy với tài khoản Admin.
import { sb } from "./supa.js?v=20261217h";
import { parseOne, parseCode, codeParts, khaiPub, khaiFee, FEE_DEFAULT, normCode, unitLink, zoneOf, fmtPrice } from "./data.js?v=20261217h";

const BUCKET = "unit-photos";
const TYPES = ["Studio", "1PN", "1PN+", "2PN", "2PN+", "3PN"];
const DIRS = ["Đông Nam", "Tây Bắc", "Đông Bắc", "Tây Nam", "Nam", "Bắc", "Đông", "Tây"];
const Q = [];
let busy = false, onChange = () => {};
export const ZIN = { seen: 0, done: 0, wait: 0, last: null, ext: false };

const b64 = d => String(d || "").replace(/^data:[^,]+,/, "");
const num = v => { const n = parseFloat(String(v ?? "").replace(",", ".").replace(/[^\d.]/g, "")); return isFinite(n) && n > 0 ? n : null; };
const nPhone = p => { const d = String(p || "").replace(/\D/g, "").replace(/^84/, "0"); return /^0\d{9}$/.test(d) ? d : ""; };
const typeOf = t => { const s = String(t || "").toUpperCase().replace(/\s/g, "").replace("PLUS", "+"); return TYPES.find(x => x.toUpperCase() === s) || (/STU/.test(s) ? "Studio" : ""); };
const dirOf = d => DIRS.find(x => x.toLowerCase() === String(d || "").trim().toLowerCase()) || "";

async function upPhotos(list) {
  const out = [];
  for (const d of list) {
    try {
      const blob = await (await fetch(d)).blob();
      const path = `u/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
      const { error } = await sb.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (!error) out.push(sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
    } catch {}
  }
  return out;
}

// Điền ý còn thiếu theo sổ tra căn (mặt bằng) hoặc căn cùng trục: ghi "🤖 tự điền" cho anh biết
async function fillStack(row) {
  const cp = codeParts(row.code); if (!cp) return [];
  const { data: s } = await sb.rpc("stack_info", { p_tower: cp.tower, p_no: cp.no }); if (!s) return [];
  const got = [];
  if (!row.type && typeOf(s.type)) { row.type = typeOf(s.type); got.push("loại " + row.type); }
  if (!row.area && num(s.area)) { row.area = num(s.area); got.push(row.area + "m²"); }
  if (!row.dir && s.dir) { row.dir = s.dir; got.push("hướng " + s.dir); }
  if (!row.view && s.view) { row.view = s.view; got.push("view " + s.view); }
  return got.length ? ["🤖 tự điền " + (s.src === "mat_bang" ? "theo mặt bằng" : "theo căn cùng trục") + ": " + got.join(", ")] : [];
}

async function findUnit(code, deal) {
  const { data } = await sb.from("units").select("id,code,deal,status,price,photos").eq("code", code);
  const L = data || []; return L.find(u => u.deal === deal && !["sold", "rented"].includes(u.status)) || L.find(u => !deal || u.deal === deal) || L[0] || null;
}

async function applyUnit(x, post, photoUrls, local) {
  const pc = parseCode(x.code || "");
  const code = pc?.known ? pc.code : "";
  const deal = x.deal === "thue" ? "thue" : x.deal === "ban" ? "ban" : (local?.deal || "");
  if (!code) return { wait: "Tin không ghi mã căn rõ" };
  if (local?.code && !/\?/.test(local.code) && normCode(local.code) !== code) return { wait: `Trợ lý đọc ${code}, bộ đọc sẵn đọc ${local.code}: anh xem giúp` };
  const ex = await findUnit(code, deal);
  const st = String(x.status || "ok");
  // Báo hết / đã bán / đã thuê / đã cọc
  if (["sold", "rented", "hold"].includes(st)) {
    if (!ex) return { act: "khac", note: `${code} báo ${st === "hold" ? "đã cọc" : "hết"}, căn không có trên giỏ` };
    if (["sold", "rented"].includes(ex.status)) return { act: "het", id: ex.id, note: `${code} đã hết từ trước` };
    if (st === "hold") return { wait: `${code} báo đã cọc: anh xem có đổi Giữ chỗ không` };
    const r = (ex.deal === "thue" || st === "rented") ? "thue" : "ban";
    const { error } = await sb.rpc("check_result", { p_id: ex.id, p_result: r, p_note: "🤖 Trợ lý: nhóm " + (post.grp || "Zalo") + " báo hết" });
    if (error) return { err: error.message };
    return { act: "het", id: ex.id, note: `Gỡ ${code}: ${r === "thue" ? "đã cho thuê" : "đã bán"}` };
  }
  if (!deal) return { wait: `${code}: không rõ bán hay cho thuê` };
  const price = num(x.price);
  if (!price) return { wait: `${code}: tin không ghi giá` };
  if (deal === "ban" && (price < 0.5 || price > 40)) return { wait: `${code}: giá bán ${price} tỷ lạ, anh xem` };
  if (deal === "thue" && (price < 2 || price > 150)) return { wait: `${code}: giá thuê ${price} triệu lạ, anh xem` };
  if ((+x.chac || 0) < 0.7) return { wait: `${code}: trợ lý đọc chưa chắc (${Math.round((+x.chac || 0) * 100)}%)` };
  // Căn đang có trên giỏ: giá thấp hơn thì cập nhật, có ảnh mới mà căn chưa có ảnh thì thêm ảnh
  if (ex && ["ok", "hold"].includes(ex.status)) {
    const patch = {}, said = [];
    if (price < +ex.price) { patch.price = price; said.push(`giá ${ex.price} → ${price}`); }
    if (photoUrls.length && !(ex.photos || []).length) { patch.photos = photoUrls; said.push(`thêm ${photoUrls.length} ảnh`); }
    if (!said.length) return { act: "co_roi", id: ex.id, note: `${code} đã có trên giỏ (giá ${ex.price}), không đổi` };
    const { error } = await sb.rpc("save_unit", { p_id: ex.id, p: patch, p_force: true });
    if (error) return { err: error.message };
    await sb.rpc("mark_checked", { p_ids: [ex.id] });
    return { act: patch.price ? "gia" : "anh", id: ex.id, note: `${code}: ${said.join(", ")}` };
  }
  // Căn mới (hoặc căn đã hết nay có lại)
  const row = { code, deal, zone: pc.zone, tower: pc.tower, floor: pc.floor || num(x.floor), type: typeOf(x.type), area: num(x.area), dir: dirOf(x.dir),
    view: String(x.view || "").trim() || null, price, furnish: String(x.furnish || "").trim() || "Bàn giao cơ bản", status: "ok", photos: photoUrls,
    source: post.grp || null, posted_at: post.at || new Date().toISOString(), hot: false };
  const auto = await fillStack(row);
  // 17/12 anh hỏi căn chưa nhập: thiếu loại/diện tích (web bắt buộc) mới chờ anh; thiếu hướng vẫn nhập, ghi ⚠ để bổ sung sau
  const must = [!row.type && "loại căn", !row.area && "diện tích"].filter(Boolean);
  if (must.length) return { wait: `${code}: thiếu ${must.join(", ")}`, row };
  const miss = [!row.dir && "hướng"].filter(Boolean);
  if (miss.length) auto.push("⚠ Tin nhóm chưa ghi " + miss.join(", ") + ", sổ mặt bằng chưa có: bổ sung khi hỏi lại");
  const k = x.khai || {};
  const vals = { phaply: k.phaply, vay: k.vay, hientrang: k.hientrang, coc: k.coc, pass: k.pass, ghichu: k.ghichu, nguon: deal === "thue" ? "Nhóm hàng" : "", phi: k.phi || FEE_DEFAULT[deal] };
  row.details = khaiPub(deal, vals) || null;
  const { data: id, error } = await sb.rpc("save_unit", { p_id: null, p: row, p_force: false });
  if (error) { if (/CAN_DA_CO|GIA_KHONG_TOT_HON/.test(error.message)) return { act: "co_roi", note: `${code} đã có trên giỏ với giá bằng/thấp hơn` }; return { err: error.message, row }; }
  const pname = String(x.poster_name || post.sender || "").replace(/(?:\+?84|0)[\d .]{8,12}/g, "").trim() || null;
  const pphone = nPhone(x.poster_phone) || nPhone((String(post.sender || "").match(/(?:\+?84|0)[\d .]{8,12}/) || [])[0]) || null;
  const note = [khaiFee(deal, vals.phi), ...auto, "🤖 Trợ lý nhập từ nhóm " + (post.grp || "Zalo") + " lúc " + new Date(post.at || Date.now()).toLocaleString("vi-VN")].filter(Boolean).join("\n");
  await sb.from("unit_private").upsert({ unit_id: id, poster_name: pname, poster_phone: pphone, holder: null, note, updated_at: new Date().toISOString() });
  if (/có pass/i.test(k.pass || "")) await sb.rpc("set_unit_pass", { p_unit: id, p_pass: "Có pass" });
  return { act: "moi", id, note: `Nhập ${code} ${deal === "thue" ? "thuê" : "bán"} ${price}${deal === "thue" ? " tr" : " tỷ"}${miss.length ? " (thiếu " + miss.join(", ") + ")" : auto.length ? " (🤖 tự điền)" : ""}` };
}

async function handle(post) {
  ZIN.seen++;
  const { data: old } = await sb.from("zalo_inbox").select("id,status").eq("ext", post.ext).maybeSingle();
  if (old && old.status !== "new" && !(post.retry && ["err", "wait"].includes(old.status))) return;   // bài đã xử lý
  let rid = old?.id;
  if (!rid) {
    const { data, error } = await sb.from("zalo_inbox").insert({ ext: post.ext, grp: post.grp, sender: post.sender, body: post.text, at: post.at, n_photos: (post.photos || []).length }).select("id").single();
    if (error) { if (/duplicate/.test(error.message)) return; throw error; }
    rid = data.id;
  }
  const fin = async (status, action, note, extra = {}) => {
    await sb.from("zalo_inbox").update({ status, action, note, updated_at: new Date().toISOString(), ...extra }).eq("id", rid);
    if (status === "done") ZIN.done++; if (status === "wait") ZIN.wait++; ZIN.last = { status, note, at: Date.now() }; onChange();
  };
  const text = String(post.text || "").trim();
  if (text.length < 8 && !(post.photos || []).length) return fin("skip", "khac", "Tin ngắn");
  let ai;
  try {
    const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "parse", text, grp: post.grp, sender: post.sender,
      images: (post.photos || []).slice(0, 12).map(d => ({ mime: "image/jpeg", data: b64(d) })) } });
    if (error || data?.error) throw new Error(data?.error || error.message);
    ai = data;
  } catch (e) {   // Gemini hết lượt/quá tải: giữ ảnh lại, 10 phút sau web tự đọc lại (tối đa 4 lần)
    const ph = post.retry ? post.photoUrls || [] : await upPhotos((post.photos || []).slice(0, 20));
    return fin("err", null, "Trợ lý chưa đọc được: " + String(e.message || e).slice(0, 160), { photos: ph, result: { tries: (post.tries || 0) + 1 } });
  }
  const ok = new Set((ai.photos_ok || []).map(Number));
  const goodPhotos = (post.photos || []).filter((_, i) => ok.has(i));
  if (ai.loai === "khac" || !(ai.units || []).length) return fin("skip", "khac", ai.ghichu || "Không phải tin căn", { result: { ai: ai.ghichu || "" } });
  const local = parseOne(text);
  let photoUrls = null; const res = [], waits = [], ids = [];
  for (const x of ai.units.slice(0, 6)) {
    const needPh = !["sold", "rented", "hold"].includes(String(x.status || "ok")) && goodPhotos.length;
    if (needPh && !photoUrls) photoUrls = await upPhotos(goodPhotos.slice(0, 20));
    let r;
    try { r = await applyUnit(x, post, photoUrls || [], ai.units.length === 1 ? local : null); } catch (e) { r = { err: String(e.message || e) }; }
    if (r.id) ids.push(r.id);
    if (r.wait) waits.push(r.wait); else if (r.err) waits.push("Lỗi: " + r.err); else res.push(r);
  }
  const result = { ai: ai.ghichu || "", units: ai.units, model: ai.model, tries: post.retry ? (post.tries || 1) + 1 : 1 };
  if (waits.length) {
    if (goodPhotos.length && !photoUrls) photoUrls = await upPhotos(goodPhotos.slice(0, 20));
    return fin("wait", res[0]?.act || null, [...res.map(r => r.note), ...waits].join(" · "), { result, unit_ids: ids, photos: photoUrls || [] });
  }
  if (res.some(r => ["moi", "gia", "het"].includes(r.act))) sb.rpc("recompute_tiers").then(() => {}, () => {});
  return fin("done", res.map(r => r.act).join(","), res.map(r => r.note).join(" · "), { result, unit_ids: ids });
}

// Bài lỗi (Gemini hết lượt) → đọc lại sau 10 phút, tối đa 4 lần
const toData = u => fetch(u).then(r => r.blob()).then(b => new Promise(ok => { const f = new FileReader(); f.onload = () => ok(f.result); f.readAsDataURL(b); }));
async function retryErr() {
  if (busy || Q.length) return;
  const { data } = await sb.from("zalo_inbox").select("id,ext,grp,sender,body,at,photos,result,updated_at,status,note").or("status.eq.new,status.eq.err,and(status.eq.wait,note.ilike.*thiếu hướng*),and(status.eq.wait,note.ilike.*thiếu diện tích*)").neq("grp", "diag")
    .lt("updated_at", new Date(Date.now() - 12 * 60e3).toISOString()).order("id").limit(4);
  for (const r of data || []) {
    const tries = +(r.result?.tries || 1); if (tries >= 4 || (r.status === "wait" && /thiếu loại/.test(r.note || ""))) continue;
    const photos = []; for (const u of (r.photos || []).slice(0, 12)) { try { photos.push(await toData(u)); } catch {} }
    Q.push({ ext: r.ext, grp: r.grp, sender: r.sender, text: r.body || "", at: r.at, photos, photoUrls: r.photos || [], retry: true, tries });
  }
  pump();
}

async function pump() {
  if (busy) return; busy = true;
  try { while (Q.length) { const p = Q.shift(); try { await handle(p); } catch (e) { console.warn("zalo-nhap", e); } onChange(); } }
  finally { busy = false; }
}


/* ===== TRỰC TIN ZALO 24/24 (17/12 20h46 anh dặn, SQL 70) =====
   Tiện ích hỏi { kind:"chat", conv, name, msgs:[{id,dir,text,at}] } → trợ lý soạn trả lời → trả { send } cho tiện ích gõ + gửi.
   Tiện ích báo lại { kind:"sent", conv, ok, text, err }. */
export const ZCHAT = { n: 0, sent: 0, esc: 0, last: null };
const HOUR = [];
let UCACHE = null, UCACHE_AT = 0;
async function unitsForAI() {
  if (UCACHE && Date.now() - UCACHE_AT < 5 * 60e3) return UCACHE;
  const { data } = await sb.from("units").select("id,code,ref,deal,zone,type,area,dir,view,furnish,price,tier,status,details,pending").in("status", ["ok"]).eq("pending", false).limit(800);
  UCACHE = (data || []).map(u => ({ id: u.id, ma: u.code, mt: u.ref ? "MT" + u.ref : "", loai_gd: u.deal === "thue" ? "Cho thuê" : "Bán", phan_khu: zoneOf(u.zone).name, loai: u.type, dt: u.area + "m²",
    huong: u.dir || "", view: u.view || "", noi_that: u.furnish || "", gia: fmtPrice(u.price, u.deal), gia_tot: u.tier === "tot" ? "Giá tốt" : "",
    chi_tiet: String(u.details || "").split("\n").filter(x => x && !/^(phí|phi)\s*:/i.test(x)).join("; "), link: unitLink(u) }));
  UCACHE_AT = Date.now(); return UCACHE;
}
async function onChat(c) {
  ZCHAT.n++;
  const conv = String(c.conv || "").slice(0, 200); if (!conv) return {};
  const msgs = (c.msgs || []).filter(m => m && (m.text || "").trim()).slice(-20);
  if (!msgs.length) return {};
  const { data: row } = await sb.from("zalo_chat").select("*").eq("conv", conv).maybeSingle();
  const lastIn = [...msgs].reverse().find(m => m.dir === "in");
  // ghi lịch sử (chống trùng theo mã tin)
  await sb.from("zalo_chat_log").upsert(msgs.map(m => ({ conv, at: m.at || new Date().toISOString(), dir: m.dir === "out" ? "out" : "in", body: String(m.text).slice(0, 2000), ext: String(m.id || "") || null })), { onConflict: "conv,ext", ignoreDuplicates: true });
  const base = { conv, name: c.name || row?.name || null, last_in: lastIn?.text?.slice(0, 500) || row?.last_in || null, last_in_at: lastIn?.at || row?.last_in_at || null, updated_at: new Date().toISOString() };
  if (row?.status === "stop") { await sb.from("zalo_chat").upsert(base); return { why: "Anh đã tắt trả lời người này" }; }
  if (msgs[msgs.length - 1].dir === "out") { await sb.from("zalo_chat").upsert(base); return { why: "Tin cuối là của mình" }; }
  // giới hạn: 1 người tối đa 1 tin / 45 giây, cả máy tối đa 40 tin / giờ (Zalo dễ khoá nếu gửi dồn)
  const now = Date.now(); while (HOUR.length && now - HOUR[0] > 3600e3) HOUR.shift();
  if (HOUR.length >= 40) return { why: "Đủ 40 tin trong 1 giờ, chờ chút" };
  if (row?.last_reply_at && now - new Date(row.last_reply_at) < 45e3) return { why: "Vừa trả lời người này" };
  const known = row ? [row.who && "là " + row.who, row.need && "nhu cầu/căn: " + row.need, row.phone && "SĐT " + row.phone].filter(Boolean).join(", ") : "";
  let ai;
  try {
    const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "reply", name: c.name, msgs, known, units: await unitsForAI() } });
    if (error || data?.error) throw new Error(data?.error || error.message);
    ai = data;
  } catch (e) { await sb.from("zalo_chat").upsert({ ...base, why: "Trợ lý lỗi: " + String(e.message || e).slice(0, 150) }); return { why: "Trợ lý lỗi" }; }
  const reply = String(ai.reply || "").trim().slice(0, 1800);
  const upd = { ...base, who: ai.who || row?.who || null, need: String(ai.need || "").slice(0, 400) || row?.need || null, phone: String(ai.phone || "").replace(/\D/g, "").slice(0, 12) || row?.phone || null,
    escalate: !!ai.escalate || !!row?.escalate, why: ai.escalate ? String(ai.ly_do || "Cần anh xem").slice(0, 300) : row?.why || null };
  await sb.from("zalo_chat").upsert(upd);
  if (ai.escalate) { ZCHAT.esc++; ZCHAT.last = { at: Date.now(), esc: true, name: c.name, why: upd.why }; onChange(); }
  // khách / chủ có SĐT → vào sổ Khách & chủ (không lưu SĐT sales, anh dặn 2/12)
  if (upd.phone && /^0\d{9}$/.test(upd.phone) && ["khach", "chu"].includes(upd.who)) {
    try { const { data: lid } = await sb.rpc("lead_log", { p: { phone: upd.phone, name: c.name, who: upd.who, dept: "zalo", channel: "zalo", source: "Zalo (trợ lý trực tin)", need: upd.need || "",
      call_me: !!ai.escalate, msgs: msgs.slice(-6).map(m => ({ dir: m.dir === "out" ? "out" : "in", body: String(m.text).slice(0, 2000), at: m.at, ext: "z:" + (m.id || "") })) } });
      if (lid) await sb.from("zalo_chat").update({ lead_id: lid }).eq("conv", conv); } catch {}
  }
  if (!ai.lienquan || !reply) return { why: ai.lienquan ? "Không cần trả lời" : "Không liên quan căn hộ" };
  HOUR.push(now);
  return { send: reply, wait: 6000 + Math.round(Math.random() * 14000) };
}
async function onSent(c) {
  const conv = String(c.conv || ""); if (!conv) return {};
  if (c.ok) {
    ZCHAT.sent++;
    const { data: row } = await sb.from("zalo_chat").select("n_reply").eq("conv", conv).maybeSingle();
    await sb.from("zalo_chat").update({ last_reply: String(c.text || "").slice(0, 1800), last_reply_at: new Date().toISOString(), n_reply: (row?.n_reply || 0) + 1, updated_at: new Date().toISOString() }).eq("conv", conv);
    await sb.from("zalo_chat_log").insert({ conv, dir: "out", body: String(c.text || "").slice(0, 2000), ext: "bot:" + Date.now() });
  } else await sb.from("zalo_chat_log").insert({ conv, dir: "fail", body: ("Chưa gửi được: " + (c.err || "") + "\n" + String(c.text || "")).slice(0, 2000) });
  ZCHAT.last = { at: Date.now(), ok: !!c.ok, name: c.name, text: c.text }; onChange(); return {};
}
async function onDiag(c) {
  await sb.from("zalo_inbox").upsert({ ext: "diag-" + new Date().toISOString().slice(0, 13), grp: "diag", sender: "tiện ích", body: JSON.stringify(c.d || {}).slice(0, 20000), status: "skip", action: "khac", note: "Chẩn đoán Zalo Web" }, { onConflict: "ext" });
  return {};
}
// Gọi 1 lần trong app.html khi tài khoản là Admin
export function startZaloInbox({ changed } = {}) {
  if (changed) onChange = changed;
  addEventListener("message", e => {
    if (e.source !== window || !e.data || typeof e.data !== "object") return;
    if (e.data.type === "q9-zalo-hello") { ZIN.ext = true; onChange(); postMessage({ type: "q9-zalo-ready", v: 1 }, location.origin); }
    if (e.data.type === "q9-zalo-ask" && e.data.id) {
      ZIN.ext = true;
      const H = { chat: onChat, sent: onSent, diag: onDiag }[e.data.kind];
      sb.auth.getSession().catch(() => {}).then(() => H ? H(e.data.payload || {}) : {}).catch(err => ({ why: "Lỗi web: " + String(err.message || err).slice(0, 120) }))
        .then(res => postMessage({ type: "q9-zalo-ans", id: e.data.id, res }, location.origin));
    }
    if (e.data.type === "q9-zalo-posts" && Array.isArray(e.data.posts)) {
      ZIN.ext = true;
      const L = e.data.posts.filter(p => p && p.ext && typeof p.text === "string").slice(0, 50);
      // 17/12 23h: bài báo "đã chuyển" mà không vào web (tab nền hết phiên đăng nhập / tab tự tải lại mất hàng đợi)
      // → làm mới phiên, GHI bài vào zalo_inbox TRƯỚC rồi mới báo nhận; ghi không được thì không báo → tiện ích gửi lại.
      (async () => {
        await sb.auth.getSession().catch(() => {});
        const ok = [];
        await Promise.all(L.map(async p => {
          const { data: old } = await sb.from("zalo_inbox").select("id").eq("ext", p.ext).maybeSingle();
          if (old) { ok.push(p); return; }
          const { error } = await sb.from("zalo_inbox").insert({ ext: p.ext, grp: p.grp, sender: p.sender, body: p.text, at: p.at, n_photos: (p.photos || []).length });
          if (!error || /duplicate/.test(error.message)) ok.push(p); else console.warn("zalo-nhap ghi bài", error.message);
        }));
        if (!ok.length) return;
        Q.push(...ok); postMessage({ type: "q9-zalo-ack", ids: ok.map(p => p.ext) }, location.origin); pump();
      })();
    }
  });
  postMessage({ type: "q9-zalo-ready", v: 1 }, location.origin);
  setTimeout(() => retryErr().catch(() => {}), 20e3); setInterval(() => retryErr().catch(() => {}), 5 * 60e3);
}
export const zinQueue = () => Q.length + (busy ? 1 : 0);
if (typeof window !== "undefined") window.__q9Busy = () => Q.length > 0 || busy;
