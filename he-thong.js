/* 🧭 TRUNG TÂM ĐIỀU HÀNH (25/12/2026, anh: "rõ ràng từng mục web zalo fb và có hệ thống quản lý kết nối liên kết với nhau…
   a là người trực tiếp hướng dẫn cũng như hướng dẫn nhân viên a, rồi zalo hay web fb mới về chỉ lại cho từng nhiệm vụ từng vị trí").
   1 trang: sơ đồ 3 phòng FB / Web / Zalo → từng vị trí (nhiệm vụ, lời anh dạy, hôm nay làm gì, lỗi), Việc chờ anh, chuyền việc, dạy việc 1 chỗ.
   Số liệu dùng chung bao-cao.js (fetchAll/compute) và cho-anh.js → mọi trang cùng 1 số. */
import { sb } from "./supa.js?v=20270106x";
import { choAnh, isCan, tomTat, zLink } from "./cho-anh.js?v=20270106x";
import { fetchAll, compute, period } from "./bao-cao.js?v=20270106x";
// 31/12: Supabase trả TỐI ĐA 1.000 dòng mỗi lần dù limit lớn hơn → đọc theo trang (trả { data, error } như truy vấn thường)
async function allRows(mk, max = 10000) { const out = []; for (let i = 0; i < max; i += 1000) { const { data, error } = await mk().range(i, Math.min(i + 999, max - 1)); if (error) return out.length ? { data: out } : { data: null, error }; out.push(...(data || [])); if ((data || []).length < 1000) break; } return { data: out }; }

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const VN = d => d ? new Date(d).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }) : "";
const len = a => Array.isArray(a) ? a.length : null;
const num = a => a == null ? '<span class="na">chưa có số</span>' : `<b>${len(a) ?? a}</b>`;

// Nhiệm vụ từng vị trí: viết theo đúng lời anh đã dạy (bộ nhớ dự án). Sửa ở đây khi anh đổi cách làm.
export const PHONG = [
  { id: "fb", name: "Facebook", icon: "📘", vt: [
    { id: "fb.dang", name: "Đăng căn", go: "zfb", task: "Mỗi giờ FB đăng 1 căn thuê + 1 căn bán Giá tốt vào nhóm chính + 5–9 nhóm (có 3 nhóm tương tác mạnh), phủ đủ nhóm rồi mới ưu tiên nhóm tốt. Bài ngắn gọn đủ ý, có ảnh thì kèm ảnh (thiếu ảnh vẫn đăng bài chữ, đúng sự thật), KHÔNG ghi mã căn/tòa, chỉ phân khu, loại, DT, view, tầng, giá, 0933114527. Tối đa 18 lần/giờ, cách 2–4 phút.",
      today: S => [["Bài đăng", S.fbPost], ["Lượt nhóm", S.fboOk], ["Lỗi", S.fboErr]], err: S => S.fboErr },
    { id: "fb.dao", name: "Dạo nhóm tìm khách", go: "zfb", task: "Lướt như người thật, ưu tiên nhóm tương tác mạnh và bài mới 2 giờ. Đọc cả bình luận ở bài nhiều bình luận. Phân loại bài: khách tìm, chủ đăng, sales tìm/đăng. Mục tiêu mỗi giờ ≥10 bài tiếp cận + ≥2 SĐT/Zalo. Không tự tham gia nhóm mới.",
      today: S => [["Bài đã đọc", S.fbp], ["Khách tìm", S.fbKhach], ["Chủ đăng", S.fbChu], ["SĐT khách", S.fbPhoneK], ["SĐT chủ", S.fbPhoneC]], err: S => S.fbErr },
    { id: "fb.bl", name: "Bình luận", go: "zfb", task: "Khách tìm → bình luận TẤT CẢ căn đúng yêu cầu (ưu tiên Giá tốt, chênh ≤15% vẫn gửi và nói rõ). Sales tìm → chỉ bình luận căn đúng yêu cầu. Chủ đăng → bình luận có tệp khách. Ngắn gọn, không link, không mã căn.",
      today: S => [["Đã bình luận", S.fbCmt]], err: S => S.fbErr },
    { id: "fb.ms", name: "Messenger", go: "zfb", task: "Sau khi bình luận bài khách/chủ thì nhắn riêng Messenger (anh cho tự gửi từ 25/12): mở 'Anh ơi/Chị ơi', không 'Chào', xin Zalo/SĐT để chuyển phòng Zalo chăm. KHÔNG nhắn riêng sales.",
      today: S => [["Đã nhắn", S.fbIb]], err: S => S.fbp && S.fbp.filter(p => /^(Nhắn riêng lỗi|Chưa nhắn riêng được)/.test(p.note || "")) } ] },
  { id: "web", name: "Web", icon: "🌐", vt: [
    { id: "web.gio", name: "Giỏ hàng", go: "cart", task: "Chỉ để hàng tốt, còn hàng. Xếp A→B→C→D. Căn hết/bán/cho thuê gỡ ngay. Nhập đúng căn, đúng VAY và GIÁ. Nguồn căn không chắc thì để trống, không lấy bừa. Không đăng ảnh sổ, giấy tờ, ảnh có SĐT.",
      today: S => [["Còn hàng", S.uOk], ["Căn mới", S.uNew], ["Đã hết", S.uDone], ["Thiếu ảnh", S.uNoPh], ["Tới hạn hỏi lại", S.uStale]], err: S => null },
    { id: "web.so", name: "Sổ khách & chủ nhà", go: "leads", task: "Mọi khách/chủ từ Zalo, FB, web về 1 sổ, có lịch sử trò chuyện. Không lưu SĐT sales. Chủ nhà chỉ lưu khi họ nhắn lại. Hẹn xem, giá, cọc, phí → Việc chờ anh.",
      today: S => [["Khách/chủ mới có SĐT", S.newPhone], ["Khách", S.newKhach], ["Chủ", S.newChu]], err: S => null },
    { id: "web.tv", name: "Tư vấn trang chủ", go: "aimem", task: "Ô 'Cần tư vấn' ở trang chủ trả lời như anh Thuận: hỏi rõ nhu cầu, so sánh khu, gợi ý căn Giá tốt, xin SĐT tự nhiên. Khách chỉ thấy phân khu, KHÔNG thấy tòa/mã căn. Không nhận là Vinhomes chính thức.",
      today: S => [["Khách để SĐT trên web", S.webLead]], err: S => null },
    { id: "web.ghep", name: "Ghép căn với khách", go: "anh", task: "Căn mới về hợp khách nào trong sổ (đúng thuê/mua, loại, khu, giá) thì gửi NGAY kèm lý do vì sao hợp. Khách chưa rõ thuê hay mua thì chưa gửi. Khách chỉ có FB thì để nút 📤 Gửi khách cho anh.",
      today: S => [["Đã ghép + gửi", S.fit]], err: S => null } ] },
  { id: "zalo", name: "Zalo", icon: "💬", vt: [
    { id: "zalo.nhap", name: "Nhập hàng từ nhóm", go: "zin", task: "Đọc 24/24 3 nhóm An Tín Gia: nhập ĐỦ căn mới, cập nhật ngay căn hết/bán/cho thuê và đổi giá. Đúng căn, đúng VAY, đúng GIÁ. Tin sales/chủ chào căn trong tin riêng cũng là nguồn hàng.",
      today: S => [["Bài nhóm đã đọc", S.zin], ["Căn mới", S.zNew], ["Đổi giá", S.zGia], ["Báo hết", S.zHet]], err: S => null },
    { id: "zalo.truc", name: "Trực tin", go: "zchat", task: "Tin riêng về căn hộ: trả lời như anh, ngắn, tự nhiên, xưng hô theo người nhắn. Người lạ thì soạn sẵn chờ anh bấm Gửi. Hẹn xem, giá, cọc, phí → 🔔 để anh. Tin chào căn → nguồn hàng, không gửi căn của mình. Nhóm Zalo không tự trả lời.",
      today: S => [["Hội thoại có tin tới", S.zIn], ["Tự trả lời", S.zBotConv]], err: S => null },
    { id: "zalo.cham", name: "Chăm khách", go: "zout", task: "Đọc lịch sử thật trước khi nhắn. Khách đã tìm được/không cần thì thôi và ghi sổ. Chưa trả lời 2 tin thì dừng. Đúng thuê/mua, đúng xưng hô, trả lời đúng câu họ hỏi trước. 8h–20h, cách 3–6 phút.",
      today: S => [["Đã gửi", S.zSent && S.zSent.filter(o => o.kind === "cham")], ["Lỗi", S.zout && S.zout.filter(o => o.kind === "cham" && o.status === "fail")], ["Bỏ qua", S.zout && S.zout.filter(o => o.kind === "cham" && o.status === "skip")]],
      err: S => S.zout && S.zout.filter(o => o.kind === "cham" && o.status === "fail") },
    { id: "zalo.hoi", name: "Hỏi lại & khai thác chủ", go: "zout", task: "Hỏi lại chỉ căn tới hạn (Giá tốt thuê 5/bán 10 ngày; thị trường 10/20; cao 15/30), hỏi như người thật về chi tiết khách cần để chốt, không hỏi 'còn k'. Khai thác chủ: ghi đủ mã căn, hỏi có cho thuê hay bán không, xin thông tin chào khách.",
      today: S => [["Hỏi lại đã gửi", S.zSent && S.zSent.filter(o => o.kind === "hoi_lai")], ["Khai thác đã gửi", S.zSent && S.zSent.filter(o => o.kind === "khai_thac")], ["Lỗi", S.zout && S.zout.filter(o => ["hoi_lai", "khai_thac"].includes(o.kind) && o.status === "fail")]],
      err: S => S.zout && S.zout.filter(o => ["hoi_lai", "khai_thac"].includes(o.kind) && o.status === "fail") } ] } ];
const ALLVT = PHONG.flatMap(p => p.vt.map(v => ({ ...v, phong: p })));
const tagOf = id => id === "all" ? "[Trợ lý của anh]" : PHONG.find(p => p.id === id) ? `[Phòng ${PHONG.find(p => p.id === id).name}]` : `[Vị trí ${ALLVT.find(v => v.id === id)?.phong.name} – ${ALLVT.find(v => v.id === id)?.name}]`;
const scopeOf = id => id === "web.tv" ? "all" : "admin";   // tư vấn trang chủ đọc bộ nhớ "Mọi người"

let STATE = { open: "", S: null, W: null, MEM: [], side: "", chat: {}, vtOpen: "" };
const vnH = () => +new Date().toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh", hour: "numeric", hour12: false }) % 24;
const turnNow = h => h < 8 || h >= 22 ? "off" : h % 2 === 0 ? "fb" : "zalo";   // 25/12 anh duyệt: FB giờ chẵn 8h–20h, Zalo giờ lẻ 9h–21h
const mins = d => d ? (Date.now() - new Date(d)) / 6e4 : 1e9;
const ago = d => { const m = mins(d); return m > 1e8 ? "chưa có" : m < 1 ? "vừa xong" : m < 60 ? Math.round(m) + " phút trước" : m < 1440 ? Math.round(m / 60) + " giờ trước" : Math.round(m / 1440) + " ngày trước"; };
const parse = s => { try { return JSON.parse(s || "null"); } catch { return null; } };
// Đèn từng bên: xanh = chạy đúng / đang nghỉ đúng lịch; vàng = đang chờ (anh dùng máy…); đỏ = không chạy được, kèm lý do
function lights(D, S, W) {
  const h = vnH(), fd = parse(D.fbdiag?.[0]?.body), dg = parse(D.diag?.[0]?.body) || {};
  // 26/12 19h30 anh: Zalo + FB chạy SONG SONG (2 cửa sổ) → không còn "giờ FB / giờ Zalo", cả 2 cùng đang chạy
  const par = h >= 8 && h < 22 && fd && fd.par !== false && mins(fd.t) <= 15, t0 = turnNow(h), t = par ? "both" : t0;
  const tf = t === "fb" || t === "both", tz = t === "zalo" || t === "both";
  const lastZ = [...(D.zout || []).map(o => o.sent_at), ...(D.zlog || []).map(m => m.at), ...(D.zin || []).map(z => z.created_at)].filter(Boolean).sort().pop();
  const lastF = [...(D.fbp || []).map(x => x.created_at), ...(D.fbo || []).map(x => x.at)].filter(Boolean).sort().pop();
  const zt = dg.t || D.diag?.[0]?.updated_at;
  let fb, za;
  if (!fd) fb = ["r", "Tab FB chưa báo về lần nào (cần tiện ích 2.0)"];
  else if (mins(fd.t) > 15) fb = ["r", `Tab FB im ${ago(fd.t)}: Chrome tắt, máy ngủ hoặc tab Facebook đã đóng`];
  else if (!fd.on) fb = ["r", "Tự chạy FB đang TẮT: anh bấm “Tự chạy” trên thanh Q9 ở tab Facebook"];
  else if (tf && /rời máy/.test(fd.msg || "")) fb = ["y", "Giờ FB nhưng anh đang dùng máy, FB chờ anh rời máy 2 phút"];
  else if (tf && /hạn chế|xác minh|lỗi/i.test(fd.msg || "")) fb = ["r", fd.msg];
  else if (tf && new Date().getMinutes() > 25 && mins(lastF) > 30) fb = ["r", "Giờ FB mà 30 phút chưa làm được việc nào" + (fd.msg ? ": " + fd.msg : "")];
  else fb = ["g", t === "both" ? "Đang chạy song song với Zalo" + (fd.msg ? ": " + fd.msg : "") : tf ? "Đang chạy giờ FB" + (fd.msg ? ": " + fd.msg : "") : t === "off" ? "Ngoài giờ, nghỉ" : "Nghỉ đúng lịch, giờ chẵn chạy tiếp"];
  if (!zt) za = ["r", "Tiện ích Zalo chưa báo về"];
  else if (mins(zt) > 20) za = ["r", `Tiện ích Zalo im ${ago(zt)}: Chrome tắt, máy ngủ hoặc tab Zalo đã đóng`];
  else if (dg.hidden === true && t === "zalo") za = ["r", "Tab Zalo đang bị ẩn/che nên Zalo không làm được"];
  else if (tz && new Date().getMinutes() > 25 && mins(lastZ) > 30) za = ["y", "Giờ Zalo mà 30 phút chưa có việc nào xong (hết việc hoặc anh đang dùng máy)"];
  else za = ["g", t === "both" ? "Đang chạy song song với FB" : tz ? "Đang chạy giờ Zalo" : t === "off" ? "Ngoài giờ: chỉ đọc nhóm, trực tin" : "Giờ FB: Zalo chỉ đọc nhóm, trực tin"];
  const we = D.units == null || D.leads == null ? ["r", "Web không đọc được số liệu"] : S.uStale && S.uStale.length > 30 ? ["y", S.uStale.length + " căn tới hạn hỏi lại chưa hỏi"] : ["g", "Giỏ hàng và sổ khách cập nhật bình thường"];
  // 25/12 23h: đèn chỉ XANH khi không còn ai đợi (tối 25/12 web ghi "không có việc chờ anh" khi 3 người đang đợi trên Zalo)
  const wz = (W || []).filter(x => x.k === "zalo" || x.k === "hen"); if (wz.length && za[0] !== "r") za = ["y", `${wz.length} người đang đợi anh trả lời: ${wz.slice(0, 3).map(x => String(x.name || "").replace(/\s*\d{9,}.*/, "")).join(", ")}`];
  return { fb, zalo: za, web: we, t, fd, lastF, lastZ };
}
const DOT = { g: "#16a34a", y: "#eab308", r: "#dc2626" }, DOTN = { g: "Xanh", y: "Vàng", r: "Đỏ" };
function sideNums(id, S) {
  if (id === "fb") return [["Đăng bài", S.fbPost], ["Lượt nhóm", S.fboOk], ["Bình luận", S.fbCmt], ["Khách/chủ tìm được", S.fbKhach && S.fbChu ? [...S.fbKhach, ...S.fbChu] : null], ["SĐT khách → Zalo", S.fbPhoneK], ["SĐT chủ", S.fbPhoneC]];
  if (id === "web") return [["Căn còn hàng", S.uOk], ["Căn mới", S.uNew], ["Ghép căn gửi khách", S.fit], ["Khách/chủ mới có SĐT", S.newPhone]];
  return [["Tin chủ động đã gửi", S.zSent], ["Tự trả lời", S.zBotConv], ["Căn mới từ nhóm", S.zNew], ["Lỗi gửi", S.zout && S.zout.filter(o => o.status === "fail")]];
}
// CHỈ TIÊU MỖI GIỜ (anh duyệt 25/12 13h30 trên thẻ; FB 10 bài + 2 SĐT anh duyệt 19/12). Đo giờ đang chạy hoặc giờ vừa xong của bên đó.
const inH = (d, st, en) => d && +new Date(d) >= st && +new Date(d) < en;
function hourOf(side) { const h = vnH(); const g = Math.min(h, 21);   // 26/12 19h30: Zalo + FB chạy song song → cả 2 đo đúng giờ đang chạy
  if (g < 8) return null; const st = +new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }) + `T${String(g).padStart(2, "0")}:00:00+07:00`); return { g, st, en: st + 3600e3, live: g === h }; }
export function goals(side, D) {
  const H = hourOf(side); if (!H) return null; const { st, en } = H;
  if (side === "fb") {
    const P = (D.fbp || []).filter(p => inH(p.created_at, st, en)), O = (D.fbo || []).filter(x => x.status === "ok" && inH(x.at, st, en));
    const bai = new Set(O.filter(x => x.note !== "Thêm nhóm cùng bài").map(x => x.unit_id)).size;
    const cmt = (D.fbp || []).filter(p => p.comment && p.status === "done" && inH(p.updated_at || p.created_at, st, en)).length;
    const ibDue = (D.fbp || []).filter(p => !p.phone && p.inbox && p.status === "done" && ["khach_tim", "chu_dang"].includes(p.kind) && inH(p.updated_at || p.created_at, st, en));
    const ib = ibDue.filter(p => /Đã nhắn riêng Messenger/.test(p.note || "")).length;
    const ph = P.filter(p => p.phone && ["khach_tim", "chu_dang"].includes(p.kind)).length;
    return { ...H, rows: [["Đăng căn", bai, 2, "bài"], ["Dạo nhóm", P.length, 10, "bài tiếp cận"], ["Bình luận", cmt, 5, "bài"], ["Messenger", ib, ibDue.length, "người cần nhắn"], ["SĐT/Zalo khách, chủ", ph, 2, "", 1]] };
  }
  const Z = (D.zout || []).filter(o => o.status === "sent" && inH(o.sent_at, st, en)), k = x => Z.filter(o => o.kind === x).length;
  const convs = new Set((D.zout || []).filter(o => o.status === "sent" && o.conv && +new Date(o.sent_at) < en).map(o => o.conv));
  const rep = new Set((D.zlog || []).filter(m => m.dir === "in" && convs.has(m.conv) && inH(m.at, st, en)).map(m => m.conv)).size;
  const zinQ = (D.zin || []).filter(z => inH(z.created_at, st, en)), zinWait = zinQ.filter(z => !["done", "skip"].includes(z.status)).length;
  return { ...H, rows: [["Nhập hàng", zinQ.length - zinWait, zinQ.length, "tin nhóm xử lý"], ["Chăm khách", k("cham"), 4, "người"], ["Hỏi lại căn", k("hoi_lai"), 4, "căn"], ["Khai thác chủ", k("khai_thac"), 2, "chủ"],
    ["Tin chủ động", Z.length, -12, "tối đa 12"], ["Người trả lời lại", rep, 1, "", 1]] };
}
function goalBox(side, D) {
  const G = goals(side, D); if (!G) return "";
  const ok = r => r[2] < 0 ? r[1] <= -r[2] : r[1] >= r[2];
  const all = G.rows.every(ok), c = all ? "g" : G.live ? "y" : "r";
  return `<div class="hwhy ${c}"><b>Chỉ tiêu giờ ${G.g}h ${all ? "✓ đạt" : G.live ? "(đang chạy)" : "✗ chưa đạt"}</b><div class="hgl">${G.rows.map(r => `<span class="${ok(r) ? "ok" : "no"}${r[4] ? " kq" : ""}">${esc(r[0])} ${r[1]}/${r[2] < 0 ? -r[2] : r[2]}${r[3] ? " " + esc(r[3]) : ""}</span>`).join("")}</div></div>`;
}
function factsFor(id, S, Lt, GIAO, D) {
  const p = PHONG.find(x => x.id === id), [c, why] = Lt[id];
  const L = [`Bây giờ ${vnH()}h, ${Lt.t === "off" ? "ngoài giờ" : Lt.t === "both" ? "Zalo và FB đang chạy song song" : "giờ " + (Lt.t === "fb" ? "Facebook" : "Zalo")}. 8h–22h: Zalo và FB chạy song song ở 2 cửa sổ (thiếu 1 cửa sổ thì quay lại FB giờ chẵn, Zalo giờ lẻ).`,
    `Đèn ${DOTN[c]}: ${why}.`, "Số hôm nay: " + sideNums(id, S).map(([l, a]) => `${l} ${len(a) ?? "chưa có số"}`).join(", ") + "."];
  p.vt.forEach(v => L.push(`Vị trí ${v.name}: ` + v.today(S).map(([l, a]) => `${l} ${len(a) ?? "?"}`).join(", ") + (len(v.err(S)) ? `; LỖI ${len(v.err(S))} (từng lỗi, giờ – ở đâu – lý do): ` + v.err(S).slice(0, 15).map(e => { const t = e.at || e.sent_at || e.updated_at || e.created_at; return `${t ? new Date(t).toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" }) : "?"} – ${String(e.grp_name || e.name || e.grp || e.phone || e.url || "").slice(0, 50)} – ${String(e.err || e.note || "").slice(0, 120)}`; }).join(" | ") : "")));
  // 26/12 9h anh chụp: trợ lý tổng ghi "chưa đạt" cả mục đã đạt (2/2 bài, 79/10) và "kèm 2 nhóm" khi thật ra 0 → ghi rõ ĐẠT/CHƯA ĐẠT từng mục + số nhóm thêm thật của từng bài
  if (id !== "web") { const G = goals(id, D); if (G) { const ok = r => r[2] < 0 ? r[1] <= -r[2] : r[1] >= r[2];
    L.push(`Chỉ tiêu giờ ${G.g}h${G.live ? " (đang chạy)" : ""} — mục nào ghi ĐẠT là đã đạt, chỉ nói "chưa đạt" cho mục ghi CHƯA ĐẠT: ` + G.rows.map(r => `${r[0]} ${r[1]}/${r[2] < 0 ? "tối đa " + -r[2] : r[2]} ${ok(r) ? "ĐẠT" : "CHƯA ĐẠT"}`).join("; ") + "."); } }
  if (id === "fb") { const B = (D.fbo || []).filter(x => x.note !== "Thêm nhóm cùng bài").sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(-6);
    if (B.length) L.push("Từng bài đăng gần nhất (giờ – nhóm chính – kết quả, 'thêm X/Y nhóm' là số nhóm kèm thật): " + B.map(x => `${new Date(x.at).toLocaleTimeString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit" })} – ${String(x.grp_name || "").slice(0, 40)} – ${x.status === "ok" ? "đã đăng" : "lỗi"}: ${String(x.note || "").slice(0, 120)}`).join("; ") + "."); }
  if (id === "fb" && Lt.fd) L.push(`Tab FB báo lúc ${ago(Lt.fd.t)}: tự chạy ${Lt.fd.on ? "BẬT" : "TẮT"}, bản ${Lt.fd.v || "?"}, trạng thái “${Lt.fd.msg || ""}”. Việc FB cuối: ${ago(Lt.lastF)}.`);
  if (id === "zalo") { L.push(`Việc Zalo cuối: ${ago(Lt.lastZ)}. Đang xếp hàng chờ gửi: ${(D.zout || []).filter(o => ["queued", "sending"].includes(o.status)).length}.`); }
  const g = (GIAO || []).filter(x => x.ref?.side === id && !x.done); if (g.length) L.push("Việc anh đã giao, chưa xong: " + g.map(x => `“${String(x.body).slice(0, 160)}” (${ago(x.at)})`).join("; "));
  return L.join("\n");
}

// 26/12 anh chọn đề xuất 1: tin trợ lý đã gửi 24h (kèm tin họ nhắn ngay trước) để anh bấm "Sửa câu này"
// 26/12 18h53 anh: tin Zalo / FB để biểu tượng cho dễ biết
export const ICO_ZALO = '<svg width="18" height="18" viewBox="0 0 24 24" style="vertical-align:-4px;flex:0 0 auto" aria-label="Zalo"><rect width="24" height="24" rx="6" fill="#0068FF"/><text x="12" y="15.5" text-anchor="middle" font-family="Arial,sans-serif" font-size="8.5" font-weight="700" fill="#fff">Zalo</text></svg>';
export const ICO_FB = '<svg width="18" height="18" viewBox="0 0 24 24" style="vertical-align:-4px;flex:0 0 auto" aria-label="Facebook"><circle cx="12" cy="12" r="12" fill="#1877F2"/><path d="M13.4 19.5v-6.1h2.1l.3-2.4h-2.4V9.5c0-.7.2-1.2 1.2-1.2h1.3V6.2c-.2 0-1-.1-1.9-.1-1.9 0-3.1 1.1-3.1 3.2v1.7H8.8v2.4h2.1v6.1z" fill="#fff"/></svg>';
async function tinTroLy() {
  const { data: B } = await sb.from("zalo_chat_log").select("id,conv,body,at,ext").like("ext", "bot:%").gte("at", new Date(Date.now() - 864e5).toISOString()).order("at", { ascending: false }).limit(12);
  if (!B?.length) return [];
  const convs = [...new Set(B.map(b => b.conv))];
  const [{ data: L }, { data: Z }, { data: SU }] = await Promise.all([
    sb.from("zalo_chat_log").select("conv,dir,body,at").in("conv", convs).eq("dir", "in").gte("at", new Date(Date.now() - 3 * 864e5).toISOString()).order("at").limit(600),
    sb.from("zalo_chat").select("conv,name").in("conv", convs),
    sb.from("zalo_chat_log").select("ext").in("conv", convs).like("ext", "sua:%")]);
  const nm = Object.fromEntries((Z || []).map(z => [z.conv, z.name])), done = new Set((SU || []).map(x => x.ext.slice(4)));
  return B.map(b => { const ins = (L || []).filter(x => x.conv === b.conv && x.at <= b.at).slice(-2).map(x => x.body).join(" / ");
    return { id: b.id, conv: b.conv, name: nm[b.conv] || b.conv, body: String(b.body || "").replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***"), ho: String(ins || "").replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***"), sua: done.has(String(b.id)) }; });
}
export async function loadCenter(box, { go, toast } = {}) {
  if (!box) return;
  if (!box.innerHTML) box.innerHTML = '<div class="muted">Đang tải…</div>';
  const P = period("hom_nay");
  const [D, W, MEM, FIT, GIAO] = await Promise.all([fetchAll(P.from, P.to), choAnh().catch(() => null),
    sb.from("ai_memory").select("id,body,scope,created_at").eq("kind", "luat").eq("active", true).or("body.like.[Trợ lý của anh]%,body.like.[Phòng %,body.like.[Vị trí %").order("id", { ascending: false }).limit(200).then(r => r.data || []),
    sb.from("assist_log").select("id,body,at").eq("kind", "fit").gte("at", P.from.toISOString()).limit(200).then(r => r.error ? null : r.data || []),
    sb.from("assist_log").select("id,body,at,ref,done").eq("kind", "giao").gte("at", new Date(Date.now() - 3 * 864e5).toISOString()).order("id", { ascending: false }).limit(60).then(r => r.error ? [] : r.data || [])]);
  const S = compute(D, P.from, P.to); S.fit = FIT;
  const Lt = lights(D, S, W);
  const BOT = await tinTroLy().catch(() => []);
  const ZIN = await sb.from("zalo_inbox").select("id", { count: "exact", head: true }).eq("status", "wait").then(r => r.count || 0, () => 0);
  // 26/12 14h52 anh chốt: người mới chưa rõ là khách/chủ/sales → anh gắn 1 chạm (Sale / CN / KM / KT)
  const GAN = ((await sb.from("assist_log").select("id,body,ref,at").eq("kind", "ganloai").eq("done", false).gte("at", new Date(Date.now() - 7 * 864e5).toISOString()).order("id", { ascending: false }).limit(30)).data || []);
  const CT = await sb.from("ai_memory").select("body").like("body", "TU_GUI_%").order("id", { ascending: false }).limit(10).then(r => { const g = k => /:\s*mo\b/.test(String((r.data || []).find(x => String(x.body).startsWith(k + ":"))?.body || "")); return { zalo: g("TU_GUI_ZALO"), fb: g("TU_GUI_FB") }; }, () => ({}));
  STATE = { ...STATE, S, W, MEM, D, Lt, GIAO, BOT, GAN, ZIN, CT };
  // 25/12 22h08 anh hỏi "báo cáo tổng ở web cho a đâu": báo cáo ngày luôn nằm ĐẦU Trung tâm, mở sẵn (trước đây bị vẽ lại là mất)
  const BC = ((await sb.from("assist_log").select("body,at").eq("kind", "baocao").order("id", { ascending: false }).limit(1)).data || [])[0];
  const ST = ((await sb.from("assist_log").select("id,body,at,done").eq("kind", "sotay").order("id", { ascending: false }).limit(1)).data || [])[0];
  let stHtml = ""; try { if (ST && !ST.done) { const o = JSON.parse(ST.body);
    stHtml = `<details class="sotay" open style="border:2px solid #e8692c;border-radius:6px;padding:10px 12px;background:#fff;margin:0 0 12px"><summary style="cursor:pointer;font-weight:700;font-size:15px">📒 Sổ tay chăm khách & chủ nhà (bản nháp, rút từ ${o.n || "?"} hội thoại anh tự nhắn) · anh xem rồi bấm Duyệt</summary>
      <div style="margin-top:8px;line-height:1.5"><b>Giọng anh:</b> ${esc(o.giong || "")}</div>
      ${(o.muc || []).map((m, i) => `<div style="margin-top:8px;padding-top:8px;border-top:1px solid #eef0f3"><label style="display:flex;gap:6px;align-items:flex-start"><input type="checkbox" data-stm="${i}" checked style="margin-top:4px"><span><b>${esc({ khach: "Khách", chu: "Chủ nhà", sales: "Sales" }[m.doi_tuong] || m.doi_tuong)} · ${esc(m.tinh_huong)}</b><br>${esc(m.cach_lam)}${(m.mau || []).length ? `<br><i style="color:#475467">Mẫu: ${(m.mau || []).map(esc).join(" · ")}</i>` : ""}</span></label></div>`).join("")}
      <div style="display:flex;gap:8px;margin-top:10px;flex-wrap:wrap"><button type="button" class="btn sm primary" data-st-ok="${ST.id}">✓ Duyệt: Zalo + FB làm theo các mục đã tick</button><button type="button" class="btn sm" data-st-no="${ST.id}">Bỏ bản này</button></div></details>`; } } catch {}
  const bcHtml = BC ? `<details class="bcngay" style="border:1px solid #e3e8f0;border-radius:12px;padding:10px 12px;background:#fff;margin:0"><summary style="cursor:pointer;font-weight:700;font-size:15px">📊 Báo cáo tổng ngày (làm lúc ${new Date(BC.at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" })})</summary><div style="white-space:pre-wrap;margin-top:8px;line-height:1.5">${esc(String(BC.body).split("\n").slice(1).join("\n"))}</div></details>` : `<div class="muted" style="font-size:13px">📊 Báo cáo tổng ngày: tự làm sau 22h mỗi tối, hiện ở đây.</div>`;
  const memFor = id => MEM.filter(m => m.body.startsWith(tagOf(id)));
  const errN = v => { const e = v.err(S); return Array.isArray(e) ? e.length : 0; };
  const vtCard = v => `<button type="button" class="hvt${STATE.open === v.id ? " on" : ""}" data-vt="${v.id}"><span class="hvn">${esc(v.name)}</span><span class="hvs">${v.today(S).slice(0, 2).map(([l, a]) => `${esc(l)} ${len(a) ?? "–"}`).join(" · ")}${errN(v) ? ` · <b class="e">${errN(v)} lỗi</b>` : ""}</span></button>`;
  const open = ALLVT.find(v => v.id === STATE.open);
  const hen = W && W.filter(x => x.k === "hen");
  // 25/12 18h37 anh ok: Trung tâm gọn còn 3 số chính (căn mới nhập, khách mới có SĐT, hẹn xem) + việc chờ anh
  const top = [["Căn mới nhập", S.uNew, "cart"], ["Khách mới có SĐT", S.newPhone, "leads"], ["Hẹn xem", hen, "leads"]];
  const order = ["fb", "web", "zalo"];
  const card = id => { const p = PHONG.find(x => x.id === id), [c, why] = Lt[id], g = GIAO.filter(x => x.ref?.side === id && !x.done);
    return `<div class="hp hs"><h4><i class="hdot" style="background:${DOT[c]}" title="${DOTN[c]}"></i>${p.icon} ${p.name}${Lt.t === id ? ' <span class="hnow">đang tới giờ</span>' : ""}</h4>
      <div class="hwhy ${c}">${esc(why)}</div>
      ${id !== "web" ? goalBox(id, D) : ""}
      <div class="hnums">${sideNums(id, S).map(([l, a]) => `<div><b>${len(a) ?? '<span class="na">–</span>'}</b><span>${esc(l)}</span></div>`).join("")}</div>
      ${g.length ? `<div class="hg"><b>Việc anh giao:</b>${g.map(x => `<div>• ${esc(String(x.body).slice(0, 140))} <button class="btn sm ghost" type="button" data-gdone="${x.id}">✓ Xong</button></div>`).join("")}</div>` : ""}
      <div class="hbtn"><button class="btn primary sm" type="button" data-side="${id}">💬 Giao việc</button><button class="btn sm" type="button" data-vtt="${id}">${STATE.vtOpen === id ? "Ẩn vị trí" : "4 vị trí ▾"}</button></div>
      ${STATE.vtOpen === id ? p.vt.map(vtCard).join("") : ""}</div>`; };
  const sd = STATE.side && PHONG.find(x => x.id === STATE.side), hist = STATE.chat[STATE.side] || [];
  // 28/12 0h anh: Trung tâm gọn, phần nào ra phần đó — chỉ 1 mục mở, bấm mục nào hiện mục đó (chỉ đổi hiển thị, phần chạy nền giữ nguyên)
  const nViec = W ? W.filter(isCan).length : 0, nGan = (STATE.GAN || []).length;
  // 31/12 19h13 anh: Trung tâm còn cồng kềnh, muốn chuyên nghiệp, kiểm soát được Zalo, Facebook và thông tin
  // → trên cùng 3 ô điều khiển (Zalo · Facebook · Web: đèn, tình trạng, công tắc tự nhắn, 2 số), dưới là 4 mục; Gắn loại / Tin nhóm nằm trong Việc của anh
  const TABS = [["viec", `Việc của anh${nViec ? ` <b>${nViec}</b>` : ""}`], ["ht", "Tin nhắn"], ["so", "Sổ người"], ["bc", "Báo cáo"]];
  const HID = [["ben", ""], ["gan", ""], ["zin", ""]];
  if (window.__q9Pane) { STATE.pane = window.__q9Pane; window.__q9Pane = null; STATE.side = null; STATE.open = null; try { sessionStorage.setItem("q9CPane", STATE.pane); } catch {} }   // mở từ menu ☰ 👥 Sổ người / 🏢 3 phòng
  if (STATE.side || STATE.open) STATE.pane = "ben";
  if (STATE.pane === undefined) try { STATE.pane = sessionStorage.getItem("q9CPane") || undefined; } catch {}
  if (STATE.pane === undefined || ![...TABS, ...HID].some(t => t[0] === STATE.pane) && STATE.pane) STATE.pane = "viec";
  const PANE = STATE.pane;
  box.innerHTML = `
  <style>
    .hc{display:grid;gap:12px}.hrow{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
    .hp{border:1px solid #e3e8f0;border-radius:12px;background:#fff;padding:10px}.hp h4{margin:0 0 8px;font-size:15px;color:#132a4f;display:flex;gap:6px;align-items:center}
    .htop{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.htop button{all:unset;box-sizing:border-box;cursor:pointer;border:1px solid #e3e8f0;border-radius:12px;background:#fff;padding:10px 12px}
    .htop button:hover{border-color:#e8692c}.htop b{display:block;font-size:26px;color:#132a4f;line-height:1.15}.htop span{font-size:12.5px;color:#5b6575}
    .hdot{width:12px;height:12px;border-radius:50%;display:inline-block;flex:0 0 auto}.hnow{font-size:11.5px;font-weight:600;color:#e8692c;margin-left:auto}
    .hwhy{font-size:12.5px;border-radius:8px;padding:5px 8px;margin-bottom:8px}.hwhy.g{background:#f0fdf4;color:#166534}.hwhy.y{background:#fefce8;color:#854d0e}.hwhy.r{background:#fef2f2;color:#991b1b;font-weight:600}
    .hnums{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}.hnums div{border:1px solid #eef1f5;border-radius:8px;padding:5px 8px;background:#fbfcfe}.hnums b{display:block;font-size:18px;color:#132a4f}.hnums span{font-size:11.5px;color:#5b6575}
    .hgl{display:flex;flex-wrap:wrap;gap:4px 10px;margin-top:3px;font-weight:400}.hgl .ok{color:#166534}.hgl .no{color:#991b1b}.hgl .kq{font-weight:700}.hbtn{display:flex;gap:6px;margin-top:8px;flex-wrap:wrap}.hg{font-size:12.5px;margin-top:8px;border-top:1px dashed #e3e8f0;padding-top:6px}
    .hvt{all:unset;box-sizing:border-box;display:block;width:100%;cursor:pointer;border:1px solid #eef1f5;border-radius:8px;padding:7px 9px;margin-top:6px;background:#fbfcfe}
    .hvt:hover,.hvt.on{border-color:#e8692c;background:#fff7f2}.hvn{display:block;font-weight:600;font-size:13.5px;color:#132a4f}.hvs{display:block;font-size:12px;color:#5b6575;margin-top:2px}
    .e{color:#b42318}.na{color:#98a1b0;font-weight:500}
    .hdet{border:2px solid #e8692c;border-radius:12px;padding:10px 12px;background:#fff}.hdet h4{margin:0 0 6px}.hdet .t{font-size:13.5px;line-height:1.5}.hdet ul{margin:4px 0;padding-left:18px;font-size:13px}
    .hw{display:grid;gap:5px;font-size:13.5px}.hw div{border-top:1px solid #eef1f5;padding-top:5px}
    .hchat{border:2px solid #132a4f;border-radius:12px;padding:10px;background:#fff}.hlog{display:grid;gap:6px;max-height:340px;overflow:auto;margin:6px 0;font-size:13.5px}
    .hm{padding:7px 10px;border-radius:10px;max-width:88%;white-space:pre-wrap;line-height:1.45}.hm.a{background:#132a4f;color:#fff;justify-self:end}.hm.b{background:#f2f5f9;color:#132a4f}
    .hin{display:flex;gap:6px}.hin textarea{flex:1;box-sizing:border-box;font:inherit;padding:8px;border:1px solid #d5dce6;border-radius:8px;resize:vertical}
    .hhead{display:flex;align-items:center;gap:8px;justify-content:space-between}.hhead h3{margin:0;font-size:18px;color:#132a4f}
    .hdh{font-size:13px;font-weight:600;text-decoration:none;color:#dbe6ff;background:linear-gradient(90deg,#0b1430,#14204a);padding:7px 12px;border-radius:20px;white-space:nowrap}
    .hsides>summary{cursor:pointer;list-style:none;display:flex;flex-wrap:wrap;gap:6px 12px;align-items:center}.hsides>summary::-webkit-details-marker{display:none}
    .hsum{display:flex;flex-wrap:wrap;gap:4px 12px;font-size:13px;color:#5b6575}.hsum span{display:inline-flex;gap:5px;align-items:center}.hsides[open]>summary{margin-bottom:10px}
    .cw-b .btn svg{margin-right:2px}
    .htabs{display:flex;flex-wrap:wrap;gap:6px}.htabs button{all:unset;box-sizing:border-box;cursor:pointer;display:inline-flex;align-items:center;gap:5px;padding:8px 12px;border:1px solid #e3e8f0;border-radius:20px;background:#fff;font-size:14px;font-weight:600;color:#132a4f}
    .htabs button:hover{border-color:#e8692c}.htabs button.on{background:#132a4f;color:#fff;border-color:#132a4f}.htabs b{background:#e8692c;color:#fff;border-radius:10px;padding:0 7px;font-size:12px}
    .htabs .hdot{width:9px;height:9px}[data-pn][hidden]{display:none!important}
    .hday{display:flex;gap:4px;flex-wrap:wrap;margin-right:auto;margin-left:10px}.hday button{all:unset;cursor:pointer;font-size:13px;color:#5b6575;padding:3px 9px;border-radius:12px;background:#f2f5f9}.hday b{color:#132a4f}
    .hdh2{font-size:13px;color:#5b6575;text-decoration:none;white-space:nowrap}.hdh2:hover{color:#e8692c}
    .hctl{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}.hcc{cursor:pointer;border:1px solid #e3e8f0;border-radius:12px;background:#fff;padding:10px 12px;min-width:0;display:flex;flex-direction:column;gap:6px}
    .hcc:hover{border-color:#132a4f}.hcc.on{border-color:#132a4f;box-shadow:inset 0 0 0 1px #132a4f}.hct{display:flex;align-items:center;gap:7px;font-size:15px;color:#132a4f}.hct b{display:inline-flex;gap:5px;align-items:center}
    .hsw{all:unset;cursor:pointer;margin-left:auto;font-size:11.5px;font-weight:700;padding:2px 8px;border-radius:10px;background:#f2f5f9;color:#5b6575;white-space:nowrap}.hsw.on{background:#dcfce7;color:#166534}.hsw.na{cursor:default;font-weight:500}
    .hcw{font-size:12.5px;color:#5b6575;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.hcn{display:flex;gap:12px;flex-wrap:wrap;font-size:12px;color:#5b6575}.hcn b{font-size:17px;color:#132a4f;margin-right:2px}
    .hrow1{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}.htabs{border-bottom:1px solid #e3e8f0;gap:0!important}.htabs button{border:0!important;border-radius:0!important;background:none!important;color:#5b6575!important;padding:9px 14px!important;border-bottom:2px solid transparent!important;margin-bottom:-1px}
    .htabs button.on{color:#132a4f!important;border-bottom-color:#e8692c!important}.hchips{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}.hchips button{all:unset;cursor:pointer;font-size:13px;padding:5px 10px;border-radius:14px;background:#fff7f2;color:#9a3412;border:1px solid #fed7aa}
    @media(max-width:760px){.hctl{grid-template-columns:1fr}.hcw{white-space:normal}.hday{display:none}}
    @media(max-width:760px){.hrow{grid-template-columns:1fr}.htop{grid-template-columns:repeat(3,minmax(0,1fr))}.htop b{font-size:22px}}
  </style>
  ${stHtml}
  <div class="hc">
    <div class="hhead"><h3>Trung tâm</h3><span class="hday">${top.map(([l, a, g]) => `<button type="button" data-go="${g}"><b>${len(a) ?? "–"}</b> ${esc(l.toLowerCase())}</button>`).join("")}</span><a href="dieu-hanh.html" class="hdh2">Phòng điều hành ›</a></div>
    <div class="hctl">${["zalo", "fb", "web"].map(id => { const p = PHONG.find(x => x.id === id), [c, why] = Lt[id], nm = { zalo: ICO_ZALO + " Zalo", fb: ICO_FB + " Facebook", web: "🌐 Web" }[id];
      const sw = id === "web" ? '<span class="hsw na">đầu não</span>' : `<button type="button" class="hsw ${STATE.CT?.[id] ? "on" : ""}" data-pane="so" title="Đổi trong Sổ người">Tự nhắn ${STATE.CT?.[id] ? "MỞ" : "TẮT"}</button>`;
      return `<div class="hcc${PANE === "ben" && STATE.ben === id ? " on" : ""}" data-ben="${id}"><div class="hct"><i class="hdot" style="background:${DOT[c]}" title="${DOTN[c]}"></i><b>${nm}</b>${sw}</div>
        <div class="hcw">${esc(why)}</div><div class="hcn">${sideNums(id, S).slice(0, 3).map(([l, a]) => `<span><b>${len(a) ?? "–"}</b> ${esc(l)}</span>`).join("")}</div></div>`; }).join("")}</div>
    <div class="htabs">${TABS.map(([k, l]) => `<button type="button" data-pane="${k}" class="${PANE === k ? "on" : ""}">${l}</button>`).join("")}</div>
    <div data-pn="ben" ${PANE === "ben" ? "" : "hidden"}><div class="hsides">
    <div class="hrow1">${(STATE.ben && order.includes(STATE.ben) ? [STATE.ben] : order).map(card).join("")}</div>
    ${sd ? `<div class="hchat" id="hChat"><h4 style="margin:0;display:flex;gap:6px;align-items:center;color:#132a4f">💬 Giao việc cho ${sd.icon} ${sd.name}<button class="btn sm" type="button" data-cclose style="margin-left:auto">Đóng ✕</button></h4>
      <div class="hlog">${hist.length ? hist.map(m => `<div class="hm ${m.who === "anh" ? "a" : "b"}">${esc(m.text)}${m.luu ? `<div style="margin-top:6px"><b>Lời dặn lâu dài, em hiểu là:</b> ${esc(m.luu)}<div style="display:flex;gap:6px;margin-top:4px">${m.saved ? '<span class="muted">✓ Đã lưu</span>' : `<button class="btn primary sm" type="button" data-lsave="${hist.indexOf(m)}" data-lall="1">Đúng, lưu cho cả Zalo – FB – Web</button><button class="btn sm" type="button" data-lsave="${hist.indexOf(m)}">Chỉ bên ${sd.name}</button><button class="btn sm" type="button" data-lno="${hist.indexOf(m)}">Không lưu</button>`}</div></div>` : ""}</div>`).join("") : `<div class="muted">Anh hỏi hoặc giao việc, ví dụ: “Sao hôm nay chưa đăng căn nào?”, “Giờ tới ưu tiên nhắn khách FB vừa tìm được”. ${sd.name} trả lời bằng số thật hôm nay.</div>`}</div>
      <div class="hin"><textarea id="hMsg" rows="2" placeholder="Nhắn cho ${sd.name}…"></textarea><button class="btn primary" type="button" data-csend>Gửi</button></div></div>` : ""}
    ${open ? `<div class="hdet" id="hDet"><h4>${open.phong.icon} ${esc(open.phong.name)} › ${esc(open.name)} <button class="btn sm" type="button" data-go="${open.go}" style="margin-left:8px">Mở mục làm việc</button></h4>
      <div class="t"><b>Nhiệm vụ:</b> ${esc(open.task)}</div>
      <div class="t" style="margin-top:6px"><b>Hôm nay:</b> ${open.today(S).map(([l, a]) => `${esc(l)} ${num(a)}`).join(" · ")}</div>
      ${(() => { // bản chốt bước 3: bấm vào việc thấy từng người, từng căn
        const nh = x => { const t = x.at || x.created_at || x.updated_at, gio = t ? new Date(+new Date(t) + 7 * 3600e3).toISOString().slice(11, 16) + " " : "";
          const ai = [x.code || x.unit_code, x.name || x.author || x.ten, x.grp || x.gname, x.kind && !/^(nao|lam)$/.test(x.kind) ? x.kind : "", x.status].filter(Boolean).map(String).join(" · ");
          const nd = String(x.body || x.need || x.note || x.comment || x.text || x.why || x.err || "").replace(/\s+/g, " ").slice(0, 140);
          return `<li>${esc(gio)}${esc(ai)}${nd ? ` <span class="muted">— ${esc(nd)}</span>` : ""}${x.url && /^https:\/\//.test(x.url) ? ` <a href="${esc(x.url)}" target="_blank" rel="noopener">mở</a>` : ""}</li>`; };
        const L = open.today(S).filter(([, a]) => Array.isArray(a) && a.length);
        return L.length ? `<div class="t" style="margin-top:6px">${L.map(([l, a]) => `<details style="margin-top:4px"><summary style="cursor:pointer"><b>${esc(l)}</b> (${a.length}) — bấm xem từng người, từng căn</summary><ul>${a.slice(0, 40).map(nh).join("")}</ul>${a.length > 40 ? `<div class="muted">… còn ${a.length - 40}, bấm "Mở mục làm việc" để xem hết</div>` : ""}</details>`).join("")}</div>` : ""; })()}
      <div class="t" style="margin-top:6px"><b>Lỗi hôm nay:</b> ${(() => { const e = open.err(S); if (e == null) return '<span class="muted">không có lỗi được ghi</span>'; if (!e.length) return "không có 👍"; return `<ul>${e.slice(0, 8).map(x => `<li>${esc(x.name || x.grp || x.author || x.phone || "")}: ${esc(String(x.err || x.note || "").slice(0, 120))}</li>`).join("")}</ul>`; })()}</div>
      <div class="t" style="margin-top:6px"><b>Lời anh dạy${memFor(open.id).length + memFor(open.phong.id).length + memFor("all").length ? "" : ": chưa có"}</b>
        <ul>${[...memFor(open.id), ...memFor(open.phong.id), ...memFor("all").slice(0, 5)].map(m => `<li>${esc(m.body)} <span class="muted">· ${VN(m.created_at)}</span> <button class="btn sm ghost" type="button" data-mdel="${m.id}">Bỏ</button></li>`).join("")}</ul></div></div>` : ""}
    </div>
    </div>
    <div data-pn="bc" ${PANE === "bc" ? "" : "hidden"}>${bcHtml.replace('<details class="bcngay"', '<details class="bcngay" open')}</div>
    <div data-pn="viec" ${PANE === "viec" ? "" : "hidden"}>
    ${(() => { if (W == null) return '<div class="hp"><h4>📅 Việc chờ anh</h4><div class="na">chưa có số</div></div>';
      const C = W.filter(isCan), K = W.filter(x => !isCan(x));
      const row = (x, i) => { const z = zLink(x); return `<div class="cw-r" data-cwr="${esc(x.conv || "")}"><div class="cw-t">${String(x.conv || "").startsWith("fb:") || String(z || "").includes("m.me") ? ICO_FB + " " : x.conv || z ? ICO_ZALO + " " : ""}${x.icon} ${x.name ? `<b>${esc(x.name)}</b>: ` : ""}${esc(tomTat(x))}</div><div class="cw-b">${z ? `<a class="btn sm" href="${esc(z)}" target="_blank" rel="noopener">${z.includes("m.me") ? ICO_FB + " Messenger" : ICO_ZALO + " Zalo"}</a>` : ""}${x.conv ? `<button class="btn sm ghost" type="button" data-hoso="${esc(x.conv)}">Hồ sơ</button>` : `<button class="btn sm ghost" type="button" data-go="${x.go}">Xem</button>`}<button class="btn sm ghost" type="button" data-cwok="${W.indexOf(x)}">Xong</button></div></div>`; };
      return `${nGan || STATE.ZIN ? `<div class="hchips">${nGan ? `<button type="button" data-pane="gan">🏷 ${nGan} người mới chờ gắn loại</button>` : ""}${STATE.ZIN ? `<button type="button" data-pane="zin">📥 ${STATE.ZIN} tin nhóm Zalo chờ xem</button>` : ""}</div>` : ""}<div class="hp cw"><h4>Việc của anh <span class="muted" style="font-weight:500">(${C.length})</span><button class="btn sm" type="button" data-go="ops" style="margin-left:auto">📈</button></h4>
        ${C.length ? C.slice(0, 12).map(row).join("") : '<div class="muted">Không có hẹn xem / chốt / cọc nào chờ anh 👍</div>'}
        ${K.length ? `<details class="cw-k"><summary>Việc khác trợ lý đang lo (${K.length})</summary>${K.slice(0, 20).map(row).join("")}</details>` : ""}</div>`; })()}
    </div>
    <div data-pn="gan" ${PANE === "gan" ? "" : "hidden"}>
    ${(STATE.GAN || []).length ? `<div class="hp"><h4>🏷 Người mới chờ anh gắn loại <span class="muted" style="font-weight:500">(${STATE.GAN.length}) — bấm 1 nút, trợ lý nhớ luôn và đổi tên gợi nhớ Zalo</span></h4>
      ${STATE.GAN.map((g, i) => `<div class="cw-r"><div class="cw-t">${esc(g.body)}</div><div class="cw-b">${[["sales", "", "Sale"], ["chu", "", "CN"], ["khach", "mua", "KM"], ["khach", "thue", "KT"], ["khac", "", "Trắng"]].map(([w, d, l]) => `<button class="btn sm${g.ref?.doan === w && (!d || g.ref?.deal === d) ? " primary" : ""}" type="button" data-gan="${i}" data-w="${w}" data-dl="${d}">${l}</button>`).join("")}${g.ref?.conv ? `<button class="btn sm ghost" type="button" data-hoso="${esc(g.ref.conv)}">Hồ sơ</button>` : ""}</div></div>`).join("")}</div>` : ""}
    </div>
    <div data-pn="zin" ${PANE === "zin" ? "" : "hidden"}>${STATE.ZIN ? `<div class="hp" style="display:flex;gap:8px;align-items:center;justify-content:space-between;flex-wrap:wrap"><span>📥 <b>${STATE.ZIN}</b> tin nhóm Zalo trợ lý chưa chắc nhập căn, anh xem giúp</span><button class="btn sm" type="button" data-zin="1">Xem</button></div>` : ""}</div>
    <div data-pn="ht" ${PANE === "ht" ? "" : "hidden"}><div class="hp" id="htBox"><div class="muted">Đang tải hội thoại…</div></div></div>
    <div data-pn="so" ${PANE === "so" ? "" : "hidden"}><div class="hp" id="soBox"><div class="muted">Đang tải sổ người…</div></div></div>
    <style>.cw-r{display:flex;flex-wrap:wrap;gap:6px;align-items:center;justify-content:space-between;padding:8px 0;border-top:1px solid var(--line)}.cw-t{flex:1 1 260px;font-size:14px;line-height:1.4}.cw-b{display:flex;gap:6px}.cw-b .btn{min-height:34px}.cw-f{flex-basis:100%}.cw-k summary{cursor:pointer;padding:8px 0;color:var(--muted)}</style>
  </div>`;
  import("./hoi-thoai.js?v=20270106x").then(m => m.loadHoiThoai(box.querySelector("#htBox"), { toast })).catch(() => {});   // 26/12 18h20 anh: hội thoại thu gọn, nhắn thẳng từ web
  const soLoad = () => { const b = box.querySelector("#soBox"); if (b && !b.dataset.ok) { b.dataset.ok = 1; import("./so-nguoi.js?v=20270106x").then(m => m.loadSoNguoi(b, { toast })).catch(er => { b.textContent = "Chưa tải được sổ người: " + er.message; }); } };   // 31/12 bước 1 bản chốt
  if (PANE === "so") soLoad();
  const re = () => loadCenter(box, { go, toast });
  box.querySelector(".hsides")?.addEventListener("toggle", e => { STATE.sidesOpen = e.target.open; });
  box.onclick = async e => {
    const bn = !e.target.closest("[data-pane]") && e.target.closest("[data-ben]")?.dataset.ben;
    if (bn) { if (STATE.pane === "ben" && STATE.ben === bn) { STATE.pane = "viec"; STATE.ben = null; } else { STATE.pane = "ben"; STATE.ben = bn; STATE.vtOpen = bn; } STATE.side = null; STATE.open = null; try { sessionStorage.setItem("q9CPane", STATE.pane); } catch {} return re(); }
    const pn = e.target.closest("[data-pane]")?.dataset.pane;
    if (pn) { STATE.pane = pn; try { sessionStorage.setItem("q9CPane", pn); } catch {} if (STATE.pane !== "ben") { STATE.side = null; STATE.open = null; }
      box.querySelectorAll(".htabs [data-pane]").forEach(b => b.classList.toggle("on", b.dataset.pane === STATE.pane)); box.querySelectorAll(".hcc.on").forEach(b => b.classList.remove("on"));
      box.querySelectorAll("[data-pn]").forEach(d => { d.hidden = d.dataset.pn !== STATE.pane; }); if (pn === "so") soLoad(); return; }
    const stOk = e.target.closest("[data-st-ok]")?.dataset.stOk, stNo = e.target.closest("[data-st-no]")?.dataset.stNo;
    if (stOk || stNo) { e.preventDefault();
      if (stOk) { const o = JSON.parse(ST.body), pick = [...box.querySelectorAll("[data-stm]")].filter(x => x.checked).map(x => o.muc[+x.dataset.stm]).filter(Boolean);
        const old = (await sb.from("ai_memory").select("id").like("body", "[Trợ lý của anh] Sổ tay%")).data || [];
        if (old.length) await sb.from("ai_memory").update({ active: false }).in("id", old.map(x => x.id));
        if (o.giong) await sb.rpc("ai_mem_add", { p_body: "[Trợ lý của anh] Sổ tay – giọng anh khi nhắn khách/chủ/sales: " + o.giong, p_kind: "luat", p_scope: "admin" });
        for (const m of pick) await sb.rpc("ai_mem_add", { p_body: `[Trợ lý của anh] Sổ tay – ${({ khach: "khách", chu: "chủ nhà", sales: "sales" }[m.doi_tuong] || m.doi_tuong)} – ${m.tinh_huong}: ${m.cach_lam}${(m.mau || []).length ? " Mẫu: " + m.mau.join(" / ") : ""}`.slice(0, 1500), p_kind: "luat", p_scope: "admin" });
        toast?.(`Đã duyệt ${pick.length} mục: Zalo và FB làm theo từ tin kế tiếp`); }
      await sb.from("assist_log").update({ done: true, ref: { duyet: !!stOk } }).eq("id", +(stOk || stNo)); return re(); }
    const ok = e.target.closest("[data-cwok]")?.dataset.cwok; if (ok != null) { const x = (STATE.W || [])[+ok]; if (!x) return;
      // 28/12 anh: bấm Xong là xong luôn, không tải lại cả trang (dòng biến mất ngay, số trên mục giảm)
      const r = e.target.closest(".cw-r"); if (r) r.hidden = true; const bd = box.querySelector('[data-pane="viec"] b'), n0 = bd ? +bd.textContent : 0;
      if (bd && isCan(x)) { if (n0 > 1) bd.textContent = n0 - 1; else bd.hidden = true; }
      const q = x.conv ? sb.from("zalo_chat").update({ escalate: false, why: "Xong: anh đã xử lý " + new Date().toISOString() }).eq("conv", x.conv) : x.log ? sb.from("assist_log").update({ done: true }).eq("id", x.log.id) : x.lead ? sb.from("leads").update({ call_me: false }).eq("id", x.lead) : null;
      const { error } = q ? await q : {};
      if (error) { if (r) r.hidden = false; if (bd) { bd.textContent = n0; bd.hidden = false; } return toast?.("Chưa lưu được, anh bấm lại: " + error.message); }
      r?.remove(); toast?.("Đã xong"); return; }
    const hsv = e.target.closest("[data-hoso]")?.dataset.hoso; if (hsv) { const r = e.target.closest(".cw-r"), had = r.querySelector(".cw-hs"); if (had) { if (!had.dataset.wait) had.remove(); return; }
      r.insertAdjacentHTML("beforeend", '<div class="cw-hs" data-wait="1" style="flex-basis:100%;font-size:13px;color:#5b6575">Đang mở hồ sơ…</div>');
      const { hoSo } = await import("./zalo-nhap.js?v=20270106x"); const h = await hoSo(hsv).catch(() => null); r.querySelector(".cw-hs[data-wait]")?.remove(); if (!h) return toast?.("Chưa đọc được hồ sơ");
      const W2 = { khach: "Khách", chu: "Chủ nhà", sales: "Sales", nha: "Người nhà MTG", khac: "Khác" };
      r.insertAdjacentHTML("beforeend", `<div class="cw-hs" style="flex-basis:100%;background:var(--bg2,#f6f7f9);border-radius:8px;padding:8px;font-size:13.5px;line-height:1.5">
        <b>${esc(h.name)}</b> · ${esc(W2[h.who] || h.who || "chưa rõ")}${h.phone ? ` · ${esc(h.phone)}` : ""}<br>
        <b>Cần:</b> ${esc(h.need || "chưa rõ")}<br><b>Xưng hô:</b> ${esc(h.goi)}<br>
        <b>Căn đã gửi/nhắc:</b> ${h.sent.length ? esc(h.sent.slice(-10).join(", ")) : "chưa có"}<br><b>Bước tiếp:</b> ${esc(h.buoc || "—")}
        <div style="margin-top:6px">${h.recent.map(m => `<div>${m.dir === "in" ? "👤" : m.bot ? "🤖" : "🧑‍💼"} ${esc(m.text.slice(0, 140))}</div>`).join("")}</div></div>`); return; }
    const ga = e.target.closest("[data-gan]"); if (ga) { const g = STATE.GAN[+ga.dataset.gan]; if (!g) return;
      const r = ga.closest(".cw-r"); if (r) r.hidden = true; const bd = box.querySelector('[data-pane="gan"] b'), n0 = bd ? +bd.textContent : 0; if (bd) { if (n0 > 1) bd.textContent = n0 - 1; else bd.hidden = true; }
      toast?.("Đã gắn " + ga.textContent + " cho " + g.ref.name);
      const { ganLoai } = await import("./zalo-nhap.js?v=20270106x"); const err = await ganLoai(g.id, g.ref.conv, g.ref.name, ga.dataset.w, ga.dataset.dl || "").then(() => null, e2 => e2);
      if (err) { if (r) r.hidden = false; if (bd) { bd.textContent = n0; bd.hidden = false; } return toast?.("Chưa gắn được, anh bấm lại: " + err.message); }
      r?.remove(); return; }
    if (e.target.closest("[data-zin]")) return go?.("zin");
    const bs = e.target.closest("[data-bsua]")?.dataset.bsua; if (bs != null) { const f = box.querySelector(`[data-bf="${bs}"]`); f.hidden = !f.hidden; f.querySelector("textarea")?.focus(); return; }
    const bv = e.target.closest("[data-bsave]")?.dataset.bsave; if (bv != null) { const b = STATE.BOT[+bv], t = box.querySelector(`[data-bf="${bv}"] textarea`).value.trim(); if (!t) return toast?.("Anh gõ câu đúng trước");
      const cut = x => String(x).replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***").replace(/\s+/g, " ").replace(/"/g, "'").slice(0, 300);
      const { error } = await sb.rpc("ai_mem_add", { p_body: `Anh sửa câu trợ lý: HỌ nhắn "${cut(b.ho)}" → ANH trả lời "${cut(t)}" (trợ lý từng viết "${cut(b.body).slice(0, 160)}" là SAI, đừng viết vậy). Gặp tình huống giống thì làm y như anh.`, p_kind: "mau", p_scope: "admin" });
      if (error) return toast?.("Chưa lưu được: " + error.message);
      await sb.from("zalo_chat_log").upsert({ conv: b.conv, dir: "note", ext: "sua:" + b.id, at: new Date().toISOString(), body: "✍️ Anh sửa: " + t.slice(0, 500) }, { onConflict: "conv,ext" });
      toast?.("Đã lưu. Lần sau tình huống giống, trợ lý nhắn theo câu anh"); return re(); }
    const vt = e.target.closest("[data-vt]")?.dataset.vt; if (vt) { STATE.open = STATE.open === vt ? "" : vt; await re(); box.querySelector("#hDet")?.scrollIntoView({ block: "nearest", behavior: "smooth" }); return; }
    const vtt = e.target.closest("[data-vtt]")?.dataset.vtt; if (vtt) { STATE.vtOpen = STATE.vtOpen === vtt ? "" : vtt; if (!STATE.vtOpen) STATE.open = ""; return re(); }
    const sdd = e.target.closest("[data-side]")?.dataset.side; if (sdd) { STATE.side = sdd; await re(); const c = box.querySelector("#hChat"); c?.scrollIntoView({ block: "nearest", behavior: "smooth" }); c?.querySelector("#hMsg")?.focus(); return; }
    if (e.target.closest("[data-cclose]")) { STATE.side = ""; return re(); }
    const g = e.target.closest("[data-go]")?.dataset.go; if (g) return go?.(g);
    const gd = e.target.closest("[data-gdone]")?.dataset.gdone; if (gd) { const x = STATE.GIAO.find(y => String(y.id) === gd);
      await sb.from("assist_log").update({ done: true }).eq("id", gd); if (x?.ref?.mem) await sb.from("ai_memory").delete().eq("kind", "luat").eq("body", x.ref.mem).then(() => {}, () => {});
      toast?.("Đã đánh dấu xong"); return re(); }
    const md = e.target.closest("[data-mdel]")?.dataset.mdel;
    if (md) { if (!confirm("Bỏ lời dạy này?")) return; await sb.from("ai_memory").delete().eq("id", md); toast?.("Đã bỏ lời dạy"); return re(); }
    const ls = e.target.closest("[data-lsave]")?.dataset.lsave, ln = e.target.closest("[data-lno]")?.dataset.lno;
    if (ls != null || ln != null) { const m = (STATE.chat[STATE.side] || [])[+(ls ?? ln)]; if (!m) return;
      if (ln != null) { m.luu = ""; return re(); }
      const sc = e.target.closest("[data-lall]") ? "all" : STATE.side;   // 1 bộ não: "cả 3 bên" = [Trợ lý của anh], Zalo/FB/Web đều đọc
      const { error } = await sb.rpc("ai_mem_add", { p_body: tagOf(sc) + " " + m.luu.slice(0, 1000), p_kind: "luat", p_scope: "admin" });
      if (error) return toast?.("Chưa lưu được: " + error.message);
      m.saved = true; toast?.(sc === "all" ? "Đã lưu: cả Zalo, FB, Web cùng làm theo" : "Đã lưu lời dặn cho " + tagOf(sc).replace(/[[\]]/g, "")); return re(); }
    if (e.target.closest("[data-csend]")) {
      const ta = box.querySelector("#hMsg"), t = ta.value.trim(), side = STATE.side; if (!t) return;
      const H = STATE.chat[side] = STATE.chat[side] || []; H.push({ who: "anh", text: t }); H.push({ who: side, text: "…" }); await re();
      const facts = factsFor(side, STATE.S, STATE.Lt, STATE.GIAO, STATE.D);
      const mem = [...memFor(side), ...PHONG.find(p => p.id === side).vt.flatMap(v => memFor(v.id)), ...memFor("all")].slice(0, 30).map(m => m.body);
      const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "giao", side, facts, mem, hist: H.slice(-12, -1).map(m => ({ who: m.who === "anh" ? "anh" : "em", text: String(m.text).slice(0, 800) })) } }).catch(e => ({ error: e }));
      H.pop();
      if (error || !data?.reply) { H.push({ who: side, text: "Em chưa trả lời được (trợ lý lỗi), anh gửi lại giúp em." }); return re(); }
      const m = { who: side, text: data.reply + (data.nhan ? `\n\n✅ Em nhận việc: ${data.nhan}` : ""), luu: data.luu || "" }; H.push(m);
      if (data.nhan) {   // việc anh giao: ghi để thẻ hiện "Việc anh giao", và ghi vào bộ nhớ luật để trợ lý bên đó đọc khi soạn tin; anh bấm ✓ Xong thì bỏ
        const day = new Date().toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit" });
        const mb = `${tagOf(side)} Việc anh giao ${day}: ${String(data.nhan).slice(0, 400)}`;
        await sb.rpc("ai_mem_add", { p_body: mb, p_kind: "luat", p_scope: "admin" }).then(() => {}, () => {});
        await sb.from("assist_log").insert({ kind: "giao", body: String(data.nhan).slice(0, 400), ref: { side, asked: t.slice(0, 300), mem: mb }, done: false }).then(() => {}, () => {}); }
      return re(); }
  };
  box.onkeydown = e => { if (e.target.id === "hMsg" && e.key === "Enter" && !e.shiftKey) { e.preventDefault(); box.querySelector("[data-csend]")?.click(); } };
}

/* 25/12 18h40 anh dặn: sau 22h lịch chạy xong, trợ lý tổng phải BÁO CÁO 1 NGÀY kết quả Zalo – Web – FB.
   Dùng đúng số của Trung tâm (fetchAll/compute) để mọi chỗ cùng 1 số. */
export async function dailyReport() {
  const P = period("hom_nay");
  const [D, W, CH] = await Promise.all([fetchAll(P.from, P.to), choAnh().catch(() => null),
    sb.from("assist_log").select("id", { count: "exact", head: true }).eq("kind", "chan").gte("at", P.from.toISOString()).then(r => r.count || 0)]);
  const S = compute(D, P.from, P.to);
  S.fit = (await sb.from("assist_log").select("id").eq("kind", "fit").gte("at", P.from.toISOString()).limit(500)).data || [];
  const Lt = lights(D, S, W), n = a => len(a) ?? 0, hen = W ? W.filter(x => x.k === "hen") : [], henK = hen.filter(x => !["chu", "sales"].includes(x.who) && !/^(cn\b|[a-z]{1,3}\d{1,2}[a-z]?\.?\d)/i.test(x.name || ""));   // 02/01/2027: chủ căn S305.3310 bị tính là khách hẹn xem
  const day = new Date().toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit" });
  const fbp = D.fbp || [], k = x => fbp.filter(p => p.kind === x).length;
  const ZS = S.zSent || [], hoi = ZS.filter(o => o.kind === "hoi_lai").length, kt = ZS.filter(o => o.kind === "khai_thac").length;
  // 27/12 18h34–18h36 anh: "số liệu nhiều quá mà kết quả thì không có" → báo cáo theo PHÒNG → VỊ TRÍ: làm gì, RA KẾT QUẢ GÌ, đạt/chưa đạt, vì sao (1–2 dòng/vị trí).
  // Đầu báo cáo là KẾT QUẢ theo người: khách nào mai đi xem, căn nào, giờ nào; không ai thì ghi 0 và ai gần tới bước đó nhất.
  const zl = [...(D.zlog || [])].sort((a, b) => String(a.at).localeCompare(String(b.at))), inAfter = (conv, t) => zl.some(m => m.dir === "in" && m.conv === conv && (!t || String(m.at) > String(t)));
  const repOf = arr => new Set(arr.filter(o => o.conv && inAfter(o.conv, o.sent_at)).map(o => o.conv)).size;
  const kd = x => ZS.filter(o => o.kind === x), G = ZS.filter(o => ["cham", "hua"].includes(o.kind) && /can\.html|🏠/.test(o.body || ""));
  const gRep = new Set(G.filter(o => o.conv && inAfter(o.conv, o.sent_at)).map(o => o.conv));
  const gNames = [...new Set(G.filter(o => gRep.has(o.conv)).map(o => o.name || o.ref?.name).filter(Boolean))];
  const { data: ZC } = await sb.from("zalo_chat").select("conv,name,why,escalate,last_in_at,last_in,who").gte("last_in_at", P.from.toISOString()).limit(500);
  const xongA = c => { const m = String(c.why || "").match(/^Xong: anh đã xử lý (\S+)/); return m && !(new Date(c.last_in_at) > new Date(m[1])); };   // 28/12: anh đã bấm Xong, chưa có tin mới → không tính đang chờ
  const cho = (ZC || []).filter(c => !/^fb:|^g-/.test(c.conv) && !xongA(c) && !/tự nói chuyện|CHÀO CĂN|ngoài lề|không phải việc|\bMTG\b|bỏ qua/i.test(c.why || "") && zl.filter(m => m.conv === c.conv && m.dir !== "note").slice(-1)[0]?.dir === "in" && Date.now() - new Date(c.last_in_at) > 30 * 60e3);
  const choAnhN = cho.filter(c => c.escalate).length, choBo = cho.length - choAnhN;
  const ok = (cond, why) => cond ? "✅ Đạt" : "❌ Chưa đạt" + (why ? ": " + why : "");
  const fbc = fbp.filter(p => p.comment && p.status === "done"), fbib = fbp.filter(p => /Đã nhắn riêng/.test(p.note || "")).length;
  const ktA = kd("khai_thac"), hl = kd("hoi_lai"), ch = kd("cham"), ktRep = repOf(ktA), hlRep = repOf(hl), chRep = repOf(ch);
  // 27/12 18h39 anh "tạm ổn" 5 vị trí: mỗi vị trí Đạt/Chưa đạt + Làm / Ra / Vướng (số việc chỉ đi kèm, kết quả lên trước)
  const hoiBai = fbp.filter(p => /^\[Bình luận dưới bài MÌNH đăng/.test(p.body || "") && p.kind === "khach_tim");
  // 27/12 18h41: chỉ tính khách/chủ THẬT (bỏ sales nhận nhầm); chủ "đạt" khi đã báo GIÁ RÕ, không phải chỉ trả lời
  const salesC = new Set(((await allRows(() => sb.from("zalo_chat").select("conv").eq("who", "sales").like("conv", "fb:%").order("conv"), 2000)).data || []).map(r => r.conv));
  const fbIn = new Set(zl.filter(m => m.dir === "in" && /^fb:/.test(m.conv) && !salesC.has(m.conv)).map(m => m.conv)).size;
  const phK = fbp.filter(p => p.phone && p.kind === "khach_tim").length, phC = fbp.filter(p => p.phone && p.kind === "chu_dang").length;
  const ktConv = [...new Set(ZS.filter(o => o.kind === "khai_thac" && o.conv).map(o => o.conv))];
  const giaRo = new Set(ktConv.length ? (((await allRows(() => sb.from("zalo_chat_log").select("conv,body").eq("dir", "in").in("conv", ktConv).gte("at", P.from.toISOString()).order("id", { ascending: false }), 2000)).data || [])
    .filter(m => /\d+([.,]\d+)?\s*(tỷ|ty|tỉ|tr\b|triệu|trieu|m\b)/i.test(m.body || "")).map(m => m.conv)) : []);
  const chuCho = cho.filter(c => /^cn\b|^chủ\b/i.test(c.name || "")), khCho = cho.filter(c => !/^cn\b|^chủ\b|^sales?\b/i.test(c.name || ""));
  const nm = A => A.slice(0, 3).map(c => String(c.name || "").replace(/(?:\+?84|0)\d{8,10}/g, "").trim()).filter(Boolean).join(", ");
  const V = (t, ra, lam, vuong) => `${t} — ${ra[0] ? "✅ Đạt" : "❌ Chưa đạt"}\n   Ra: ${ra[1]}\n   Làm: ${lam}` + (vuong ? `\n   Vướng: ${vuong}` : "");
  const L = [
    `📊 BÁO CÁO NGÀY ${day}`,
    hen.length ? `📅 Hẹn xem/chốt: ${hen.length}\n` + hen.map(x => `   - ${x.name || "?"}: ${String(x.text || "").replace(/\s+/g, " ").slice(0, 160)}`).join("\n")
      : `📅 Mai đi xem: 0.` + (gNames.length ? ` Gần nhất: ${gNames.slice(0, 4).join(", ")}.` : ` Chưa khách nào tới bước chọn căn.`),
    ``,
    V("1️⃣ FB tìm người", [phK + phC + fbIn > 0, `SĐT khách thật ${phK}, chủ thật ${phC}; ${fbIn} khách/chủ trả lời Messenger (không tính sales)`],
      `bình luận ${fbc.length} bài, nhắn riêng ${fbib} người`, phK + phC + fbIn ? "" : "chưa khách/chủ thật nào chịu nói chuyện"),
    V("2️⃣ FB đăng căn", [hoiBai.length > 0, `${hoiBai.length} khách hỏi dưới bài mình đăng`], `${n(S.fbPost)} bài, ${n(S.fboOk)} lượt nhóm`, hoiBai.length ? "" : "đăng nhiều nhưng chưa ai hỏi"),
    V("3️⃣ Zalo làm với chủ", [giaRo.size > 0, `${giaRo.size} chủ đã báo giá rõ (${ktRep}/${ktA.length} chủ có trả lời)`], `hỏi khai thác ${ktA.length} chủ, hỏi còn/hết ${hl.length} tin (${hl.reduce((s, o) => s + ((o.ref?.u || []).length || 1), 0)} căn, ${hlRep} trả lời)`,
      chuCho.length ? `${chuCho.length} chủ đã trả lời mà chưa ai nhắn tiếp (${nm(chuCho)})` : ""),
    V("4️⃣ Zalo chăm khách", [henK.length > 0, `${henK.length} khách hẹn xem; ${chRep}/${ch.length} khách trả lời tin chăm`], `nhắn chăm ${ch.length} khách, trợ lý trả lời ${n(S.zBotConv)} người`,
      // 27/12 22h: tách người chờ thành (a) không cần trả lời, (b) việc của anh, (c) trợ lý phải trả lời → anh biết bao nhiêu là thật
      (() => { if (!khCho.length) return ""; const XG = /^\s*(ok(e|ê|ay)?|oki|dạ|vâng|ừ|được|đc|cảm ơn|cám ơn|thanks?|kk+|haha+|:\)+|👍|🙏)[\s.!,ạ]*$|^ok,? (thoải mái|nha|nhé)/i, VA = /^\[(cuộc gọi|tin thoại)|tho[ạa]i|g[ọo]i điện|h[ẹe]n|c[ọo]c|ch[ốo]t|gi[ảa]m|k[ýy] h[đd]/i;
        const a = khCho.filter(c => XG.test(String(c.last_in || "").trim()) || c.who === "sales" && !/\?/.test(c.last_in || "")), b = khCho.filter(c => !a.includes(c) && VA.test(String(c.last_in || "") + " " + String(c.why || ""))), cc = khCho.filter(c => !a.includes(c) && !b.includes(c));
        return `${khCho.length} người nhắn >30 phút: ${cc.length} trợ lý phải trả lời${cc.length ? " (" + nm(cc) + ")" : ""}, ${b.length} việc của anh${b.length ? " (" + nm(b) + ")" : ""}, ${a.length} không cần trả lời`; })()),
    V("5️⃣ Web ghép căn", [gRep.size > 0, `${gRep.size} khách trả lời sau khi nhận căn`], `gửi căn hợp ${G.length} lần; chốt chặn giữ lại ${CH} tin sai luật`, G.length ? (gRep.size ? "" : "khách chưa trả lời") : "chưa ghép được căn nào"),
    ``,
    `📦 Nhập hàng: ${n(S.zNew)} căn mới, web còn ${n(S.uOk)} căn.` + (W && W.length ? ` 👉 Chờ anh: ${W.length} (${W.slice(0, 3).map(x => x.name).filter(Boolean).join(", ")}${W.length > 3 ? "…" : ""})` : "")];
  return L.join("\n");
}

/* 25/12 18h37 anh duyệt TRỢ LÝ TỔNG: ô 🤖 Trợ lý ở mọi trang (Admin) hỏi việc vận hành / giao việc / dặn → 1 bộ não nắm cả FB – Web – Zalo. */
export const isOpsQ = q => /\b(fb|facebook|zalo|messenger|ti[ệe]n [íi]ch|l[ỗo]i|k[ếe]t qu[ảa]|b[áa]o c[áa]o|ch[ỉi] ti[êe]u|h[ôo]m nay|gi[ờo] (n[àa]y|fb|zalo)|đ[ăa]ng b[àa]i|b[ìi]nh lu[ậa]n|h[ỏo]i l[ạa]i|nh[ắa]n|tr[ựu]c tin|d[ặa]n|giao vi[ệe]c|vi[ệe]c ch[ờo]|t[ạa]i sao|sao (k|kh[ôo]ng|ch[ưu]a)|đang l[àa]m g[ìi]|ch[ạa]y)/i.test(String(q || ""))
  && !/^\s*(t[ìi]m|c[ầa]n (thu[êe]|mua|b[áa]n)|kh[áa]ch (c[ầa]n|t[ìi]m))|\b\d\s*pn\b|studio|\b(t[ỷy]|tri[ệe]u|tr)\b/i.test(String(q || ""));
// 25/12 22h anh hỏi "từ 5h chiều đến giờ" mà trợ lý lấy số 1 giờ (2 bài thay vì 4) → đưa số từng giờ
function byHour(D) {
  const H = x => x ? +new Date(x).toLocaleString("en-US", { timeZone: "Asia/Ho_Chi_Minh", hour: "numeric", hour12: false }) % 24 : -1, M = {};
  const add = (h, k) => { if (h < 0) return; (M[h] = M[h] || {})[k] = (M[h][k] || 0) + 1; };
  (D.fbo || []).filter(x => x.status === "ok" && x.note !== "Thêm nhóm cùng bài").forEach(x => add(H(x.at), "FB đăng bài"));
  (D.fbp || []).forEach(p => { const h = H(p.created_at); add(h, "FB đọc bài"); if (p.kind === "khach_tim") add(h, "FB bài khách tìm"); if (p.kind === "chu_dang") add(h, "FB chính chủ"); if (p.phone && ["khach_tim", "chu_dang"].includes(p.kind)) add(h, "FB SĐT khách/chủ"); });
  (D.fbp || []).filter(p => p.comment && p.status === "done").forEach(p => add(H(p.updated_at || p.created_at), "FB bình luận"));
  (D.zout || []).filter(x => x.status === "sent").forEach(x => add(H(x.sent_at), "Zalo tin chủ động"));
  (D.zlog || []).filter(x => x.dir === "out" && /^bot:/.test(x.ext || "")).forEach(x => add(H(x.at), "Zalo trợ lý trả lời"));
  const t0 = +new Date(new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" }) + "T00:00:00+07:00");
  (D.units || []).filter(u => u.created_at && +new Date(u.created_at) >= t0).forEach(u => add(H(u.created_at), "Căn mới nhập"));
  return Object.keys(M).map(Number).sort((a, b) => a - b).map(h => `${h}h: ` + Object.entries(M[h]).map(([k, v]) => `${k} ${v}`).join(", ")).join(" | ") || "chưa có";
}
/* 25/12 22h14 anh: "đào tạo Zalo, FB cách chăm khách & chủ nhà… phiên bản thứ 2 của anh" → đọc hội thoại Zalo anh TỰ nhắn, máy chủ rút sổ tay theo tình huống, anh duyệt ở Trung tâm */
export async function buildSoTay({ exclude = [], save = false } = {}) {
  const out = (await allRows(() => sb.from("zalo_chat_log").select("conv").eq("dir", "out").not("ext", "like", "bot:%").order("id", { ascending: false }), 5000)).data || [];
  const C = [...new Set(out.map(x => x.conv))].filter(c => !exclude.includes(c) && !/^g-/.test(c));
  // 26/12: tin trợ lý/lịch gửi qua zalo_out cũng là BOT (trước chỉ nhận ext bot:) → không học giọng máy
  const ZB = ((await allRows(() => sb.from("zalo_out").select("body").eq("status", "sent").not("body", "is", null).order("id", { ascending: false }), 3000)).data || []).map(x => String(x.body).replace(/\s+/g, " ").trim()).filter(b => b.length > 8);
  const isZB = t => { const k = String(t || "").replace(/\s+/g, " ").trim(); return k.length > 8 && ZB.some(b => b.includes(k) || k.includes(b.slice(0, 60))); };
  const meta = Object.fromEntries(((await sb.from("zalo_chat").select("conv,who,need").in("conv", C)).data || []).map(r => [r.conv, r]));
  const L = []; for (let i = 0; i < C.length; i += 20) { const { data } = await allRows(() => sb.from("zalo_chat_log").select("conv,dir,body,at,ext").in("conv", C.slice(i, i + 20)).in("dir", ["in", "out"]).order("at"), 3000); L.push(...(data || [])); }
  const mask = t => String(t || "").replace(/(?:\+?84|0)\d[\d .]{7,11}\d/g, "***").replace(/\s+/g, " ").slice(0, 220);
  const blocks = C.map(c => { const m = meta[c] || {}; const rows = L.filter(x => x.conv === c).slice(-40).map(x => (x.dir === "in" ? "H: " : /^bot:/.test(x.ext || "") || isZB(x.body) ? "BOT: " : "A: ") + mask(x.body));
    return `### ${m.who || "?"} | ${mask(m.need).slice(0, 80)}\n` + rows.join("\n"); });
  const parts = []; let cur = ""; for (const b of blocks) { if (cur.length + b.length > 42000 && cur) { parts.push(cur); cur = ""; } cur += b + "\n\n"; } if (cur) parts.push(cur);
  const R = []; for (const t of parts.slice(0, 3)) { const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "sotay", text: t } }); if (!error && data && !data.error) R.push(data); }
  if (!R.length) return { error: "Máy chủ chưa soạn được sổ tay" };
  const muc = []; for (const r of R) for (const m of r.muc || []) if (!muc.some(x => x.doi_tuong === m.doi_tuong && x.tinh_huong === m.tinh_huong)) muc.push(m);
  const body = JSON.stringify({ n: C.length, giong: R.map(r => r.giong).filter(Boolean)[0] || "", muc: muc.slice(0, 24) });
  await sb.from("assist_log").insert({ kind: "sotay", body, done: false });
  if (save && muc.length) {   // 26/12 anh: "trợ lý tổng tự học được và thay thế anh" → sổ tay vào bộ nhớ chung (mọi lần soạn tin đều đọc); bản cũ tắt, không xoá
    await sb.from("ai_memory").update({ active: false }).like("body", "[Sổ tay cách anh làm]%");
    const G = R.map(r => r.giong).filter(Boolean)[0]; if (G) await sb.rpc("ai_mem_add", { p_body: "[Sổ tay cách anh làm] GIỌNG: " + String(G).slice(0, 600), p_kind: "luat", p_scope: "admin" });
    for (const m of muc.slice(0, 24)) await sb.rpc("ai_mem_add", { p_body: `[Sổ tay cách anh làm] ${m.doi_tuong} · ${m.tinh_huong}: ${m.cach_lam}${(m.mau || []).length ? " | Anh nhắn: " + m.mau.slice(0, 2).map(x => "«" + x + "»").join(" ") : ""}`.slice(0, 700), p_kind: "luat", p_scope: "admin" });
  }
  return { n: C.length, muc: muc.length, list: muc };
}
// 27/12 0h05 anh: "chờ nhận việc: anh giao việc trực tiếp cho não, nhận thì điều phối cho vị trí phù hợp làm" (Phòng điều hành)
// vtOf: việc anh giao thuộc vị trí nào (khoá trùng các vòng ở dieu-hanh.html)
export function vtOf(t, side) {
  const x = String(t || "").toLowerCase();
  const R = [["soat", /rà soát|thiếu (thông tin|ảnh|hướng|view)|bổ sung căn/], ["ghep", /ghép|gửi căn (cho|tới) khách|căn hợp/], ["chu", /khai thác|ttm|chủ nhà/],
    ["hoi", /hỏi lại|còn hay hết|còn\/hết|tới hạn/], ["nhap", /nhập (hàng|căn)|an tín gia|nhóm nguồn/], ["fbd", /đăng (căn|bài)|marketplace/],
    ["fbn", /dạo nhóm|bình luận|lướt|bài khách|messenger/], ["cham", /chăm|bám khách|khách cũ/], ["tra", /trả lời|tin nhắn tới|inbox/]];
  for (const [k, re] of R) if (re.test(x)) return k;
  return side === "fb" ? "fbn" : side === "zalo" ? "tra" : "soat";
}
// Giao việc từ Phòng điều hành: ghi "chờ nhận" ngay → não đọc, nhận việc → gắn vị trí; không phải việc thì trả lời và đóng
// 27/12 0h14 anh: "não tự đề xuất làm sao các vị trí công việc làm hiệu quả và có kết quả tốt nhất" → 4 tiếng/lần (8h–22h, tro-ly-anh tick)
// hoặc anh bấm "Đề xuất lại" ở Phòng điều hành. Anh bấm "Làm" thì đề xuất thành việc giao (giaoNao). Lưu assist_log kind "dexuat".
export const VT_TEN = { nhap: "Nhập hàng", tra: "Trả lời tin", chu: "Khai thác chủ", hoi: "Hỏi còn/hết", cham: "Chăm khách", fbd: "FB đăng căn", fbn: "FB dạo nhóm", ghep: "Ghép căn → khách", soat: "Rà soát căn" };
export async function deXuat() {
  const facts = await tongFacts();
  const q = `Em là não điều phối. Dựa vào SỐ LIỆU THẬT (hôm nay + báo cáo các ngày trước), tìm vị trí nào đang làm nhiều mà ít kết quả, vị trí nào đang đứng, chỗ nào phễu bị đứt (SĐT → gửi căn → khách trả lời → hẹn xem), rồi đề xuất cho anh.
Hôm nay còn sớm/ít số thì phân tích theo BÁO CÁO NGÀY GẦN NHẤT (vd FB đọc nhiều bài mà ít SĐT, khai thác chủ nhắn nhiều mà ít trả lời, ghép căn 0, hẹn 0) và đề xuất cho ngày hôm nay. Phải đưa từ 4 đến 6 dòng, mỗi dòng 1 vị trí khác nhau, việc làm được ngay bằng hệ thống (đổi cách lọc bài, đổi câu nhắn, ưu tiên nhóm/khách nào, gửi căn cho ai…), không chung chung kiểu "rà soát phễu".
Mỗi đề xuất 1 dòng đúng mẫu: <mã> | <việc cụ thể nên làm> | <vì sao, dẫn đúng số>. Mã (đúng vị trí làm việc đó): nhap = nhập căn từ 3 nhóm An Tín Gia; tra = trả lời tin tới Zalo/Messenger; chu = khai thác chủ từ nhóm TTM; hoi = hỏi người đăng căn còn/hết; cham = chăm/bám khách trong sổ; fbd = FB đăng căn vào nhóm; fbn = FB dạo nhóm, bình luận, nhắn khách/chủ; ghep = gửi căn hợp cho khách có SĐT; soat = rà căn thiếu thông tin/ảnh. Việc anh phải tự trả lời (đèn vàng, việc chờ anh) KHÔNG phải đề xuất cho vị trí.
CẤM đề xuất: đổi mẫu tin khai thác chủ (anh đã chốt nguyên văn), tạm dừng/tắt việc tự động, hứa dẫn khách, nhắn sales lưu SĐT. Tối đa 6 dòng, việc quan trọng nhất (ra khách, ra hẹn) lên đầu. Không chào, không viết gì ngoài các dòng.
KHÔNG tự đổi số/luật anh đã chốt (25 chủ/ngày, 8h–22h, mẫu khai thác chủ, không hứa dẫn khách); nếu nên đổi số thì cuối dòng ghi "(cần anh duyệt)". Không có số thì không bịa.`;
  const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "giao", side: "tong", page: "Phòng điều hành · não đề xuất", facts, hist: [{ who: "anh", text: q }] } });
  if (error || !data?.reply) throw new Error(error?.message || "Não chưa trả lời");
  const items = String(data.reply).split(/\n+/).map(l => l.replace(/^[-•*\d.)\s]+/, "").split("|").map(x => x.trim())).filter(a => a.length >= 2 && VT_TEN[a[0].toLowerCase()])
    .slice(0, 6).map(a => ({ vt: a[0].toLowerCase(), viec: a[1].slice(0, 240), vi: (a[2] || "").slice(0, 240), duyet: /cần anh duyệt/i.test(a.join(" ")) }));
  if (!items.length) throw new Error("Não trả lời không đúng mẫu: " + String(data.reply).slice(0, 120));
  await sb.from("assist_log").insert({ kind: "dexuat", body: items.map(i => `${VT_TEN[i.vt]}: ${i.viec}`).join(" · ").slice(0, 1800), ref: { items }, done: false });
  return items;
}
export async function giaoNao(q) {
  const { data: row } = await sb.from("assist_log").insert({ kind: "giao", body: String(q).slice(0, 400), ref: { cho: 1, asked: String(q).slice(0, 300), tu: "dieu-hanh" }, done: false }).select("id").single();
  const data = await askTong(q, [], "dieu-hanh", row?.id).catch(e => ({ error: String(e.message || e) }));
  if (row?.id && (data.error || !data.nhan)) await sb.from("assist_log").update({ done: true, ref: { asked: String(q).slice(0, 300), tu: "dieu-hanh", tra_loi: String(data.reply || data.error || "").slice(0, 400), khong_viec: 1 } }).eq("id", row.id);
  return data;
}
async function tongFacts() {
  const P = period("hom_nay");
  const [D, W, GIAO] = await Promise.all([fetchAll(P.from, P.to), choAnh().catch(() => null),
    sb.from("assist_log").select("id,body,at,ref,done").eq("kind", "giao").gte("at", new Date(Date.now() - 3 * 864e5).toISOString()).order("id", { ascending: false }).limit(60).then(r => r.error ? [] : r.data || [])]);
  const S = compute(D, P.from, P.to); S.fit = (await sb.from("assist_log").select("id").eq("kind", "fit").gte("at", P.from.toISOString()).limit(500)).data || [];
  const Lt = lights(D, S, W);
  const facts = [
    // 27/12 0h anh: "bộ não cần thông minh hơn" — trước chỉ có số HÔM NAY nên hỏi "hôm qua" trả lời sai → thêm báo cáo các ngày trước + việc anh đã giao
    "== BÁO CÁO CÁC NGÀY TRƯỚC (anh hỏi hôm qua/mấy ngày qua thì lấy ở đây, số đã đối chiếu) == " + (((await sb.from("assist_log").select("body,at").eq("kind", "baocao").order("id", { ascending: false }).limit(3)).data || []).map(x => x.body).join("\n---\n") || "chưa có"),
    "== VIỆC ANH ĐÃ GIAO 3 NGÀY (chưa xong/đã xong) == " + ((GIAO || []).filter(g => !g.ref?.khong_viec).slice(0, 15).map(g => `${g.done ? "✓" : "…"} ${g.body}`).join("; ") || "không có"),
    "== CÁCH TRẢ LỜI == Trả lời đúng số trong dữ liệu trên, nói rõ số của ngày nào; không có số thì nói chưa có, KHÔNG đoán. Anh giao việc thì nhận và nói vị trí nào làm, làm thế nào, khi nào xong.",
    "== HÔM NAY ==", "== FACEBOOK ==", factsFor("fb", S, Lt, GIAO, D), "== WEB ==", factsFor("web", S, Lt, GIAO, D), "== ZALO ==", factsFor("zalo", S, Lt, GIAO, D),
    "== THEO TỪNG GIỜ HÔM NAY (anh hỏi 'từ Xh đến giờ' thì CỘNG các giờ từ X trở đi, không lấy số của 1 giờ) == " + byHour(D),
    "== ĐÃ SỬA (lỗi nào có ở đây thì nói ĐÃ SỬA, lúc mấy giờ) == " + (((await sb.from("assist_log").select("body,at").eq("kind", "sua").gte("at", new Date(Date.now() - 3 * 864e5).toISOString()).order("id", { ascending: false }).limit(20)).data || []).map(x => new Date(x.at).toLocaleString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }) + " " + x.body).join("; ") || "chưa ghi"),
    "== VIỆC CHỜ ANH == " + (W && W.length ? W.slice(0, 15).map(x => `${x.name || ""}: ${x.text || ""}`).join("; ") : "không có")].join("\n");
  return facts;
}
export async function askTong(q, hist = [], page = "", gid = null) {
  const facts = await tongFacts();
  const { data, error } = await sb.functions.invoke("ai-hoi", { body: { mode: "giao", side: "tong", page, facts, hist: [...hist.slice(-10), { who: "anh", text: q }] } });
  if (error || !data?.reply) return { error: error?.message || "Trợ lý chưa trả lời" };
  if (data.nhan) {   // anh giao việc → ghi cho đúng bên làm, thẻ Trung tâm hiện "Việc anh giao"
    const side = data.ben || "web", day = new Date().toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh", day: "2-digit", month: "2-digit" });
    const mb = `${tagOf(side)} Việc anh giao ${day}: ${String(data.nhan).slice(0, 400)}`;
    await sb.rpc("ai_mem_add", { p_body: mb, p_kind: "luat", p_scope: "admin" }).then(() => {}, () => {});
    const ref = { side, vt: vtOf(data.nhan + " " + q, side), asked: String(q).slice(0, 300), mem: mb, tong: 1, nhan_at: new Date().toISOString() };
    if (gid) await sb.from("assist_log").update({ body: String(data.nhan).slice(0, 400), ref: { ...ref, tu: "dieu-hanh" } }).eq("id", gid).then(() => {}, () => {});
    else await sb.from("assist_log").insert({ kind: "giao", body: String(data.nhan).slice(0, 400), ref, done: false }).then(() => {}, () => {}); }
  return data;
}
export const saveDan = t => sb.rpc("ai_mem_add", { p_body: "[Trợ lý của anh] " + String(t).slice(0, 1000), p_kind: "luat", p_scope: "admin" });
