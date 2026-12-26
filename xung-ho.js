/* 26/12 12h — anh: "nhiều người xưng chị em, em xưng lại anh là sao", "phải một phiên bản giống anh".
   Luật cứng bằng code cho MỌI đường gửi Zalo/Messenger (trả lời, chủ động, lời hứa):
   1) XƯNG HÔ chốt theo 2 căn cứ: cách ANH TỰ GÕ với người đó (bỏ hết tin trợ lý) → cách HỌ TỰ XƯNG (kể cả gõ sai "chij", "c", "ch").
      Không đoán từ tên/ảnh. Hai căn cứ lệch nhau hoặc không có → "" (không xưng hô).
   2) Kiểm câu trả lời có đúng xưng hô đó không, không trùng/gần trùng tin đã gửi, không phải câu chỉ có hứa.
   Giá trị goi: "chị" | "anh" (mình xưng em, gọi họ chị/anh) · "em" (mình xưng a, gọi họ e) · "" (chưa chắc). */
export const low = t => " " + String(t || "").toLowerCase().normalize("NFC").replace(/[.,!?;:()"'…“”\/\\-]+/g, " ").replace(/\s+/g, " ").trim() + " ";
const V = "(gửi|gui|hỏi|hoi|xem|coi|check|báo|bao|có|co|đang|dang|để|de|nhờ|nho|thấy|thay|cần|can|muốn|muon|tìm|tim|thuê|thue|mua|bán|ban|làm|lam|bên|ben|sẽ|se|mới|moi|vừa|vua|đi|di|qua|ok|oke|chốt|chot|hẹn|hen|lấy|lay|ưng|ung|nói|noi|nghĩ|nghi|thích|thich|định|dinh|đặt|dat|cọc|coc|ở|o|k|ko|không|khong|chưa|chua|cũng|cung|thì|thi|hiểu|biết|biet|cảm ơn|cám ơn|nhận|nhan|kêu|keu|dẫn|dan|đợi|doi|chờ|cho)";
const CHI = "(chị|chij|chi|chế|ch|c)";
// ---- 1. anh tự gõ: anh xưng gì, gọi họ gì ----
export function anhStyle(t0) {
  const t = low(t0); if (t.trim().length < 2 || /^\s*\[/.test(t0 || "")) return "";
  const goiChi = new RegExp(` ${CHI} (ơi|nha|nhé|nhe|ạ|à|ha|hen|nè|${V.slice(1, -1)}) | (cho|giúp|với|của|gửi|nhờ|hỏi|báo|dạ) ${CHI} | ${CHI} $`).test(t);
  const goiAnh = / (anh) (ơi|nha|nhé|nhe|ạ|à|ha|hen|nè) | (cho|giúp|với|của|gửi|nhờ|hỏi|báo|dạ) anh /.test(t) && / (em|e) /.test(t) && !new RegExp(` (a|anh) ${V} `).test(t.replace(/ (cho|giúp|với|của|gửi|nhờ|hỏi|báo|dạ) anh /g, " "));
  const xungA = new RegExp(` a ${V} | để (a|anh) | (cho|giúp|với|gửi|nhờ|báo) (a|anh) `).test(t) || (new RegExp(` anh ${V} `).test(t) && / (e|em) /.test(t));
  const goiE = new RegExp(` (e|em) (ơi|nha|nhé|nhe|ạ|à|ha|hen|nè) | (cho|giúp|với|của|gửi|nhờ|hỏi|báo|thôi|ok) (e|em) (nha|nhé|nhe|ạ|à|nè|xem|với|coi|$)| (e|em) $`).test(t);   // "e/em + động từ" bỏ: "E đang hẹn" (anh tự xưng e) và "E gửi tiền chưa" (gọi e) giống nhau
  if (goiChi && !xungA) return "chị";
  if (goiAnh) return "anh";
  if (/^ (dạ|vâng|da) /.test(t) && / (em|e) /.test(t) && !xungA) return goiChi ? "chị" : "";   // "dạ e gửi…" mà không rõ gọi ai
  if (xungA || (goiE && !goiChi)) return "em";
  return "";
}
// ---- 2. họ tự xưng / gọi mình ----
export function hoStyle(t0) {
  const t = low(t0); if (t.trim().length < 2) return "";
  const selfChi = new RegExp(` ${CHI} ${V} | (cho|giúp|với|của|gửi|hẹn|nhờ|báo|kêu) ${CHI} | (chị|chij|chế) $`).test(t);
  const selfEm = new RegExp(` (e|em) ${V} | (cho|giúp|với|của|gửi|hẹn|nhờ|báo|kêu) (e|em) $`).test(t) && !/ (em|e) (ơi|à)\b/.test(t);
  const callAnh = / (anh|a) (ơi|thuận|thuan|ạ) | (anh|a) thuận | (cho|giúp|gửi|nhờ|báo|hỏi|với) (anh|a) (nha|nhé|ạ|xem|với|$)| (á|nha|nhé|ạ|nè) (anh|a) $/.test(t) || / (dạ|vâng) (anh|a) /.test(t);
  const callEm = /(^| )(em|e) (ơi|à|nè)( |$)|^ (em|e) (ơi|à)/.test(t);
  const bao = / (nhé|nha|giúp|giùm|dùm|đc k|được k|được không|dc k) /.test(t) && !callAnh;   // "E hẹn mấy căn xem đc k nhé" = nhờ mình, không phải tự xưng
  const selfAnh = new RegExp(` anh ${V} `).test(t) && callEm;
  if (selfChi && !selfEm) return "chị";
  if (selfAnh && !selfChi) return "anh";
  if (((selfEm && !bao) || callAnh) && !selfChi) return "em";
  if (callEm) return "lớn";   // họ gọi mình "em" → họ lớn hơn, chưa biết anh hay chị
  return "";
}
// msgs: [{dir,text}], isBot(text) → true nếu là tin trợ lý/lịch đã gửi
export function goiSo(msgs, isBot = () => false) {
  const A = { "chị": 0, "anh": 0, "em": 0 }, H = { "chị": 0, "anh": 0, "em": 0, "lớn": 0 };
  for (const m of msgs || []) {
    const tx = String(m.text || m.body || "");
    if (m.dir === "out") { if (isBot(tx)) continue; const s = anhStyle(tx); if (s) A[s]++; }
    else if (m.dir === "in") { const s = hoStyle(tx); if (s) H[s]++; }
  }
  const top = (o, keys) => { const k = keys.filter(x => o[x] > 0).sort((a, b) => o[b] - o[a]); if (!k.length) return ""; if (k.length > 1 && o[k[1]] * 2 > o[k[0]]) return "?"; return k[0]; };
  const a = top(A, ["chị", "anh", "em"]), h0 = top(H, ["chị", "anh", "em"]), h = h0 || (H["lớn"] ? "lớn" : "");
  let goi = "", why = "";
  if (a === "?") why = "anh xưng hô nhiều kiểu với người này";
  else if (a && h && h !== "?" && h !== a && !(h === "lớn" && a !== "em")) why = `anh nhắn kiểu "${a}" nhưng họ tự xưng kiểu "${h}"`;
  else if (a) goi = a;
  else if (h && h !== "?" && h !== "lớn") goi = h;
  else why = h === "lớn" ? "họ gọi mình em nhưng chưa rõ anh hay chị" : "chưa có căn cứ xưng hô";
  return { goi, why, A, H };
}
// ---- 3. câu soạn có đúng xưng hô không ----
export function sai(text, goi) {
  const t = low(text); if (t.trim().length < 2) return "";
  const xungA = new RegExp(` để (a|anh) | (a|anh) (gửi|xem|check|báo|kiểm|hỏi|tìm|lọc|coi|có|đang|thấy|nghĩ|lo|bên) `).test(t);
  const coChi = new RegExp(` ${CHI} `).test(t), coAnh = / (anh|a) /.test(t), coE = / (e|em) /.test(t);
  if (goi === "chị") { if (coAnh) return "người này là chị (mình xưng em) mà câu có anh/a"; }
  else if (goi === "anh") { if (coChi) return "người này là anh mà câu gọi chị"; if (xungA) return "người này là anh (mình xưng em) mà câu xưng a"; }
  else if (goi === "em") { if (coChi) return "người này mình xưng a gọi e, mà câu gọi chị"; if (/ (em|e) (gửi|xem|check|báo|hỏi|tìm) (anh|chị|a|c) /.test(t)) return "người này mình xưng a, mà câu xưng em"; }
  else if (coChi || coAnh || coE) return "chưa chắc xưng hô mà câu có anh/chị/em";
  return "";
}
// ---- 4. trùng / gần trùng ----
const grams = t => { const w = low(t).trim().split(" ").filter(Boolean); const s = new Set(); for (let i = 0; i < w.length - 1; i++) s.add(w[i] + " " + w[i + 1]); if (w.length === 1) s.add(w[0]); return s; };
export function trung(text, olds) {
  const a = grams(text); if (!a.size) return "";
  for (const o of olds || []) { const b = grams(o); if (!b.size) continue; let n = 0; for (const g of a) if (b.has(g)) n++;
    if (n / Math.min(a.size, b.size) >= 0.6 && n >= 2 || low(o) === low(text)) return "trùng tin đã gửi: «" + String(o).slice(0, 60) + "»"; }
  return "";
}
// ---- 5. câu chỉ có hứa ----
export function chiHua(text, nItems = 0) {
  if (nItems) return "";
  const t = low(text);
  if (/ (để|đợi|chờ) (a|anh|e|em|mình)? ?(xem|check|kiểm|tìm|hỏi|lọc|coi|lựa|chọn|rà)| (rồi|sẽ|xong) (báo|gửi|nhắn) (lại)? | báo lại | gửi sau | check lại | xem lại /.test(t) && t.length < 160) return "câu chỉ hứa, chưa làm";
  return "";
}
