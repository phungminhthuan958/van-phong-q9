// Khung xem ảnh dùng chung cho trang khách và trang quản lý: thấy trọn tấm ảnh, tự chuyển, nút qua lại hai bên
const CSS = `#xa{position:fixed;inset:0;width:100vw;height:100vh;height:100dvh;max-width:none;max-height:none;margin:0;padding:0;border:0;border-radius:0!important;background:#101214;color:#fff;overflow:hidden}
#xa[open]{display:block}#xa::backdrop{background:#101214}
#xa img{position:absolute;left:0;top:calc(64px + env(safe-area-inset-top));width:100%;height:calc(100% - 128px - env(safe-area-inset-top) - env(safe-area-inset-bottom));max-width:none;max-height:none;object-fit:contain;background:none;border-radius:0;opacity:1;transition:opacity .3s;touch-action:pan-y pinch-zoom;user-select:none;-webkit-user-select:none}
#xa img.mo0{opacity:0}
#xa .xt,#xa .xd{position:absolute;left:0;right:0;height:64px;display:flex;align-items:center;justify-content:space-between;padding:0 16px;font-size:16px;z-index:2}
#xa .xt{top:env(safe-area-inset-top)}#xa .xd{bottom:env(safe-area-inset-bottom);justify-content:center}
#xa button{font:inherit;font-weight:600;color:#fff;background:#101214b3;border:1px solid #ffffff73;border-radius:10px;min-height:44px;padding:0 18px;margin:0;cursor:pointer}
#xa button:focus-visible{outline:3px solid #fff;outline-offset:2px}
#xa .xl{position:absolute;top:50%;transform:translateY(-50%);width:48px;height:64px;padding:0;z-index:2;display:grid;place-items:center}
#xa .xl:before{content:"";width:13px;height:13px;border:solid #fff;border-width:3px 0 0 3px;transform:translateX(3px) rotate(-45deg)}#xa .xl.sau:before{transform:translateX(-3px) rotate(135deg)}
#xa .tr{left:10px}#xa .sau{right:10px}#xa.mot .xl,#xa.mot .xd{display:none}
@media(min-width:900px){#xa .tr{left:24px}#xa .sau{right:24px}#xa .xl{width:56px;height:76px}}
@media(max-height:480px){#xa .xt,#xa .xd{height:52px}#xa img{top:0;height:100%}}
@media(prefers-reduced-motion:reduce){#xa img{transition:none}}`;
let d, L = [], i = 0, chay = true, hen = 0, lan = 0;
const $ = s => d.querySelector(s), DOI = 4000;
const henLai = () => { clearTimeout(hen); if (chay && L.length > 1 && d.open) hen = setTimeout(() => document.hidden ? henLai() : toi(1), DOI); };
// Tải xong tấm mới rồi mới đổi, mạng chậm không bị màn đen
const toi = b => { i = (i + b + L.length) % L.length; ve(); };
const ve = () => {
  clearTimeout(hen); const n = ++lan, im = $("img"), t = new Image();
  $("span").textContent = `Ảnh ${i + 1} trên ${L.length}`;
  const xong = () => { if (n !== lan || !d.open) return; im.classList.add("mo0"); setTimeout(() => { if (n !== lan) return; im.src = L[i]; im.alt = `Ảnh ${i + 1} của căn hộ`; im.classList.remove("mo0"); henLai(); if (L.length > 1) new Image().src = L[(i + 1) % L.length]; }, im.getAttribute("src") ? 180 : 0); };
  t.onload = t.onerror = xong; t.src = L[i];
};
const nutChay = () => { $(".xc").textContent = chay ? "Dừng tự chuyển" : "Tự chuyển ảnh"; };
const dung = () => {
  document.head.append(Object.assign(document.createElement("style"), { textContent: CSS }));
  d = document.createElement("dialog"); d.id = "xa"; d.setAttribute("aria-label", "Xem ảnh căn hộ");
  d.innerHTML = `<div class="xt"><span></span><button type="button" class="xx">Đóng</button></div><img alt=""><button type="button" class="xl tr" aria-label="Ảnh trước"></button><button type="button" class="xl sau" aria-label="Ảnh sau"></button><div class="xd"><button type="button" class="xc"></button></div>`;
  document.body.append(d);
  d.addEventListener("click", e => { e.stopPropagation(); const b = e.target.closest("button"); if (!b) return; if (b.matches(".xx")) d.close(); else if (b.matches(".xc")) { chay = !chay; nutChay(); henLai(); } else toi(b.matches(".sau") ? 1 : -1); });
  d.addEventListener("keydown", e => { e.stopPropagation(); if (L.length > 1 && /^Arrow(Left|Right)$/.test(e.key)) toi(e.key === "ArrowLeft" ? -1 : 1); });
  let x = null, y = 0;
  d.addEventListener("touchstart", e => { x = e.touches.length === 1 && !e.target.closest("button") ? e.touches[0].clientX : null; y = e.touches[0].clientY; }, { passive: true });
  d.addEventListener("touchend", e => { if (x === null || L.length < 2 || (window.visualViewport?.scale || 1) > 1.05) return; const t = e.changedTouches[0], dx = t.clientX - x; if (Math.abs(dx) > 45 && Math.abs(dx) > Math.abs(t.clientY - y)) toi(dx < 0 ? 1 : -1); x = null; }, { passive: true });
  d.addEventListener("close", () => { clearTimeout(hen); lan++; $("img").removeAttribute("src"); });
  addEventListener("hashchange", () => d.open && d.close());
};
export const xemAnh = (l, tu = 0) => { if (!l?.length) return; if (!d) dung(); L = [...l]; i = Math.min(Math.max(+tu || 0, 0), L.length - 1); chay = true; d.classList.toggle("mot", L.length < 2); nutChay(); if (!d.open) d.showModal(); ve(); };
