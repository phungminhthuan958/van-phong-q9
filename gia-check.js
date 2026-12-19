// 19/12/2026 anh dặn: Zalo nhập hàng phải ĐÚNG căn, ĐÚNG giá, ĐÚNG vay (hay nhầm giá với số tiền vay/dư nợ).
// Kiểm lại kết quả trợ lý đọc bằng chính chữ trong tin: giá phải có trong tin, KHÔNG nằm cạnh chữ vay/dư nợ/cọc/phí/nội thất.
const BADW = /(vay|dư\s*nợ|du\s*no|nợ|tất\s*toán|tat\s*toan|thanh\s*toán|đã\s*tt|cọc|coc|phí|phi\b|nội\s*thất|noi\s*that|\bnt\b|thuế|hoa\s*hồng|thưởng|chênh|lỗ|ngân\s*hàng|bank|tech|vcb|\bmb\b|acb|tpb|vib|bidv|vietin|agri|shb|public|ocb|msb|scb)/gi;
const PRICEW = /(giá|gia\b|bán|ban\b|thuê|thue|chốt|chot|hạ|giảm|tăng|update|->|→|=>)/gi;
const lastAt = (re, s) => { let i = -1; for (const m of s.matchAll(re)) i = m.index; return i; };
// Số tiền này có đang đứng sau chữ vay/dư nợ/cọc/phí… (gần hơn chữ "giá") không
const nearBad = before => { const b = before.slice(-30); const ib = lastAt(BADW, b); return ib >= 0 && ib > lastAt(PRICEW, b); };

// Mọi số tiền trong tin, kèm đoạn chữ đứng trước nó
export function moneyIn(text, deal) {
  const t = String(text || "").replace(/\u00a0/g, " ");
  const out = [];
  const push = (v, i) => { if (v > 0) out.push({ v: Math.round(v * 1000) / 1000, before: t.slice(Math.max(0, i - 40), i) }); };
  // 3 tỷ 950 · 2ty68 · 3,45 tỷ · 2.58 tỷ · 4tỷ6 · 3t2
  for (const m of t.matchAll(/(\d+(?:[.,]\d+)?)\s*(tỷ|tỉ|ty|ti|t)(?![a-zà-ỹ])\s*(\d{1,3})?/gi)) {
    let v = parseFloat(m[1].replace(",", "."));
    const after = t.slice(m.index + m[0].length, m.index + m[0].length + 8);
    if (m[3] && !/[.,]/.test(m[1]) && !/^\s*(m²|m2|m\s|tr|triệu|%|pn|wc)/i.test(after)) v += parseFloat("0." + m[3]);
    if (/^t$/i.test(m[2]) && deal === "thue") continue;
    push(v, m.index);
  }
  // 7tr5 · 7,2 triệu · 12tr3 · 2680tr (bán = 2,68 tỷ) · 9 củ
  for (const m of t.matchAll(/(\d+(?:[.,]\d+)?)\s*(tr|triệu|trieu|củ|cu)(?![a-zà-ỹ])\s*(\d{1,3})?/gi)) {
    let v = parseFloat(m[1].replace(",", "."));
    if (m[3] && !/[.,]/.test(m[1])) v += parseFloat("0." + m[3]);
    push(deal === "ban" ? v / 1000 : v, m.index);
  }
  // 7.000.000 · 7,500,000 (thuê)
  for (const m of t.matchAll(/(\d{1,3}(?:[.,]\d{3}){2,3})(?!\d)/g)) {
    const v = parseInt(m[1].replace(/[.,]/g, ""), 10);
    push(deal === "ban" ? v / 1e9 : v / 1e6, m.index);
  }
  // "Giá bán: 2,58" không ghi đơn vị
  for (const m of t.matchAll(/(giá[^\n:]{0,20}[:\s])\s*(\d+(?:[.,]\d+)?)(?![.,]?\d)(?!\s*(?:tỷ|tỉ|ty|tr|triệu|m|%|pn|wc))/gi)) {
    let v = parseFloat(m[2].replace(",", "."));
    if (deal === "ban" && v >= 300 && v < 40000) v /= 1000; // "Update giá 2350" = 2,35 tỷ
    if (deal === "thue" && v >= 1000 && v < 200000) v /= 1000; // "giá 7500" = 7,5 triệu
    push(v, m.index + m[1].length);
  }
  return out;
}

// Giá trợ lý đọc có thật trong tin không, và có phải đang lấy nhầm số tiền vay/dư nợ/cọc/phí không
export function checkPrice(text, price, deal) {
  const p = +price; if (!p) return { ok: false, why: "không có giá" };
  const all = moneyIn(text, deal);
  const hit = all.filter(c => Math.abs(c.v - p) < (deal === "ban" ? 0.006 : 0.06));
  if (!hit.length) return { ok: false, why: `giá ${p} không thấy trong tin` };
  const good = hit.filter(c => !nearBad(c.before));
  if (!good.length) return { ok: false, why: `giá ${p} nằm cạnh chữ "${(c => c.before.trim().slice(-25))(hit[0])}" (có thể là tiền vay/dư nợ/cọc/phí)` };
  return { ok: true };
}

// Số tiền ghi trong ô vay không được trùng giá
export function checkVay(vay, price, deal) {
  const p = +price; if (!vay || !p) return { ok: true };
  if (moneyIn(vay, deal).some(c => Math.abs(c.v - p) < 0.006) && !/không|ko\b|k\s*vay/i.test(vay)) return { ok: false, why: `ô vay "${String(vay).slice(0, 40)}" trùng số với giá ${p}` };
  return { ok: true };
}

// Mã căn trợ lý đọc có thật trong tin không (so chữ + số, bỏ dấu chấm/gạch/khoảng trắng)
export function codeInText(text, code) {
  const k = s => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
  const t = k(text), c = k(code);
  if (!c) return false;
  if (t.includes(c)) return true;
  // LBV.E1.11.10 / Lumière lưu "C.21.16": thử bỏ tiền tố khu
  const c2 = k(String(code).replace(/^(LBV|MCP)[.\s-]*/i, ""));
  if (c2 && t.includes(c2)) return true;
  // Mã liền viết tắt kiểu s1010302 = S1.01.03.02 đã nằm trong c
  // Mã ghi "S10.0608.20" hay "s10 06 08 20" cũng ra cùng chuỗi c
  return false;
}
