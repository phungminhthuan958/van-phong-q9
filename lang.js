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
  location.reload();
}
window.q9Lang = { cur, set: code => pick(code, false) };
const lang = cur();
document.head.insertAdjacentHTML("beforeend", `<style id="q9LangCss">
.q9-lang{font:600 13px/1 system-ui,sans-serif;height:32px;padding:0 6px;border-radius:6px;border:1px solid var(--line,#d0d5dd);background:var(--panel,#fff);color:var(--text,#1d2939);cursor:pointer;max-width:130px}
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
  if (lang !== "vi") {
    document.body.insertAdjacentHTML("beforeend", '<div id="q9GT"></div>');
    window.q9GTInit = () => { try { new google.translate.TranslateElement({ pageLanguage: "vi", autoDisplay: false }, "q9GT"); } catch {} };
    const s = document.createElement("script"); s.src = "https://translate.google.com/translate_a/element.js?cb=q9GTInit"; s.async = true; document.body.appendChild(s);
  }
};
document.readyState === "loading" ? document.addEventListener("DOMContentLoaded", mount) : mount();
