// 🔐 Kho riêng của Admin (17/12/2026 anh dặn: "chỉ Admin thấy, bảo mật cao, lưu thông tin tài khoản cá nhân").
// MÃ HOÁ NGAY TRÊN MÁY ANH (AES-GCM 256, khoá sinh từ MẬT KHẨU KHO bằng PBKDF2 600.000 vòng).
// Máy chủ (Supabase) chỉ giữ chuỗi đã mã hoá: kể cả người có quyền vào cơ sở dữ liệu, trợ lý AI hay Claude cũng KHÔNG đọc được.
// Mật khẩu kho không lưu ở đâu cả: quên là mất hết dữ liệu trong kho.
import { sb } from "./supa.js?v=20261224zs";

const enc = new TextEncoder(), dec = new TextDecoder();
const b64 = u => btoa(String.fromCharCode(...new Uint8Array(u)));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const ITER = 600000;
let KEY = null, lockT = 0, ITEMS = [];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

async function derive(pass, salt) {
  const base = await crypto.subtle.importKey("raw", enc.encode(pass), "PBKDF2", false, ["deriveKey"]);
  return crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" }, base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
}
async function seal(obj) { const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, KEY, enc.encode(JSON.stringify(obj))); return { iv: b64(iv), ct: b64(ct) }; }
async function open(row, key = KEY) { const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(row.iv) }, key, unb64(row.ct)); return JSON.parse(dec.decode(pt)); }

function lock(root, why) { KEY = null; ITEMS = []; clearTimeout(lockT); if (root) draw(root, why); }
function touch(root) { clearTimeout(lockT); lockT = setTimeout(() => lock(root, "Kho tự khoá sau 5 phút không thao tác."), 5 * 60e3); }

export async function loadVault(root, toast) {
  root._toast = toast;
  if (!root._wired) { root._wired = 1;
    document.addEventListener("visibilitychange", () => { if (document.hidden && KEY) lock(root, "Kho đã khoá vì anh rời tab."); });
    // Dán ảnh (Ctrl+V) ở BẤT KỲ đâu trong trang Kho: chưa mở form thì tự mở "Thêm mục" rồi đọc ảnh
    document.addEventListener("paste", e => { if (!KEY || root.hidden || !root.isConnected) return;
      const it = [...(e.clipboardData?.items || [])].find(x => x.type.startsWith("image/")); if (!it) return;
      e.preventDefault(); touch(root); const file = it.getAsFile(); const f = root.querySelector("#vForm");
      if (f && !f.hidden && root._pic) root._pic(file); else form(root, null, file); });
    root.addEventListener("input", () => KEY && touch(root)); root.addEventListener("click", () => KEY && touch(root)); }
  if (KEY) return draw(root);
  draw(root);
}

async function meta() { const { data, error } = await sb.from("admin_vault_meta").select("salt,iv,ct").eq("id", 1).maybeSingle(); if (error) throw error; return data; }

async function draw(root, note = "") {
  const t = root._toast || (() => {});
  if (!KEY) {
    let m; try { m = await meta(); } catch (e) { root.innerHTML = `<div class="panel" style="padding:12px">Chưa mở được kho: ${esc(e.message)}</div>`; return; }
    const first = !m;
    root.innerHTML = `<div class="panel" style="padding:14px;max-width:520px;display:grid;gap:10px">
      <h3 style="margin:0;font-size:16px">🔐 Kho riêng của Admin</h3>
      <div class="muted" style="font-size:13px">Chỉ tài khoản Admin vào được. Mọi thông tin được <b>mã hoá ngay trên máy anh</b> bằng mật khẩu kho; máy chủ, trợ lý AI và Claude đều không đọc được.${first ? " <b>Mật khẩu kho không lưu ở đâu cả, anh quên là mất hết dữ liệu trong kho</b>: nên đặt câu dễ nhớ, dài ≥ 10 ký tự, KHÁC mật khẩu đăng nhập web." : ""}</div>
      ${note ? `<div style="font-size:13px;color:var(--brass)">${esc(note)}</div>` : ""}
      <form id="vUnlock" style="display:grid;gap:8px" autocomplete="off">
        <label>Mật khẩu kho<input type="password" id="vPass" autocomplete="new-password" minlength="10" required></label>
        ${first ? `<label>Gõ lại mật khẩu kho<input type="password" id="vPass2" autocomplete="new-password" required></label>` : ""}
        <button class="btn primary" type="submit">${first ? "Tạo kho" : "Mở kho"}</button>
        <p class="err" id="vErr" hidden></p></form></div>`;
    root.querySelector("#vUnlock").onsubmit = async e => { e.preventDefault();
      const p = root.querySelector("#vPass").value, er = root.querySelector("#vErr"), bad = s => { er.textContent = s; er.hidden = false; };
      if (p.length < 10) return bad("Mật khẩu kho cần ít nhất 10 ký tự.");
      const btn = e.submitter; if (btn) { btn.disabled = true; btn.textContent = "Đang xử lý…"; }
      try {
        if (first) {
          if (p !== root.querySelector("#vPass2").value) { if (btn) { btn.disabled = false; btn.textContent = "Tạo kho"; } return bad("2 lần gõ chưa giống nhau."); }
          const salt = crypto.getRandomValues(new Uint8Array(16)); KEY = await derive(p, salt);
          const chk = await seal({ ok: "q9-vault" });
          const { error } = await sb.from("admin_vault_meta").insert({ id: 1, salt: b64(salt), iv: chk.iv, ct: chk.ct }); if (error) throw error;
          t("🔐 Đã tạo kho");
        } else {
          const key = await derive(p, unb64(m.salt));
          try { const c = await open(m, key); if (c.ok !== "q9-vault") throw 0; } catch { KEY = null; if (btn) { btn.disabled = false; btn.textContent = "Mở kho"; } return bad("Sai mật khẩu kho."); }
          KEY = key;
        }
      } catch (x) { KEY = null; if (btn) { btn.disabled = false; btn.textContent = first ? "Tạo kho" : "Mở kho"; } return bad("Lỗi: " + (x.message || x)); }
      root.querySelector("#vPass").value = ""; touch(root); await reload(root); };
    return;
  }
  const L = ITEMS;
  root.innerHTML = `<div class="panel" style="padding:12px;display:grid;gap:10px">
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><h3 style="margin:0;font-size:16px">🔐 Kho riêng · ${L.length} mục</h3>
      <input id="vQ" placeholder="Tìm…" style="flex:1;min-width:140px"><button class="btn sm" id="vAdd">+ Thêm</button><button class="btn sm" id="vLock">🔒 Khoá</button></div>
    <div class="muted" style="font-size:12.5px">Tự khoá sau 5 phút không thao tác hoặc khi anh rời tab. Bấm 👁 để xem, 📋 để chép (tự xoá khỏi bộ nhớ chép sau 30 giây).</div>
    <div id="vPaste" tabindex="0" style="border:2px dashed var(--brass);border-radius:10px;padding:14px;text-align:center;cursor:pointer;font-size:14px">📋 <b>Dán ảnh chụp vào đây (Ctrl+V)</b><br><span class="muted" style="font-size:12.5px">Chụp màn hình bằng Win+Shift+S, mở trang này rồi nhấn Ctrl+V: em tự đọc và điền sẵn, anh xem lại rồi bấm Lưu. Hoặc kéo thả ảnh vào ô này, hoặc bấm để chọn ảnh.</span><input type="file" accept="image/*" hidden></div>
    <div id="vForm" hidden></div>
    <div id="vList" style="display:grid;gap:8px">${L.length ? "" : '<div class="muted">Kho trống. Bấm "+ Thêm".</div>'}</div></div>`;
  const list = root.querySelector("#vList");
  const paint = q => { const k = String(q || "").toLowerCase();
    list.innerHTML = L.filter(x => !k || [x.d.title, x.d.user, x.d.note, x.d.cat].join(" ").toLowerCase().includes(k)).map(x => `<div class="panel" data-v="${x.id}" style="padding:10px;display:grid;gap:4px">
      <div style="display:flex;gap:8px;align-items:center"><b>${esc(x.d.title || "(không tên)")}</b>${x.d.cat ? `<span class="muted" style="font-size:12px">${esc(x.d.cat)}</span>` : ""}<span style="margin-left:auto;display:flex;gap:4px"><button class="btn sm" data-ed>✏️</button><button class="btn sm" data-del>🗑</button></span></div>
      ${x.d.user ? `<div style="font-size:13px">👤 ${esc(x.d.user)} <button class="btn sm" data-cp="user">📋</button></div>` : ""}
      ${x.d.secret ? `<div style="font-size:13px">🔑 <span data-sec>••••••••</span> <button class="btn sm" data-show>👁</button> <button class="btn sm" data-cp="secret">📋</button></div>` : ""}
      ${x.d.url ? `<div style="font-size:13px">🌐 ${esc(x.d.url)}</div>` : ""}
      ${x.d.note ? `<div class="muted" style="font-size:13px;white-space:pre-wrap">${esc(x.d.note)}</div>` : ""}
      ${x.d.img ? `<div><button class="btn sm" data-pic>🖼 Xem ảnh</button></div>` : ""}</div>`).join("") || '<div class="muted">Không có mục khớp.</div>'; };
  paint();
  root.querySelector("#vQ").oninput = e => paint(e.target.value);
  root.querySelector("#vLock").onclick = () => lock(root, "Đã khoá kho.");
  root.querySelector("#vAdd").onclick = () => form(root, null);
  const pz = root.querySelector("#vPaste"), pin = pz.querySelector("input");
  pz.onclick = e => { if (e.target !== pin) pin.click(); }; pin.onchange = () => { const fl = pin.files[0]; pin.value = ""; if (fl) form(root, null, fl); };
  pz.addEventListener("dragover", e => { e.preventDefault(); pz.style.background = "rgba(200,160,80,.12)"; });
  pz.addEventListener("dragleave", () => pz.style.background = "");
  pz.addEventListener("drop", e => { e.preventDefault(); pz.style.background = ""; const fl = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith("image/")); if (fl) form(root, null, fl); });
  list.onclick = async e => { const row = e.target.closest("[data-v]"); if (!row) return; const it = L.find(x => String(x.id) === row.dataset.v); if (!it) return;
    if (e.target.closest("[data-show]")) { const s = row.querySelector("[data-sec]"); s.textContent = s.textContent.startsWith("•") ? it.d.secret : "••••••••"; }
    const cp = e.target.closest("[data-cp]"); if (cp) { const v = it.d[cp.dataset.cp] || ""; try { await navigator.clipboard.writeText(v); t("Đã chép, 30 giây nữa tự xoá");
      setTimeout(async () => { try { if ((await navigator.clipboard.readText()) === v) await navigator.clipboard.writeText(""); } catch { try { await navigator.clipboard.writeText(""); } catch {} } }, 30e3); } catch { t("Trình duyệt chưa cho chép"); } }
    if (e.target.closest("[data-pic]")) zoom(it.d.img);
    if (e.target.closest("[data-ed]")) form(root, it);
    if (e.target.closest("[data-del]")) { if (!confirm(`Xoá "${it.d.title}" khỏi kho? Xoá là mất luôn.`)) return; const { error } = await sb.from("admin_vault").delete().eq("id", it.id); if (error) return t("Chưa xoá được: " + error.message); await reload(root); } };
}

function form(root, it, file) {
  const f = root.querySelector("#vForm"), d = it?.d || {}, t = root._toast || (() => {});
  f.hidden = false;
  f.innerHTML = `<form class="panel" style="padding:10px;display:grid;gap:6px" autocomplete="off">
    <b>${it ? "Sửa" : "Thêm"} mục</b>
    <div class="g2" style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><label>Tên (vd: Ngân hàng, Gmail, iNET)<input name="title" value="${esc(d.title)}" required></label><label>Nhóm<input name="cat" value="${esc(d.cat)}" placeholder="Tài khoản, Giấy tờ, Thẻ…"></label></div>
    <div class="g2" style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><label>Tên đăng nhập / số<input name="user" value="${esc(d.user)}" autocomplete="off"></label><label>Mật khẩu / mã bí mật<input name="secret" type="password" value="${esc(d.secret)}" autocomplete="new-password"></label></div>
    <label>Trang web<input name="url" value="${esc(d.url)}" placeholder="vd: inet.vn"></label>
    <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap"><label class="btn sm" style="cursor:pointer">📷 Đọc từ ảnh chụp<input type="file" name="pic" accept="image/*" hidden></label><span class="muted" style="font-size:12px" data-ocr>Bấm nút để chọn ảnh, hoặc <b>Ctrl+V dán ảnh chụp</b>, hoặc kéo thả ảnh vào khung này. Ảnh đọc ngay trên máy anh, không gửi đi đâu.</span></div>
    <div data-img>${d.img ? `<img src="${d.img}" style="max-width:180px;max-height:140px;border-radius:6px;cursor:zoom-in" data-zoom> <button class="btn sm" type="button" data-rmimg>Bỏ ảnh</button>` : ""}</div>
    <label>Ghi chú (mã khôi phục, câu hỏi bảo mật…)<textarea name="note" rows="4">${esc(d.note)}</textarea></label>
    <div style="display:flex;gap:6px"><button class="btn primary" type="submit">Lưu (mã hoá)</button><button class="btn" type="button" data-x>Huỷ</button></div></form>`;
  const fm = f.querySelector("form"); let img = d.img || "";
  fm.querySelector("[data-x]").onclick = () => { f.hidden = true; f.innerHTML = ""; root._pic = null; };
  const imgBox = fm.querySelector("[data-img]"), st = fm.querySelector("[data-ocr]");
  const showImg = () => { imgBox.innerHTML = img ? `<img src="${img}" style="max-width:180px;max-height:140px;border-radius:6px;cursor:zoom-in" data-zoom> <button class="btn sm" type="button" data-rmimg>Bỏ ảnh</button>` : ""; };
  imgBox.onclick = e => { if (e.target.closest("[data-rmimg]")) { img = ""; showImg(); } if (e.target.closest("[data-zoom]")) zoom(img); };
  // Dán ảnh (Ctrl+V) hoặc kéo thả ảnh vào khung cũng được
  fm.addEventListener("dragover", e => { e.preventDefault(); fm.style.outline = "2px dashed var(--brass)"; });
  fm.addEventListener("dragleave", () => fm.style.outline = "");
  fm.addEventListener("drop", e => { e.preventDefault(); fm.style.outline = ""; const f0 = [...(e.dataTransfer?.files || [])].find(x => x.type.startsWith("image/")); if (f0) readPic(f0); });
  fm.pic.onchange = () => { const file = fm.pic.files[0]; fm.pic.value = ""; if (file) readPic(file); };
  const readPic = async file => {
    try { img = await shrink(file); showImg(); st.textContent = "⏳ Đang đọc chữ trong ảnh (lần đầu tải bộ đọc ~10 giây)…";
      const text = await ocr(file, p => st.textContent = "⏳ Đang đọc chữ… " + Math.round(p * 100) + "%");
      const g = guess(text);
      for (const k of ["title", "user", "secret", "url"]) if (g[k] && !fm[k].value.trim()) fm[k].value = g[k];
      fm.note.value = [fm.note.value.trim(), text.trim()].filter(Boolean).join("\n");
      st.textContent = "✅ Đã đọc xong: em điền sẵn các ô, anh xem lại rồi bấm Lưu. Chữ đọc được để ở Ghi chú.";
    } catch (x) { st.textContent = "Chưa đọc được ảnh: " + (x.message || x) + ". Ảnh vẫn lưu kèm, anh tự gõ các ô."; } };
  root._pic = readPic; if (file) readPic(file); f.scrollIntoView({ block: "start", behavior: "smooth" });
  fm.onsubmit = async e => { e.preventDefault(); if (!KEY) return lock(root, "Kho đã khoá, mở lại giúp em.");
    const v = Object.fromEntries(["title", "cat", "user", "secret", "url", "note"].map(k => [k, fm[k].value.trim()])); if (img) v.img = img;
    const s = await seal(v);
    const q = it ? sb.from("admin_vault").update({ iv: s.iv, ct: s.ct, updated_at: new Date().toISOString() }).eq("id", it.id) : sb.from("admin_vault").insert({ iv: s.iv, ct: s.ct });
    const { error } = await q; if (error) return t("Chưa lưu được: " + error.message);
    t("🔐 Đã lưu (mã hoá)"); await reload(root); };
}

async function reload(root) {
  const { data, error } = await sb.from("admin_vault").select("id,iv,ct,updated_at").order("id");
  if (error) { root._toast?.("Chưa tải được kho: " + error.message); return; }
  ITEMS = []; for (const r of data || []) { try { ITEMS.push({ id: r.id, d: await open(r), at: r.updated_at }); } catch { ITEMS.push({ id: r.id, d: { title: "⚠ Mục không giải mã được" }, at: r.updated_at }); } }
  ITEMS.sort((a, b) => String(a.d.title).localeCompare(String(b.d.title), "vi"));
  draw(root);
}
export const vaultLock = root => lock(root);

// ---- Ảnh chụp: thu nhỏ (lưu kèm, mã hoá) + đọc chữ NGAY TRÊN MÁY (Tesseract, tiếng Việt + Anh), không gửi ảnh lên AI ----
function shrink(file, max = 1400) { return new Promise((ok, no) => { const u = URL.createObjectURL(file), im = new Image();
  im.onload = () => { const r = Math.min(1, max / Math.max(im.width, im.height)), c = document.createElement("canvas"); c.width = Math.round(im.width * r); c.height = Math.round(im.height * r);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(u); ok(c.toDataURL("image/jpeg", 0.82)); };
  im.onerror = () => no(new Error("ảnh không mở được")); im.src = u; }); }
let TS = null;
function loadTess() { return TS || (TS = new Promise((ok, no) => { if (window.Tesseract) return ok(window.Tesseract);
  const sc = document.createElement("script"); sc.src = "https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js"; sc.onload = () => ok(window.Tesseract); sc.onerror = () => { TS = null; no(new Error("không tải được bộ đọc chữ")); }; document.head.appendChild(sc); })); }
async function ocr(file, prog) { const T = await loadTess();
  const w = await T.createWorker(["vie", "eng"], 1, { logger: m => m.status === "recognizing text" && prog?.(m.progress) });
  try { const { data } = await w.recognize(file); return String(data.text || "").replace(/\n{3,}/g, "\n\n"); } finally { await w.terminate(); } }
function guess(t) { const L = String(t).split("\n").map(x => x.trim()).filter(Boolean), g = {};
  const pick = re => { for (const x of L) { const m = x.match(re); if (m && m[1]?.trim()) return m[1].trim(); } return ""; };
  g.user = pick(/(?:tên đăng nhập|tai khoan|tài khoản|username|user|login|email|số tài khoản|stk|sđt|số điện thoại)\s*[:：]\s*(.+)/i)
    || (String(t).match(/[\w.+-]+@[\w-]+\.[\w.]+/) || [])[0] || "";
  g.secret = pick(/(?:mật khẩu|mat khau|password|pass|mã pin|pin|mã bảo mật)\s*[:：]\s*(.+)/i);
  g.url = (String(t).match(/\b(?:https?:\/\/)?(?:[\w-]+\.)+(?:com|vn|net|org|io|me)(?:\/\S*)?/i) || [])[0] || "";
  g.title = g.url ? g.url.replace(/^https?:\/\//, "").split("/")[0] : (L[0] || "").slice(0, 60);
  return g; }
function zoom(src) { if (!src) return; const d = document.createElement("div");
  d.style.cssText = "position:fixed;inset:0;background:#000d;z-index:9999;display:grid;place-items:center;cursor:zoom-out";
  d.innerHTML = `<img src="${src}" style="max-width:95vw;max-height:95vh">`; d.onclick = () => d.remove(); document.body.appendChild(d); }
