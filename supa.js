// Kết nối Supabase + kiểm tra đăng nhập dùng chung cho các trang.
import { SUPABASE_URL, SUPABASE_ANON_KEY } from "./config.js";

export const configured = !!(SUPABASE_URL && SUPABASE_ANON_KEY);
export const sb = configured ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY) : null;
// 31/12 soát lần 3: một chỗ chung che thông tin riêng (mật khẩu, STK, CCCD) trước MỌI lần gọi ai-hoi. sb.functions là getter tạo mới mỗi lần → giữ 1 bản cố định.
if (sb) { try { const FC = sb.functions, inv = FC.invoke.bind(FC); FC.invoke = (fn, o = {}) => fn === "ai-hoi" && o?.body && typeof sb.__che === "function" ? inv(fn, { ...o, body: sb.__che(o.body) }) : inv(fn, o); Object.defineProperty(sb, "functions", { get: () => FC, configurable: true }); } catch {} }

// Mỗi ngày (giờ Việt Nam) chỉ cần đăng nhập một lần. Sang ngày mới thì phải đăng nhập lại.
const LOGIN_DAY_KEY = "q9LoginDay";
const vnToday = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
export function markLoginToday() { try { localStorage.setItem(LOGIN_DAY_KEY, vnToday()); } catch {} }
function loggedInToday() { try { return localStorage.getItem(LOGIN_DAY_KEY) === vnToday(); } catch { return true; } }
// "Ghi nhớ máy này": máy làm việc của Admin / nhân viên phòng ban (kể cả trình duyệt chạy lịch tự động)
// không phải đăng nhập lại mỗi ngày. Khách, CTV, chủ nhà vẫn đăng nhập mỗi ngày.
const KEEP_KEY = "q9KeepLogin";
export function setKeepLogin(on) { try { on ? localStorage.setItem(KEEP_KEY, "1") : localStorage.removeItem(KEEP_KEY); } catch {} }
function keepLogin() { try { return localStorage.getItem(KEEP_KEY) === "1"; } catch { return false; } }
const isStaff = p => p && (p.role === "admin" || p.kind === "nhanvien");

// Ghi nhớ sales đã gửi link (?s=...) để khi khách đăng ký thì gắn với sales đó
try { const s = new URLSearchParams(location.search).get("s"); if (s && /^[0-9a-f-]{36}$/i.test(s)) localStorage.setItem("q9SalesRef", s); } catch {}
export function salesRefFromLink() { try { return localStorage.getItem("q9SalesRef") || ""; } catch { return ""; } }

export async function currentProfile() {
  if (!sb) return null;
  // Link trong email (xác nhận / đặt lại mật khẩu) cũng tính là một lần đăng nhập
  if (/access_token|type=recovery|type=signup/.test(location.hash)) markLoginToday();
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return null;
  const today = loggedInToday();
  if (!today && !keepLogin()) { await sb.auth.signOut({ scope: "local" }); return null; }
  const { data, error } = await sb.from("profiles").select("*").eq("id", session.user.id).single();
  if (error) { console.error(error); if (!today) { await sb.auth.signOut({ scope: "local" }); return null; } return { id: session.user.id, email: session.user.email, status: "pending" }; }
  if (!today) { if (!isStaff(data)) { setKeepLogin(false); await sb.auth.signOut({ scope: "local" }); return null; } markLoginToday(); }
  return data;
}

// Trang cần đăng nhập: chưa đăng nhập hoặc chưa được duyệt thì chuyển về trang đăng nhập.
// Khi chưa nối Supabase (đang chạy thử) thì cho xem với dữ liệu mẫu.
export async function requireApproved(guest = "") {   // guest: trang cho người chưa đăng nhập (18/12 anh dặn: vào mtgroupq9.com thì hiện trang căn hộ, không hiện trang đăng nhập)
  if (!configured) return { demo: true, full_name: "Chế độ xem thử", kind: "nhanvien", role: "admin", status: "approved" };
  const p = await currentProfile();
  if (!p && guest && !location.hash) { location.replace(guest); return new Promise(() => {}); }
  if (!p || p.status !== "approved") { try { if (location.hash) sessionStorage.setItem("afterLogin", (location.pathname.split("/").pop() || "index.html") + location.hash); } catch {} location.replace("login.html"); return new Promise(() => {}); }
  if (p.kind === "chunha") p.kind = "khach";
  syncLang(p);   // 13/12 anh gộp Chủ nhà vào Khách hàng: 1 loại tài khoản "Khách / Chủ nhà"
  const as = viewAs();
  if (p.role === "admin" && AS_KINDS[as]) { guardViewAs(as); return { ...p, kind: as, role: "member", sales_ref: "", view_as: as }; }
  return p;
}

/* 13/12 (anh dặn): Admin "Xem như" Sales / CTV / Khách / Chủ nhà để kiểm giao diện từng loại tài khoản.
   Dữ liệu thật nhưng CHỈ XEM: mọi thao tác ghi (lưu, sửa, xoá, tải ảnh) bị chặn trong tab đó. Thoát là về Admin. */
export const AS_KINDS = { sales: "Sales", ctv: "CTV" };
export function viewAs() { try { return sessionStorage.getItem("q9As") || ""; } catch { return ""; } }
export function startViewAs(k) { try { sessionStorage.setItem("q9As", k); } catch {} location.href = (k === "khach" || k === "chunha") ? "index.html" : "app.html"; }
export function stopViewAs() { try { sessionStorage.removeItem("q9As"); } catch {} location.href = "app.html"; }
const READ_RPC = new Set(["units_for_ctv", "own_units", "my_referrals", "sales_last_work", "owner_units", "my_level", "follow_list", "deals_list", "ctv_scores", "status_feed", "ref_rewards", "idle_list", "stack_info", "public_unit"]);
const SILENT_RPC = new Set(["log_visit", "demote_idle_sales", "release_holds", "client_need_seen"]);
function guardViewAs(k) {
  const msg = { message: "Đang xem như " + AS_KINDS[k] + ": chỉ xem, không lưu thay đổi" };
  const flash = () => { const b = document.getElementById("q9AsBar"); if (b) { b.classList.remove("hit"); void b.offsetWidth; b.classList.add("hit"); } };
  const blocked = (silent) => { if (!silent) flash(); const r = { data: null, error: silent ? null : msg }; const px = new Proxy(function () {}, { get: (_, key) => key === "then" ? (a, b) => Promise.resolve(r).then(a, b) : () => px, apply: () => px }); return px; };
  const rpc = sb.rpc.bind(sb); sb.rpc = (n, a, o) => READ_RPC.has(n) ? rpc(n, a, o) : blocked(SILENT_RPC.has(n));
  const from = sb.from.bind(sb); sb.from = t => { const q = from(t); for (const m of ["insert", "update", "upsert", "delete"]) q[m] = () => blocked(false); return q; };
  const st = sb.storage.from.bind(sb.storage); sb.storage.from = b => { const q = st(b); for (const m of ["upload", "remove", "update", "move"]) q[m] = async () => (flash(), { data: null, error: msg }); return q; };
  const bar = () => { if (document.getElementById("q9AsBar")) return;
    document.head.insertAdjacentHTML("beforeend", `<style>#q9AsBar{position:fixed;left:50%;bottom:12px;transform:translateX(-50%);z-index:9500;display:flex;gap:10px;align-items:center;background:#7a3fd0;color:#fff;border-radius:22px;padding:7px 8px 7px 14px;font:600 13.5px/1.2 system-ui,sans-serif;box-shadow:0 6px 20px rgba(0,0,0,.4);max-width:calc(100vw - 24px)}#q9AsBar button{border:0;border-radius:16px;padding:6px 12px;font:600 13px system-ui;cursor:pointer;background:#fff;color:#4b1f8f}#q9AsBar select{border:0!important;border-radius:14px!important;padding:5px 22px 5px 8px!important;font:600 13px system-ui!important;width:auto!important;min-width:84px;height:auto!important;color:#1d2939!important;background-color:#fff!important;flex:0 0 auto}#q9AsBar span{white-space:nowrap}#q9AsBar.hit{animation:q9hit .6s 2}@keyframes q9hit{50%{background:#d03f6e}}</style>`);
    const d = document.createElement("div"); d.id = "q9AsBar"; d.setAttribute("role", "status");
    d.innerHTML = `<span>👁 Xem như</span><select aria-label="Đổi loại tài khoản">${Object.entries(AS_KINDS).map(([v, n]) => `<option value="${v}"${v === k ? " selected" : ""}>${n}</option>`).join("")}</select><span style="font-weight:400;opacity:.85">chỉ xem</span><button type="button">Thoát</button>`;
    d.querySelector("select").onchange = e => startViewAs(e.target.value); d.querySelector("button").onclick = stopViewAs; document.body.appendChild(d); };
  if (document.body) bar(); else addEventListener("DOMContentLoaded", bar);
}

export async function loadUnits(hideCode = false) {
  if (!sb) return null;
  // Cộng tác viên đọc qua hàm units_for_ctv: mã căn thật được thay bằng mã ẩn
  const { data, error } = hideCode ? await sb.rpc("units_for_ctv") : await sb.from("units").select("*").order("price");
  if (error) { console.error(error); return null; }
  return data.map(r => ({ ...r, area: +r.area, price: +r.price }));
}

export async function signOut() { try { localStorage.removeItem(LOGIN_DAY_KEY); localStorage.removeItem(KEEP_KEY); } catch {} if (sb) await sb.auth.signOut({ scope: "local" }); location.replace("login.html"); }

// ====== Thông báo "đã có nguồn hàng mới" ======
// Hiện thông báo mới nhất trong ngày (Admin gửi, hoặc lượt nhập hàng buổi sáng tự gửi).
// Nếu hôm nay chưa có thông báo nhưng có căn mới thì tự báo số căn mới.
const vnDay = d => new Date(d).toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });
function noticeBanner(text, key, onOpen) {
  try { if (localStorage.getItem("q9NoticeSeen") === key) return; } catch {}
  document.querySelector("#q9Notice")?.remove();
  const el = document.createElement("div"); el.id = "q9Notice"; el.setAttribute("role", "status");
  el.style.cssText = "position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:9999;max-width:min(560px,calc(100vw - 24px));width:max-content;background:#1b2b31;color:#e8efe9;border:1px solid #d6a75c;border-radius:12px;padding:10px 12px;box-shadow:0 8px 30px rgba(0,0,0,.45);display:flex;gap:10px;align-items:flex-start;font-size:14px;line-height:1.45";
  const t = document.createElement("div"); t.style.cssText = "flex:1;white-space:pre-wrap"; t.textContent = text;
  const acts = document.createElement("div"); acts.style.cssText = "display:flex;gap:6px;flex:none";
  const mk = (label, primary) => { const b = document.createElement("button"); b.type = "button"; b.textContent = label;
    b.style.cssText = `font:inherit;font-size:13px;border-radius:8px;padding:5px 10px;cursor:pointer;border:1px solid #d6a75c;${primary ? "background:#d6a75c;color:#13242b;font-weight:600" : "background:none;color:#e8efe9"}`; return b; };
  const close = () => { try { localStorage.setItem("q9NoticeSeen", key); } catch {} el.remove(); };
  if (onOpen) { const o = mk("Xem hàng", true); o.onclick = () => { close(); onOpen(); }; acts.append(o); }
  const x = mk("Đóng", false); x.onclick = close; acts.append(x);
  el.append(t, acts); document.body.append(el);
}
export async function initNotices(units, onOpen) {
  if (!sb) return;
  const today = vnToday();
  const { data } = await sb.from("notices").select("*").order("created_at", { ascending: false }).limit(1);
  const n = data?.[0];
  if (n && vnDay(n.created_at) === today) noticeBanner(n.body, "n" + n.id, onOpen);
  // 18/12 anh dặn: bỏ thông báo tự động "Hôm nay đã có N căn mới… Xem hàng"
  sb.channel("notices-live").on("postgres_changes", { event: "INSERT", schema: "public", table: "notices" }, p => noticeBanner(p.new.body, "n" + p.new.id, onOpen)).subscribe();
}
export async function sendNotice(body, newCount) {
  if (!sb) return { error: { message: "Chế độ xem thử" } };
  return sb.from("notices").insert({ body, new_count: newCount ?? null });
}

/* 24/12 spec mục 4: ngôn ngữ theo tài khoản (profiles.lang). Đăng nhập máy khác → tự áp; chọn ở máy này → lưu lên tài khoản. */
function syncLang(p) {
  try {
    window.q9LangSave = code => sb.rpc("set_my_lang", { p_lang: code });
    if (!window.q9Lang) { if (!syncLang.w) { syncLang.w = 1; const f = () => window.q9Lang && syncLang(p); addEventListener("load", f, { once: true }); addEventListener("q9lang-ready", f, { once: true }); } return; }   // app.html không có ô chọn ngôn ngữ
    const c = window.q9Lang.cur();
    if (p.lang && p.lang !== c) { if (sessionStorage.getItem("q9LangSync") !== p.lang) { sessionStorage.setItem("q9LangSync", p.lang); window.q9Lang.set(p.lang); } }
    else if (!p.lang && c !== "vi") window.q9LangSave(c);
  } catch {}
}
