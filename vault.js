// 🔐 Kho riêng của Admin (17/12/2026 anh dặn: "chỉ Admin thấy, bảo mật cao, lưu thông tin tài khoản cá nhân").
// MÃ HOÁ NGAY TRÊN MÁY ANH (AES-GCM 256, khoá sinh từ MẬT KHẨU KHO bằng PBKDF2 600.000 vòng).
// Máy chủ (Supabase) chỉ giữ chuỗi đã mã hoá: kể cả người có quyền vào cơ sở dữ liệu, trợ lý AI hay Claude cũng KHÔNG đọc được.
// Mật khẩu kho không lưu ở đâu cả: quên là mất hết dữ liệu trong kho.
import { sb } from "./supa.js?v=20261217j";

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
    <div id="vForm" hidden></div>
    <div id="vList" style="display:grid;gap:8px">${L.length ? "" : '<div class="muted">Kho trống. Bấm "+ Thêm".</div>'}</div></div>`;
  const list = root.querySelector("#vList");
  const paint = q => { const k = String(q || "").toLowerCase();
    list.innerHTML = L.filter(x => !k || [x.d.title, x.d.user, x.d.note, x.d.cat].join(" ").toLowerCase().includes(k)).map(x => `<div class="panel" data-v="${x.id}" style="padding:10px;display:grid;gap:4px">
      <div style="display:flex;gap:8px;align-items:center"><b>${esc(x.d.title || "(không tên)")}</b>${x.d.cat ? `<span class="muted" style="font-size:12px">${esc(x.d.cat)}</span>` : ""}<span style="margin-left:auto;display:flex;gap:4px"><button class="btn sm" data-ed>✏️</button><button class="btn sm" data-del>🗑</button></span></div>
      ${x.d.user ? `<div style="font-size:13px">👤 ${esc(x.d.user)} <button class="btn sm" data-cp="user">📋</button></div>` : ""}
      ${x.d.secret ? `<div style="font-size:13px">🔑 <span data-sec>••••••••</span> <button class="btn sm" data-show>👁</button> <button class="btn sm" data-cp="secret">📋</button></div>` : ""}
      ${x.d.url ? `<div style="font-size:13px">🌐 ${esc(x.d.url)}</div>` : ""}
      ${x.d.note ? `<div class="muted" style="font-size:13px;white-space:pre-wrap">${esc(x.d.note)}</div>` : ""}</div>`).join("") || '<div class="muted">Không có mục khớp.</div>'; };
  paint();
  root.querySelector("#vQ").oninput = e => paint(e.target.value);
  root.querySelector("#vLock").onclick = () => lock(root, "Đã khoá kho.");
  root.querySelector("#vAdd").onclick = () => form(root, null);
  list.onclick = async e => { const row = e.target.closest("[data-v]"); if (!row) return; const it = L.find(x => String(x.id) === row.dataset.v); if (!it) return;
    if (e.target.closest("[data-show]")) { const s = row.querySelector("[data-sec]"); s.textContent = s.textContent.startsWith("•") ? it.d.secret : "••••••••"; }
    const cp = e.target.closest("[data-cp]"); if (cp) { const v = it.d[cp.dataset.cp] || ""; try { await navigator.clipboard.writeText(v); t("Đã chép, 30 giây nữa tự xoá");
      setTimeout(async () => { try { if ((await navigator.clipboard.readText()) === v) await navigator.clipboard.writeText(""); } catch { try { await navigator.clipboard.writeText(""); } catch {} } }, 30e3); } catch { t("Trình duyệt chưa cho chép"); } }
    if (e.target.closest("[data-ed]")) form(root, it);
    if (e.target.closest("[data-del]")) { if (!confirm(`Xoá "${it.d.title}" khỏi kho? Xoá là mất luôn.`)) return; const { error } = await sb.from("admin_vault").delete().eq("id", it.id); if (error) return t("Chưa xoá được: " + error.message); await reload(root); } };
}

function form(root, it) {
  const f = root.querySelector("#vForm"), d = it?.d || {}, t = root._toast || (() => {});
  f.hidden = false;
  f.innerHTML = `<form class="panel" style="padding:10px;display:grid;gap:6px" autocomplete="off">
    <b>${it ? "Sửa" : "Thêm"} mục</b>
    <div class="g2" style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><label>Tên (vd: Ngân hàng, Gmail, iNET)<input name="title" value="${esc(d.title)}" required></label><label>Nhóm<input name="cat" value="${esc(d.cat)}" placeholder="Tài khoản, Giấy tờ, Thẻ…"></label></div>
    <div class="g2" style="display:grid;grid-template-columns:1fr 1fr;gap:6px"><label>Tên đăng nhập / số<input name="user" value="${esc(d.user)}" autocomplete="off"></label><label>Mật khẩu / mã bí mật<input name="secret" type="password" value="${esc(d.secret)}" autocomplete="new-password"></label></div>
    <label>Trang web<input name="url" value="${esc(d.url)}" placeholder="vd: inet.vn"></label>
    <label>Ghi chú (mã khôi phục, câu hỏi bảo mật…)<textarea name="note" rows="3">${esc(d.note)}</textarea></label>
    <div style="display:flex;gap:6px"><button class="btn primary" type="submit">Lưu (mã hoá)</button><button class="btn" type="button" data-x>Huỷ</button></div></form>`;
  const fm = f.querySelector("form");
  fm.querySelector("[data-x]").onclick = () => { f.hidden = true; f.innerHTML = ""; };
  fm.onsubmit = async e => { e.preventDefault(); if (!KEY) return lock(root, "Kho đã khoá, mở lại giúp em.");
    const v = Object.fromEntries(["title", "cat", "user", "secret", "url", "note"].map(k => [k, fm[k].value.trim()]));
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
