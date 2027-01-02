// 02/01/2027 19h03 anh: "fb đi lấy thông tin về web không chuẩn, chưa phân biệt được chủ khách sales". Đếm 7 ngày: 54 người đem về thì 36 ghi sai vai,
// hầu hết là sales chào căn DƯỚI bài của khách, hoặc rao căn không có chữ "cho thuê", nên máy tưởng là khách.
// Xét theo thứ tự: lời chính họ viết (không lấy lời bài gốc), các bài họ đã rao trước đó, rồi mới kết luận. Không đủ dấu hiệu thì "" (chưa rõ), không đoán.
const gon = t => String(t || "").normalize("NFKC").replace(/\s+/g, " ").trim().toLowerCase(), D = "(?<![\\p{L}\\d])", C = "(?![\\p{L}\\d])", R = (s, f = "u") => new RegExp(s, f);
export const loiHo = t => { const m = String(t || "").match(/^\[(?:Bình luận dưới bài|Phản hồi bình luận|Nhắc tên)[^«]*«([\s\S]*?)»\]\s*([\s\S]*)$/); return m ? { cmt: true, bai: m[1], t: gon(m[2]) } : { cmt: false, t: gon(t) }; };
const SO = /(?<!\d)(?:0|\+?84)(?:[\s.\-]?\d){8,10}(?!\d)/u;
const CAN = "(?:căn|nhà|can ho|\\d\\s*pn|\\d\\s*p" + C + "|\\d\\s*(?:phòng|ngủ|n\\d)|stu" + C + "|\\d?studio|duplex)";
const TIM = R(`${D}(?:cần|tìm|tim|kiếm|kím|muốn|nhu cầu|định|need|looking)${C}[^.!?]{0,28}?(?:${D}(?:thuê|thue|mua)${C}|${CAN})|${D}(?:dời|chuyển) về${C}|ai (?:có|còn) (?:căn|gửi)`);
const KO_TIM = R(`cần (?:cho thuê|bán|sang|pass|nhượng|thanh khoản|ra)|tìm khách|(?:nhận|hỗ trợ|giúp|dịch vụ|chuyên) tìm|tìm căn (?:hộ )?theo|(?:anh chị|anh/chị|ac|bạn|các bạn|khách|ai) (?:đang |có )?(?:cần|tìm|muốn|nhu cầu)|cần xem nhà|cần thêm thông tin|(?:cần|muốn) (?:tư vấn|xem)`, "gu");
const HO = R(`(?<!là )${D}khách (?:hàng )?(?:em|e|mình|của|thuê|tìm|tim|cần|mua|tài chính|gia đình|sẵn|ở|chốt|nét|nước|\\d)|${D}(?:em|e|mình|bên em|đang|sẵn) (?:có |đang có )?(?:sẵn )?(?:nguồn )?khách|${D}kh (?:tìm|cần|thuê|mua)|hợp tác|${D}(?:ac|anh chị|anh chị em|ae|a/c) (?:có|co|còn) (?:căn|can)|${D}sales?${C}(?! gửi)|(?<!miễn |miễn qua |không qua |ko qua |không |ko |k )môi giới(?! miễn| vui| đừng)|hoa hồng cho|ráp (?:em|e|khách)`);
const CHAO = R(`${D}(?:ib|ibox|inb|inbox|lh|lhe|liên hệ|zalo|zl|alo|gọi|nhắn|add zalo)${C}[:_\\s]*(?:cho )?(?:em|e|mình|m|nha|nhé|ad|tt)${C}|${D}(?:em|e|mình|bên em|bên mình) (?:có|sẵn|còn|đang có|gửi|gởi)${C}|sẵn căn|hỗ trợ|tin tưởng|${D}(?:em|e|mình) (?:xin thông tin|tư vấn)|ở được|có (?:căn|sẵn)`);
const RAO = R(`(?:cho thuê|${D}bán${C}|chuyển nhượng|sang nhượng|giá|${D}lh${C}|liên hệ|zalo|${D}zl${C}|sẵn pass|ở được|ở liền|homestay|hỗ trợ|\\d\\s*(?:tr|triệu|tỷ|ty)${C}|\\dtr\\d)`), CHU = /(?<!sổ hồng |sổ đỏ |hộ |sổ )chính chủ|chủ nhà (?:đây|cần|cho thuê|gửi)/u;
const MOI = R(`h[ỗo] trợ (?:tìm|xem|khách|tư vấn|ac)|ký gửi|nhận gửi|tư vấn|nhiều căn|giỏ hàng|quỹ căn|chuyên (?:cho thuê|mua bán)|${D}lhe?${C} ?(?:em|e)${C}|${D}em:|liên hệ em|zalo em|${D}xem nhà 24|hoa hồng`);
export const timCan = t => TIM.test(t.replace(KO_TIM, " | "));
// bài này có phải rao căn của người khác không (dùng để soi lịch sử một tài khoản)
export const raoCan = b => { const { cmt, t } = loiHo(b); if (!t || HO.test(t) || timCan(t) && !/cho thuê|(?<!\p{L})bán(?!\p{L})/u.test(t)) return false; return cmt ? SO.test(t) || CHAO.test(t) || RAO.test(t) : RAO.test(t) && (R(CAN).test(t) || MOI.test(t)); };
/* b: bài đang xét. ls: các bài khác cùng số điện thoại hoặc cùng tài khoản. lt: các bài chỉ trùng tên. Trả { vai: "khach"|"chu"|"sales"|"", vi: lý do } */
export function vaiBai(b, ls = [], lt = []) {
  const { cmt, t } = loiHo(b), R1 = new Set(ls.filter(raoCan).map(x => loiHo(x).t.slice(0, 80)).filter(x => x !== t.slice(0, 80))), n = R1.size, nt = n ? 0 : new Set(lt.filter(raoCan).map(x => loiHo(x).t.slice(0, 80)).filter(x => x !== t.slice(0, 80))).size, ho = HO.test(t.replace(/(?:có|sẵn|đang) (?:sẵn )?khách (?:đang )?thuê/gu, "")), tim = timCan(t);
  if (CHU.test(t) && !ho) { if (/chính chủ (?:cần |muốn )?(?:tìm )?(?:mua|thuê)/u.test(t)) return { vai: n ? "sales" : "khach", vi: "Ghi cần mua, cần thuê" };
    if (MOI.test(t)) return { vai: "sales", vi: "Ghi chính chủ nhưng lời như môi giới" }; if (n >= 2) return { vai: "sales", vi: `Ghi chính chủ nhưng đã rao ${n} căn khác` }; return { vai: "chu", vi: "Ghi chính chủ" }; }
  if (ho) return { vai: "sales", vi: "Tìm căn cho khách của họ" };
  if (n) return { vai: "sales", vi: `Đã rao ${n} căn khác` };
  if (tim && nt) return { vai: "", vi: `Tự tìm căn, nhưng trùng tên một người đã rao ${nt} căn` };   // chỉ trùng tên thì chưa chắc là một người
  if (tim) return { vai: "khach", vi: "Tự tìm căn" };
  if (cmt && (CHAO.test(t) || SO.test(t) || RAO.test(t) || R(CAN).test(t) || R(`${D}ib${C}|\\d[.,]\\d+\\s*(?:t|ty|tỷ)${C}`).test(t))) return { vai: "sales", vi: "Chào căn dưới bài người khác" };
  if (!cmt && raoCan(b)) return { vai: "sales", vi: "Bài rao căn, không phải đi tìm" };
  return { vai: "", vi: "" };
}
// Facebook hay hiện tên nhóm ở chỗ tên người (bài ẩn danh): không phải tên ai cả, không dùng để nhận người
export const tenNhom = t => /^[A-Z][a-z]+[A-Z][a-z]+\d+$/.test(String(t || "").trim()) || /(?:vinhomes? grand|cho thuê|mua bán|chuyển nhượng).{6,}/iu.test(String(t || "").normalize("NFC")) || /^chỉ báo trạng thái/iu.test(String(t || "").normalize("NFC"));
