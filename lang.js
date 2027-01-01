/* Chọn ngôn ngữ (anh dặn 13/12): khách / chủ nhà chọn tiếng phổ biến, web tự dịch bằng Google Dịch.
   Chọn xong lưu cookie googtrans nên các trang khác của web cũng giữ ngôn ngữ đó. Tiếng Việt = trang gốc. */
const LANGS = [["vi", "🇻🇳 Tiếng Việt"], ["en", "🇬🇧 English"], ["zh-CN", "🇨🇳 中文"], ["ko", "🇰🇷 한국어"], ["ja", "🇯🇵 日本語"], ["ru", "🇷🇺 Русский"], ["fr", "🇫🇷 Français"], ["th", "🇹🇭 ภาษาไทย"]];
const cur = () => { const m = document.cookie.match(/(?:^|;\s*)googtrans=\/vi\/([^;]+)/); return m ? decodeURIComponent(m[1]) : "vi"; };
const setCookie = v => { const host = location.hostname, base = host.split(".").slice(-2).join(".");
  for (const d of ["", host, "." + base]) document.cookie = `googtrans=${v}; path=/${d ? "; domain=" + d : ""}${v ? "" : "; expires=Thu, 01 Jan 1970 00:00:00 GMT"}`; };
async function pick(code, save = true){
  try { localStorage.setItem("q9Lang", code); } catch {}
  if (code === "vi") setCookie(""); else setCookie("/vi/" + code);
  // 24/12 spec mục 4: đã đăng nhập thì lưu ngôn ngữ vào tài khoản, máy khác đăng nhập tự theo
  if (save && window.q9LangSave) { try { await Promise.race([window.q9LangSave(code), new Promise(r => setTimeout(r, 2500))]); } catch {} }
  // 25/12 anh dặn đổi ngôn ngữ "cho mượt": đổi tại chỗ, không tải lại trang (về tiếng Việt thì tải lại cho sạch bản dịch)
  if (code !== "vi") { const c = await gt(); if (c) { c.value = code; c.dispatchEvent(new Event("change")); guard(); return; } }
  location.reload();
}
let GTP = null;
function gt() {   // nạp Google Dịch 1 lần, trả về ô chọn tiếng ẩn của Google
  if (GTP) return GTP;
  GTP = new Promise(ok => {
    if (!document.getElementById("q9GT")) document.body.insertAdjacentHTML("beforeend", '<div id="q9GT"></div>');
    window.q9GTInit = () => { try { new google.translate.TranslateElement({ pageLanguage: "vi", autoDisplay: false }, "q9GT"); } catch {} };
    if (!document.querySelector("script[src*='translate_a/element.js']")) { const s = document.createElement("script"); s.src = "https://translate.google.com/translate_a/element.js?cb=q9GTInit"; s.async = true; document.body.appendChild(s); }
    let n = 0; const t = setInterval(() => { const c = document.querySelector("#q9GT select.goog-te-combo"); if (c || ++n > 40) { clearInterval(t); ok(c || null); } }, 200);
  });
  return GTP;
}
/* Không dịch mã căn, mã tin MT, SĐT, ô nhập: đánh dấu notranslate (cả nội dung tải sau: danh sách căn, chi tiết, trợ lý) */
const KEEP = /^\s*(?:[A-Z]{1,3}\d{0,2}(?:\.\d{1,4}){1,3}|MT\s?\d{1,6}|(?:\+?84|0)[\d .]{8,12}|[A-Z]{1,3}\d{5,8}|\d+(?:[.,]\d+)?\s?tr\s?\d*|\d+(?:[.,]\d+)?\s?m²?)\s*$/i;
let GQ = 0;
function guard() {
  if (GQ) return; GQ = requestAnimationFrame(() => { GQ = 0;
    document.querySelectorAll("b,strong,span,a,td,code,small,i,em,.code,[data-code]").forEach(e => { if (!e.classList.contains("notranslate") && e.childElementCount === 0 && KEEP.test(e.textContent || "")) e.classList.add("notranslate"); });
    document.querySelectorAll("input,textarea,[contenteditable=true]").forEach(e => e.classList.add("notranslate")); });
}
// Trang khách vẽ lại cả trang mỗi lần đổi mục, Google không tự dịch phần mới: chuyển qua tiếng khác rồi về lại thì Google dịch lại từ đầu
let RE = 0;
const again = () => { if (cur() === "vi" || !GTP) return; clearTimeout(RE); RE = setTimeout(async () => { const c = await gt(), v = cur(); if (!c || v === "vi") return; const f = x => { c.value = x; c.dispatchEvent(new Event("change")); }; f(v === "fr" ? "en" : "fr"); setTimeout(() => { f(v); guard(); }, 200); }, 250); };
window.q9Lang = { cur, set: code => pick(code, false), again };
setTimeout(() => dispatchEvent(new Event("q9lang-ready")), 0);
const lang = cur();
document.head.insertAdjacentHTML("beforeend", `<style id="q9LangCss">
.q9-lang{font:600 13px/1 system-ui,sans-serif;height:32px;padding:0 6px;border-radius:6px;border:1px solid var(--line,#d0d5dd);background:var(--panel,#fff);color:var(--text,#1d2939);cursor:pointer;max-width:130px}
@media(max-width:760px){.q9-lang{max-width:84px;padding:0 2px}}
.dd-menu [data-lang-host] .q9-lang{max-width:none;width:100%}
.q9-lang.fix{position:fixed;right:12px;bottom:12px;z-index:8000;box-shadow:0 4px 14px rgba(0,0,0,.35)}
iframe.skiptranslate,.goog-te-banner-frame,#goog-gt-tt,.goog-te-balloon-frame,.VIpgJd-ZVi9od-ORHb-OEVmcd,.VIpgJd-ZVi9od-aZ2wEe-wOHMyf{display:none!important}
body{top:0!important}.goog-text-highlight{background:none!important;box-shadow:none!important}#q9GT{display:none}</style>`);
const sel = document.createElement("select");
sel.className = "q9-lang notranslate"; sel.setAttribute("translate", "no"); sel.setAttribute("aria-label", "Ngôn ngữ / Language");
sel.innerHTML = LANGS.map(([c, n]) => `<option value="${c}"${c === lang ? " selected" : ""}>${n}</option>`).join("");
sel.addEventListener("change", () => pick(sel.value));
const mount = () => {
  const host = document.querySelector("[data-lang-host]") || document.querySelector("header");
  if (host) { host.appendChild(sel); } else { sel.classList.add("fix"); document.body.appendChild(sel); }
  if (lang !== "vi") { guard(); new MutationObserver(guard).observe(document.body, { childList: true, subtree: true }); gt(); }
};
document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", mount) : mount();
