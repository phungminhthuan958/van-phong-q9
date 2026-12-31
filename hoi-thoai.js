// 26/12 18h20 anh: "Tin trợ lý vừa gửi" → mỗi người 1 dòng thu gọn, bấm mở nguyên hội thoại Zalo/Messenger,
// ghi rõ tin của HỌ / ANH / TRỢ LÝ; anh gõ trả lời ngay trên web → tiện ích gửi nguyên văn (zalo_out kind "duyet", ref.tu_anh);
// anh nhắn từ Zalo điện thoại cũng hiện vào (tiện ích đọc màn hình). Trợ lý học từ tin anh tự nhắn (anhPairs/onLearn đọc tin out không phải bot:).
import { sb } from "./supa.js?v=20270104x";
import { ICO_ZALO, ICO_FB } from "./he-thong.js?v=20270104x";
// 31/12: Supabase trả TỐI ĐA 1.000 dòng mỗi lần dù limit lớn hơn → đọc theo trang (trả { data, error } như truy vấn thường)
async function allRows(mk, max = 10000) { const out = []; for (let i = 0; i < max; i += 1000) { const { data, error } = await mk().range(i, Math.min(i + 999, max - 1)); if (error) return out.length ? { data: out } : { data: null, error }; out.push(...(data || [])); if ((data || []).length < 1000) break; } return { data: out }; }

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const hidePhone = s => String(s || "").replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***");
const norm = s => String(s || "").replace(/\s+/g, " ").trim();
const hhmm = t => { const d = new Date(t), v = new Date(+d + 7 * 3600e3), now = new Date(Date.now() + 7 * 3600e3);
  const hm = v.toISOString().slice(11, 16); return v.toISOString().slice(0, 10) === now.toISOString().slice(0, 10) ? hm : v.toISOString().slice(8, 10) + "/" + v.toISOString().slice(5, 7) + " " + hm; };
const vnDay = (d = new Date()) => new Date(+d + 7 * 3600e3).toISOString().slice(0, 10);
const UI = { open: "", draft: {}, sua: {}, img: {}, emo: "" };

async function load() {
  const since = new Date(Date.now() - 864e5).toISOString();
  const { data: R } = await allRows(() => sb.from("zalo_chat_log").select("conv,at").in("dir", ["in", "out"]).gte("at", since).order("at", { ascending: false }), 1500);
  const convs = [...new Set((R || []).map(r => r.conv).filter(c => /^(u-|fb:)/.test(c || "")))].slice(0, 20);
  if (!convs.length) return [];
  const [{ data: L }, { data: Z }, { data: P }] = await Promise.all([
    allRows(() => sb.from("zalo_chat_log").select("id,conv,dir,body,at,ext").in("conv", convs).in("dir", ["in", "out", "fail"]).gte("at", new Date(Date.now() - 3 * 864e5).toISOString()).order("at"), 2500),
    sb.from("zalo_chat").select("conv,name,escalate,why").in("conv", convs),
    sb.from("zalo_out").select("id,status,err,body,ref,created_at").eq("kind", "duyet").eq("ref->>tu_anh", "true").gte("created_at", new Date(Date.now() - 2 * 864e5).toISOString()).order("id")]);
  const Zm = Object.fromEntries((Z || []).map(z => [z.conv, z]));
  return convs.map(conv => {
    const all = (L || []).filter(m => m.conv === conv);
    const bot = all.filter(m => /^bot:/.test(m.ext || "")).map(m => norm(m.body)), anhW = all.filter(m => /^anh:/.test(m.ext || "")).map(m => norm(m.body));
    const seen = new Set(), msgs = [];
    for (const m of all) {
      const b = norm(m.body); if (!b) continue;
      let who = m.dir === "in" ? "ho" : m.dir === "fail" ? "loi" : /^bot:/.test(m.ext || "") ? "bot" : /^anh:/.test(m.ext || "") ? "anh" : null;
      if (!who) { // tin "out" tiện ích đọc lại từ màn hình: trùng tin trợ lý đã gửi → của trợ lý, còn lại là anh tự nhắn
        if (bot.some(x => x && (x.includes(b) || b.includes(x)))) continue;
        if (anhW.some(x => x && (x.includes(b) || b.includes(x)))) continue;
        who = "anh"; }
      const k = who + "|" + b.slice(0, 200); if (seen.has(k)) continue; seen.add(k);
      msgs.push({ id: m.id, who, body: hidePhone(m.body), at: m.at });
    }
    const pend = (P || []).filter(p => p.ref?.conv === conv && p.status !== "sent");
    const z = Zm[conv] || {};
    return { conv, name: z.name || conv.replace(/^u-/, ""), fb: conv.startsWith("fb:"), msgs: msgs.slice(-40), pend, esc: !!z.escalate, why: z.why || "", last: msgs[msgs.length - 1] };
  }).filter(c => c.msgs.length);
}

// 26/12 19h08 anh: hiện rõ cuộc gọi, ảnh, sticker, tin thoại như Zalo/FB
const body = t => { const b = String(t || "").trim();
  if (/^\[cuộc gọi/i.test(b)) return '<span class="ht-k">📞 ' + esc(b.replace(/^\[cuộc gọi:?\s*|\]$/gi, "") || "Cuộc gọi") + "</span>";
  const K = { "[gửi ảnh]": "🖼 Ảnh", "[sticker]": "😊 Sticker", "[tin thoại]": "🎤 Tin thoại", "[tin khác]": "📎 Tin khác (file, danh thiếp, link…)" };
  if (K[b]) return '<span class="ht-k">' + K[b] + "</span>";
  return esc(b).replace(/https?:\/\/\S+/g, u => `<a href="${u}" target="_blank" rel="noopener">${u.length > 40 ? u.slice(0, 40) + "…" : u}</a>`).replace(/\n/g, "<br>"); };
const EMO = ["👍", "❤️", "😊", "😂", "🙏", "🤝", "👌", "😁", "🥰", "😅", "🎉", "🏠", "🔑", "✅", "📞", "📍"];
const WHO = { ho: ["", "Họ"], anh: ["me", "Anh"], bot: ["bot", "🤖 Trợ lý"], loi: ["err", "⚠ Lỗi gửi"] };
function row(c, i) {
  const open = UI.open === c.conv, l = c.last || {};
  const tag = l.who === "ho" ? '<span class="ht-tag wait">đang chờ trả lời</span>' : l.who === "bot" ? '<span class="ht-tag bot">trợ lý vừa trả lời</span>' : l.who === "anh" ? '<span class="ht-tag me">anh vừa nhắn</span>' : "";
  return `<div class="ht-r${open ? " open" : ""}">
    <button class="ht-h" type="button" data-ht="${i}"><span class="ht-n">${c.fb ? ICO_FB : ICO_ZALO} ${esc(c.name)}</span>${tag}<span class="ht-t">${l.at ? hhmm(l.at) : ""}</span>
      <span class="ht-p">${esc((WHO[l.who]?.[1] || "") + ": " + norm(l.body).replace(/^\[gửi ảnh\]$/, "🖼 Ảnh").replace(/^\[sticker\]$/, "😊 Sticker").replace(/^\[tin thoại\]$/, "🎤 Tin thoại").replace(/^\[cuộc gọi:?\s*(.*)\]$/i, "📞 $1").slice(0, 90))}</span></button>
    ${open ? `<div class="ht-b">
      ${c.esc && c.why ? `<div class="ht-why">🔔 ${esc(c.why.slice(0, 160))}</div>` : ""}
      <div class="ht-ms">${c.msgs.map(m => `<div class="ht-m ${WHO[m.who][0]}"><div class="ht-w">${WHO[m.who][1]} · ${hhmm(m.at)}</div>${body(m.body)}
        ${m.who === "bot" ? (UI.sua[m.id] ? '<div class="ht-ok">✓ đã sửa</div>' : `<button class="ht-s" type="button" data-hsua="${i}:${m.id}">Sửa câu này</button>`) : ""}</div>`).join("")}
        ${c.pend.map(p => `<div class="ht-m me pend"><div class="ht-w">Anh (gửi từ web) · ${p.status === "fail" || p.status === "skip" ? "⚠ chưa gửi được: " + esc(String(p.err || "").slice(0, 80)) : "⏳ đang gửi…"}</div>${p.ref?.draft?.items?.[0]?.photos?.[0] ? `<img src="${esc(p.ref.draft.items[0].photos[0])}" style="max-width:120px;border-radius:8px;display:block">` : ""}${esc(p.ref?.draft?.send || "")}</div>`).join("")}</div>
      ${UI.img[c.conv] ? `<div class="ht-pv"><img src="${UI.img[c.conv].url}" alt=""><button class="ht-x" type="button" data-himgx="${i}">✕</button></div>` : ""}
      ${UI.emo === c.conv ? `<div class="ht-emo">${EMO.map(e => `<button type="button" data-hemo="${i}">${e}</button>`).join("")}</div>` : ""}
      <div class="ht-c"><button class="ht-ib" type="button" data-hemot="${i}" title="Biểu tượng cảm xúc">😊</button>
        ${c.fb ? "" : `<label class="ht-ib" title="Gửi ảnh">📷<input type="file" accept="image/*" data-himg="${i}" hidden></label>`}
        <textarea rows="1" data-hdraft="${i}" placeholder="Nhắn ${esc(c.name)}…">${esc(UI.draft[c.conv] || "")}</textarea>
        ${(() => { const has = (UI.draft[c.conv] || "").trim() || UI.img[c.conv]; return `<button class="btn sm primary" type="button" data-hsend="${i}" ${has ? "" : "hidden"}>Gửi</button><button class="ht-ib ht-like" type="button" data-hlike="${i}" title="Gửi 👍" ${has ? "hidden" : ""}>👍</button>`; })()}</div>
      <div class="muted ht-note">${c.fb ? "Messenger" : "Zalo"} trên máy tính gửi đi trong khoảng 10–30 giây.${c.fb ? " Gửi ảnh qua Messenger chưa làm được." : ""}</div>
    </div>` : ""}</div>`;
}

async function sendFromWeb(c, text, photo) {
  const fb = c.fb, ref = { conv: c.conv, tu_anh: true, draft: { send: text, items: photo ? [{ photos: [photo], text: "" }] : [] }, ...(fb ? { fb: true } : {}) };
  let d = new Date();
  for (let k = 0; k < 6; k++) {   // bảng có khoá (day,kind,phone): FB cùng người nhiều tin 1 ngày → lùi ngày (onFbFit lấy cả ngày sau)
    const { error } = await sb.from("zalo_out").insert({ day: vnDay(d), kind: "duyet", phone: fb ? c.conv : "anh:" + Date.now(), name: c.name, body: text || (photo ? "[gửi ảnh]" : ""), status: "queued", ref });
    if (!error) return null; if (!/duplicate|unique/i.test(error.message)) return error.message;
    d = new Date(+d + 864e5);
  }
  return "trùng tin chờ gửi, đợi tin trước đi xong";
}

export async function loadHoiThoai(el, { toast } = {}) {
  if (!el) return;
  let C = [];
  try { C = await load(); } catch (e) { el.innerHTML = `<div class="muted">Chưa tải được hội thoại: ${esc(e.message)}</div>`; return; }
  const paint = () => { el.innerHTML = `<h4>💬 Hội thoại 24 giờ qua <span class="muted" style="font-weight:500">— bấm 1 người để xem cả cuộc trò chuyện, nhắn thẳng từ đây</span></h4>
    ${C.length ? C.slice(0, UI.all ? 20 : 6).map(row).join("") + (C.length > 6 && !UI.all ? `<button class="btn sm ghost" type="button" data-hall="1" style="margin-top:8px;width:100%">Xem thêm ${C.length - 6} hội thoại</button>` : "") : '<div class="muted">Chưa có hội thoại nào trong 24 giờ qua</div>'}
    <style>#htBox{min-width:0;max-width:100%;overflow:hidden}.ht-r{border-top:1px solid var(--line);min-width:0;max-width:100%}.ht-h{all:unset;box-sizing:border-box;display:flex;flex-wrap:wrap;gap:4px 8px;align-items:center;width:100%;max-width:100%;min-width:0;padding:10px 2px;cursor:pointer}
    .ht-n{font-weight:600;display:inline-flex;gap:6px;align-items:center;min-width:0}.ht-t{margin-left:auto;color:var(--muted);font-size:12px}.ht-p{flex-basis:100%;min-width:0;max-width:100%;color:var(--muted);font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .ht-tag{font-size:11px;padding:2px 6px;border-radius:9px;background:#eef}.ht-tag.wait{background:#fde8c8}.ht-tag.bot{background:#ece4ff}.ht-tag.me{background:#dff3e4}
    .ht-b{padding:0 0 10px}.ht-ms{display:flex;flex-direction:column;gap:6px;max-height:60vh;overflow:auto;padding:4px 0}
    .ht-m{max-width:85%;padding:7px 10px;border-radius:12px;background:#f1f2f4;font-size:14px;line-height:1.4;align-self:flex-start;word-break:break-word}
    .ht-m.me{align-self:flex-end;background:#d9ecff}.ht-m.bot{align-self:flex-end;background:#ece4ff}.ht-m.err{align-self:flex-end;background:#ffe1e1}.ht-m.pend{opacity:.75;border:1px dashed #7aa7d9}
    .ht-w{font-size:11px;color:var(--muted);margin-bottom:2px}.ht-s{all:unset;cursor:pointer;font-size:12px;color:#6b4fd8;margin-top:4px;display:inline-block}.ht-ok{font-size:12px;color:var(--muted)}
    .ht-c{display:flex;gap:6px;align-items:flex-end;margin-top:8px}.ht-c textarea{flex:1;min-width:0;font-size:16px;border:1px solid #d5dce6;border-radius:18px;padding:8px 12px;resize:none;max-height:120px}.ht-ib{all:unset;cursor:pointer;font-size:22px;line-height:1;padding:6px 4px}.ht-emo{display:flex;flex-wrap:wrap;gap:2px;margin-top:6px;padding:6px;border:1px solid #e3e8f0;border-radius:12px}.ht-emo button{all:unset;cursor:pointer;font-size:24px;padding:4px}.ht-pv{position:relative;display:inline-block;margin-top:6px}.ht-pv img{max-width:140px;max-height:140px;border-radius:10px}.ht-x{position:absolute;top:2px;right:2px;all:unset;cursor:pointer;background:#0008;color:#fff;border-radius:50%;width:22px;height:22px;text-align:center}.ht-k{font-style:italic;color:#475467}.ht-m a{color:#0b5bd3;word-break:break-all}.ht-note{font-size:12px;margin-top:4px}.ht-why{font-size:13px;margin:4px 0;color:#a15c00}</style>`;
    const ms = el.querySelector(".ht-ms"); if (ms) ms.scrollTop = ms.scrollHeight; };
  paint();
  // 27/12 anh: tin lên web chậm → tự tải lại 30 giây/lần khi đang xem, trừ lúc anh đang gõ/có bản nháp
  clearInterval(window.__htT); window.__htT = setInterval(() => { if (!el.isConnected) return clearInterval(window.__htT); if (document.hidden || el.closest("section")?.hidden) return;
    const a = document.activeElement; if (a && el.contains(a) && /TEXTAREA|INPUT/.test(a.tagName)) return; if (Object.values(UI.draft).some(Boolean)) return; loadHoiThoai(el, { toast }); }, 15e3);   // 31/12 anh: tin lên web chậm → 15 giây
  const swap = i => { const c = C[+i], has = (UI.draft[c.conv] || "").trim() || UI.img[c.conv];
    el.querySelector(`[data-hsend="${i}"]`)?.toggleAttribute("hidden", !has); el.querySelector(`[data-hlike="${i}"]`)?.toggleAttribute("hidden", !!has); };
  el.oninput = e => { const i = e.target.dataset?.hdraft; if (i != null) { UI.draft[C[+i].conv] = e.target.value; e.target.style.height = "auto"; e.target.style.height = Math.min(120, e.target.scrollHeight) + "px"; swap(i); } };
  el.onchange = async e => { const i = e.target.dataset?.himg; if (i == null || !e.target.files?.[0]) return; const f = e.target.files[0], c = C[+i];
    if (f.size > 8e6) return toast?.("Ảnh lớn quá (tối đa 8MB)");
    toast?.("Đang tải ảnh lên…");
    const path = "chat/" + Date.now() + "-" + Math.random().toString(36).slice(2, 8) + "." + ((f.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg");
    const { error } = await sb.storage.from("unit-photos").upload(path, f, { contentType: f.type || "image/jpeg", upsert: false });
    if (error) return toast?.("Chưa tải ảnh lên được: " + error.message);
    UI.img[c.conv] = { url: sb.storage.from("unit-photos").getPublicUrl(path).data.publicUrl }; paint(); };
  el.onclick = async e => {
    const h = e.target.closest("[data-ht]")?.dataset.ht; if (h != null) { UI.open = UI.open === C[+h].conv ? "" : C[+h].conv; paint(); return; }
    const su = e.target.closest("[data-hsua]")?.dataset.hsua; if (su) { const [i, id] = su.split(":"), c = C[+i], k = c.msgs.findIndex(m => String(m.id) === id), m = c.msgs[k];
      const ho = c.msgs.slice(0, k).filter(x => x.who === "ho").slice(-2).map(x => x.body).join(" / ");
      const t = prompt("Anh sẽ nhắn thế nào? (gõ y như anh nhắn)\n\nTrợ lý đã viết: " + m.body.slice(0, 200)); if (!t?.trim()) return;
      const cut = x => hidePhone(x).replace(/\s+/g, " ").replace(/"/g, "'").slice(0, 300);
      const { error } = await sb.rpc("ai_mem_add", { p_body: `Anh sửa câu trợ lý: HỌ nhắn "${cut(ho)}" → ANH trả lời "${cut(t)}" (trợ lý từng viết "${cut(m.body).slice(0, 160)}" là SAI, đừng viết vậy). Gặp tình huống giống thì làm y như anh.`, p_kind: "mau", p_scope: "admin" });
      if (error) return toast?.("Chưa lưu được: " + error.message);
      await sb.from("zalo_chat_log").upsert({ conv: c.conv, dir: "note", ext: "sua:" + m.id, at: new Date().toISOString(), body: "✍️ Anh sửa: " + t.slice(0, 500) }, { onConflict: "conv,ext" });
      UI.sua[m.id] = 1; paint(); toast?.("Đã lưu. Lần sau tình huống giống, trợ lý nhắn theo câu anh"); return; }
    if (e.target.closest("[data-hall]")) { UI.all = 1; paint(); return; }
    const et = e.target.closest("[data-hemot]")?.dataset.hemot; if (et != null) { UI.emo = UI.emo === C[+et].conv ? "" : C[+et].conv; paint(); return; }
    const em = e.target.closest("[data-hemo]")?.dataset.hemo; if (em != null) { const c = C[+em], ta = el.querySelector(`[data-hdraft="${em}"]`), v = UI.draft[c.conv] || "", p = ta ? ta.selectionStart ?? v.length : v.length, x = e.target.closest("button").textContent;
      UI.draft[c.conv] = v.slice(0, p) + x + v.slice(p); if (ta) { ta.value = UI.draft[c.conv]; ta.focus(); ta.selectionStart = ta.selectionEnd = p + x.length; } swap(em); return; }
    const ix = e.target.closest("[data-himgx]")?.dataset.himgx; if (ix != null) { delete UI.img[C[+ix].conv]; paint(); return; }
    const lk = e.target.closest("[data-hlike]")?.dataset.hlike; if (lk != null) { const c = C[+lk]; const err = await sendFromWeb(c, "👍"); if (err) return toast?.("Chưa gửi được: " + err); toast?.("Đã gửi 👍 cho " + c.name); return loadHoiThoai(el, { toast }); }
    const sd = e.target.closest("[data-hsend]")?.dataset.hsend; if (sd != null) { const c = C[+sd], t = String(UI.draft[c.conv] || "").trim(), ph = UI.img[c.conv]?.url || ""; if (!t && !ph) return toast?.("Anh gõ tin trước");
      e.target.disabled = true; const err = await sendFromWeb(c, t.slice(0, 3000), ph);
      if (err) { e.target.disabled = false; return toast?.("Chưa gửi được: " + err); }
      UI.draft[c.conv] = ""; delete UI.img[c.conv]; UI.emo = ""; toast?.("Đã chuyển máy tính gửi cho " + c.name); return loadHoiThoai(el, { toast }); }
  };
}
