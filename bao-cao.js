/* 📊 Báo cáo vận hành Zalo – web – FB (25/12/2026, anh duyệt qua Quản lý tổng: "A muốn web có hệ thống báo cáo và cập nhật rõ ràng chi tiết số liệu vận hành Zalo-web-fb").
   Chỉ Admin. Kỳ: hôm nay / hôm qua / 7 ngày / 30 ngày, so với kỳ trước. Số lấy thẳng từ dữ liệu, tự tải lại mỗi phút khi đang mở.
   Mục nào không đọc được dữ liệu thì ghi "chưa có số" (không ghi 0). Bấm vào con số ra danh sách chi tiết. */
import { sb } from "./supa.js?v=20270106o";
import { choAnh } from "./cho-anh.js?v=20270106o";
import { isStale, unitHead } from "./data.js?v=20270106o";

const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const VN = "Asia/Ho_Chi_Minh";
const vnDay = (d = new Date()) => d.toLocaleDateString("en-CA", { timeZone: VN });
const t0 = day => new Date(day + "T00:00:00+07:00");
const hm = d => d ? new Date(d).toLocaleString("vi-VN", { timeZone: VN, hour: "2-digit", minute: "2-digit", day: "2-digit", month: "2-digit" }) : "";
const hh = d => +new Date(d).toLocaleString("en-US", { timeZone: VN, hour: "numeric", hour12: false }) % 24;
const ago = d => { if (!d) return "chưa thấy"; const m = (Date.now() - new Date(d)) / 6e4; return m < 60 ? Math.max(1, Math.round(m)) + " phút trước" : m < 1440 ? Math.round(m / 60) + " giờ trước" : Math.round(m / 1440) + " ngày trước"; };
const KIND = { hoi_lai: "Hỏi còn/hết", cham: "Chăm khách", khai_thac: "Khai thác chủ", duyet: "Tin anh duyệt" };
const NA = null;   // = chưa có số

export function period(p) {
  const today = t0(vnDay());
  if (p === "hom_qua") return { from: new Date(+today - 864e5), to: today, days: 1, single: true };
  if (p === "7") return { from: new Date(+today - 6 * 864e5), to: new Date(+today + 864e5), days: 7 };
  if (p === "30") return { from: new Date(+today - 29 * 864e5), to: new Date(+today + 864e5), days: 30 };
  return { from: today, to: new Date(+today + 864e5), days: 1, single: true, today: true };
}
// trả null khi lỗi → "chưa có số"
const rows = async q => { try { const { data, error } = await q; return error ? NA : (data || []); } catch { return NA; } };
// 31/12: Supabase trả TỐI ĐA 1.000 dòng mỗi lần (limit lớn hơn vẫn bị cắt) → FB 2.381 bài mà báo cáo đếm 1.000. Đọc theo trang 1.000 dòng tới max.
const rowsAll = async (mk, max = 20000) => { const out = []; try { for (let i = 0; i < max; i += 1000) { const { data, error } = await mk().range(i, Math.min(i + 999, max - 1)); if (error) return out.length ? out : NA; out.push(...(data || [])); if ((data || []).length < 1000) break; } return out; } catch { return out.length ? out : NA; } };

export async function fetchAll(from, to) {
  const F = from.toISOString(), T = to.toISOString(), dayF = vnDay(from), dayT = vnDay(new Date(+to - 1));
  const [leads, zout, zlog, zchatEsc, zin, fbp, fbo, units, deals, alog, diag, fbdiag, acts] = await Promise.all([
    rowsAll(() => sb.from("leads").select("id,name,phone,who,dept,source,need,status,created_at,updated_at,call_me").or(`created_at.gte.${F},updated_at.gte.${F}`).lt("created_at", T).order("id", { ascending: false }), 10000),
    rowsAll(() => sb.from("zalo_out").select("id,day,kind,name,phone,status,err,created_at,sent_at,ref,conv,body").or(`and(day.gte.${dayF},day.lte.${dayT}),and(sent_at.gte.${F},sent_at.lt.${T})`).order("id", { ascending: false }), 15000),   // 27/12: tin việc ngày cũ (khai thác) gửi hôm nay cũng tính
    rowsAll(() => sb.from("zalo_chat_log").select("conv,dir,at,ext").gte("at", F).lt("at", T).in("dir", ["in", "out"]).order("at"), 25000),
    rows(sb.from("zalo_chat").select("conv,name,why,updated_at").eq("escalate", true).order("updated_at", { ascending: false }).limit(200)),
    rowsAll(() => sb.from("zalo_inbox").select("id,grp,sender,status,action,note,created_at").not("grp", "in", "(diag,diag-fb)").gte("created_at", F).lt("created_at", T).order("id", { ascending: false }), 15000),
    rowsAll(() => sb.from("fb_posts").select("id,url,grp,author,kind,phone,comment,inbox,status,note,created_at,updated_at").gte("created_at", F).lt("created_at", T).order("id", { ascending: false }), 15000),
    rowsAll(() => sb.from("fb_out").select("id,unit_id,grp_name,status,note,at").gte("at", F).lt("at", T).order("id", { ascending: false }), 10000),
    rowsAll(() => sb.from("units").select("id,code,ref,zone,tower,type,area,price,deal,status,tier,photos,created_at,updated_at,checked_at,posted_at,pending,details,furnish").order("id", { ascending: false }), 15000),
    (async () => { try { const { data, error } = await sb.rpc("deals_list"); return error ? NA : data || []; } catch { return NA; } })(),
    rowsAll(() => sb.from("assist_log").select("id,at,kind,body,done").neq("kind", "ai_dung").gte("at", new Date(Math.min(+from, Date.now() - 7 * 864e5)).toISOString()).order("id", { ascending: false }), 10000),
    rows(sb.from("zalo_inbox").select("body,created_at,updated_at").eq("grp", "diag").order("id", { ascending: false }).limit(1)),
    rows(sb.from("zalo_inbox").select("body").eq("ext", "diag-fb").limit(1)),
    rowsAll(() => sb.from("activity_log").select("user_id,action,page,at").gte("at", F).lt("at", T).order("at"), 25000),
  ]);
  return { leads, zout, zlog, zchatEsc, zin, fbp, fbo, units, deals, alog, diag, fbdiag, acts, F, T };
}

export function compute(D, from, to) {
  const inR = d => d && new Date(d) >= from && new Date(d) < to;
  const S = {};
  const L = D.leads && D.leads.filter(l => inR(l.created_at));
  S.newPhone = L && L.filter(l => l.phone && ["khach", "chu"].includes(l.who) && l.status !== "khong_nhu_cau");   // 25/12: không đếm dòng đã bỏ (sales xếp nhầm)
  S.newKhach = S.newPhone && S.newPhone.filter(l => l.who === "khach");
  S.newChu = S.newPhone && S.newPhone.filter(l => l.who === "chu");
  S.webLead = L && L.filter(l => /web|trang/i.test((l.source || "") + " " + (l.dept || "")));
  S.hen = D.leads && D.leads.filter(l => l.status === "hen_xem" && inR(l.updated_at));
  S.chot = D.deals && D.deals.filter(d => inR(d.created_at));
  S.chotOk = S.chot && S.chot.filter(d => d.status !== "cho" && d.status !== "huy");
  // việc chờ anh
  S.waitZ = D.zchatEsc;
  S.waitA = D.alog && D.alog.filter(a => a.kind === "anh" && !a.done);
  S.waitCall = D.leads && D.leads.filter(l => l.call_me && !["da_chot", "khong_nhu_cau"].includes(l.status));
  // Zalo
  S.zout = D.zout;
  S.zSent = D.zout && D.zout.filter(o => o.status === "sent" && inR(o.sent_at));   // tin ĐÃ GỬI trong kỳ, theo giờ gửi thật
  S.zByKind = D.zout && Object.keys(KIND).map(k => ({ k, sent: D.zout.filter(o => o.kind === k && o.status === "sent" && inR(o.sent_at)), fail: D.zout.filter(o => o.kind === k && o.status === "fail"), skip: D.zout.filter(o => o.kind === k && o.status === "skip"), q: D.zout.filter(o => o.kind === k && ["queued", "sending"].includes(o.status)) })).filter(x => x.sent.length + x.fail.length + x.skip.length + x.q.length);
  if (D.zout && D.zlog) {
    const convs = new Set(D.zout.filter(o => o.status === "sent" && o.conv).map(o => o.conv));
    S.zReplied = [...new Set(D.zlog.filter(m => m.dir === "in" && convs.has(m.conv)).map(m => m.conv))];
  } else S.zReplied = NA;
  S.zIn = D.zlog && [...new Set(D.zlog.filter(m => m.dir === "in").map(m => m.conv))];
  S.zBot = D.zlog && D.zlog.filter(m => m.dir === "out" && /^bot:/.test(m.ext || ""));
  S.zBotConv = S.zBot && [...new Set(S.zBot.map(m => m.conv))];
  S.zin = D.zin;
  S.zNew = D.zin && D.zin.filter(z => /moi/.test(z.action || "") && z.status === "done");
  S.zGia = D.zin && D.zin.filter(z => z.action === "gia" && z.status === "done");
  S.zHet = D.zin && D.zin.filter(z => z.action === "het" && z.status === "done");
  // FB
  S.fbo = D.fbo; S.fboOk = D.fbo && D.fbo.filter(x => x.status === "ok"); S.fboErr = D.fbo && D.fbo.filter(x => x.status === "err"); S.fbPost = S.fboOk && S.fboOk.filter(x => !/^Thêm nhóm cùng bài/.test(x.note || ""));   // 26/12: 1 bài = nhóm chính; các nhóm kèm là "lượt nhóm"
  S.fbp = D.fbp;
  S.fbCmt = D.fbp && D.fbp.filter(p => p.comment && p.status === "done");
  S.fbIb = D.fbp && D.fbp.filter(p => /Messenger/.test(p.note || "") && !/lỗi/i.test(p.note || ""));
  S.fbWait = D.fbp && D.fbp.filter(p => !["done", "skip", "err"].includes(p.status || ""));
  S.fbErr = D.fbp && D.fbp.filter(p => p.status === "err");
  S.fbKhach = D.fbp && D.fbp.filter(p => p.kind === "khach_tim");
  S.fbChu = D.fbp && D.fbp.filter(p => p.kind === "chu_dang");
  // 26/12 23h55: đếm SĐT KHÔNG TRÙNG (trước đếm số bài → 15, thật ra 4 khách + 5 chủ). Báo cáo 22h, Trung tâm, Phòng điều hành dùng chung cách này.
  const uq = k => D.fbp ? [...new Set(D.fbp.filter(p => p.phone && p.kind === k).map(p => p.phone))] : null;
  S.fbPhoneK = uq("khach_tim"); S.fbPhoneC = uq("chu_dang"); S.fbPhone = S.fbPhoneK && [...new Set([...S.fbPhoneK, ...S.fbPhoneC])];
  if (D.fbp) { const g = {}; D.fbp.forEach(p => { const k = p.grp || "(không rõ nhóm)"; g[k] = g[k] || { grp: k, read: 0, khach: 0, chu: 0, phone: 0 }; g[k].read++; if (p.kind === "khach_tim") g[k].khach++; if (p.kind === "chu_dang") g[k].chu++; if (p.phone) g[k].phone++; });
    S.fbGroups = Object.values(g).sort((a, b) => (b.khach + b.chu) - (a.khach + a.chu) || b.phone - a.phone || b.read - a.read); } else S.fbGroups = NA;
  // Web + giỏ
  const U = D.units && D.units.filter(u => !u.pending);
  S.uOk = U && U.filter(u => u.status === "ok");
  S.uNew = U && U.filter(u => inR(u.created_at));
  S.uDone = U && U.filter(u => u.status !== "ok" && inR(u.updated_at));
  S.uNoPh = S.uOk && S.uOk.filter(u => !(u.photos || []).length);
  S.uStale = S.uOk && S.uOk.filter(u => isStale(u));
  S.visits = D.acts && [...new Set(D.acts.map(a => a.user_id))];
  // Lỗi (gom theo lý do)
  const E = [];
  (D.zout || []).filter(o => o.status === "fail").forEach(o => E.push({ src: "Zalo", why: normErr(o.err), who: o.name || o.phone, at: o.created_at, fixed: (D.zout || []).some(x => x.phone === o.phone && x.status === "sent" && x.id !== o.id) }));
  (D.fbo || []).filter(x => x.status === "err").forEach(x => E.push({ src: "FB đăng", why: normErr(x.note), who: x.grp_name, at: x.at, fixed: (D.fbo || []).some(y => y.unit_id === x.unit_id && y.grp_name === x.grp_name && y.status === "ok") }));
  (D.fbp || []).filter(p => p.status === "err").forEach(p => E.push({ src: "FB nhóm", why: normErr(p.note), who: p.grp || p.author, at: p.created_at, fixed: false }));
  (D.fbp || []).filter(p => /^(Nhắn riêng lỗi|Chưa nhắn riêng được)/.test(p.note || "")).forEach(p => E.push({ src: "Messenger", why: normErr(p.note), who: p.author, at: p.created_at, fixed: false }));
  (D.alog || []).filter(a => a.kind === "canh_bao" && inR(a.at)).forEach(a => E.push({ src: "Cảnh báo", why: normErr(a.body), who: "", at: a.at, fixed: !!a.done }));
  const EG = {}; E.forEach(e => { const k = e.src + "|" + e.why; (EG[k] = EG[k] || { src: e.src, why: e.why, list: [] }).list.push(e); });
  S.errs = (D.zout || D.fbo || D.fbp) ? Object.values(EG).sort((a, b) => b.list.length - a.list.length) : NA;
  S.errN = E.length;
  // 26/12 14h38 anh: "cần biết chi tiết nhất số liệu FB, Zalo, web để cân đo đong đếm" → PHỄU khách theo nguồn
  S.chan = D.alog && D.alog.filter(a => a.kind === "chan" && inR(a.at));
  S.fit = D.alog && D.alog.filter(a => a.kind === "fit" && inR(a.at));
  if (L) {
    const src = l => /fb|facebook/i.test((l.source || "") + " " + (l.dept || "")) ? "FB" : /zalo/i.test((l.source || "") + " " + (l.dept || "")) ? "Zalo" : /web|trang/i.test((l.source || "") + " " + (l.dept || "")) ? "Web" : "Khác";
    const sentTo = new Set((D.zout || []).filter(o => o.status === "sent" && o.ref?.lead_id).map(o => o.ref.lead_id));
    const st = ["moi", "co_nhu_cau", "hen_xem", "da_chot"];
    S.funnel = ["FB", "Zalo", "Web", "Khác"].map(k => { const A = L.filter(l => l.phone && ["khach", "chu"].includes(l.who) && src(l) === k);
      return { k, sdt: A, nc: A.filter(l => l.need || st.indexOf(l.status) >= 1), nhan: A.filter(l => sentTo.has(l.id)), hen: A.filter(l => st.indexOf(l.status) >= 2), chot: A.filter(l => l.status === "da_chot"), bo: A.filter(l => l.status === "khong_nhu_cau") }; }).filter(r => r.sdt.length);
  } else S.funnel = NA;
  return S;
}
const normErr = e => String(e || "không rõ").replace(/\s*\|.*$/, "").replace(/"[^"]*"/g, "\"…\"").replace(/\d{6,}/g, "…").slice(0, 90);

// Lịch tiện ích: trước 25/12 thay phiên đảo mỗi ngày; từ 25/12 cố định FB giờ chẵn 8h–20h, Zalo giờ lẻ 9h–21h
// 26/12 18h anh cho Zalo + FB chạy SONG SONG → từ đó không còn chia giờ
const parAt = (day, h) => day > "2026-12-26" || (day === "2026-12-26" && h >= 18);
const sideAt = (day, h) => { const n = Math.round((t0(day) - t0("2026-12-25")) / 864e5); return n < 0 ? (((h - 8) + n) % 2 === 0 ? "FB" : "Zalo") : h % 2 === 0 ? "FB" : "Zalo"; };   // từ 25/12 cố định: FB giờ chẵn, Zalo giờ lẻ

function hourly(D, day) {
  const from = t0(day), H = [];
  const nowH = vnDay() === day ? hh(new Date()) : 24;
  for (let h = 8; h < 22; h++) {
    const a = new Date(+from + h * 36e5), b = new Date(+a + 36e5), inH = d => d && new Date(d) >= a && new Date(d) < b;
    const z = { sent: (D.zout || []).filter(o => o.status === "sent" && inH(o.sent_at)).length, fail: (D.zout || []).filter(o => o.status === "fail" && inH(o.created_at)).length,
      bot: (D.zlog || []).filter(m => m.dir === "out" && /^bot:/.test(m.ext || "") && inH(m.at)).length, read: (D.zin || []).filter(x => inH(x.created_at)).length };
    const f = { read: (D.fbp || []).filter(p => inH(p.created_at)).length, cmt: (D.fbp || []).filter(p => p.comment && p.status === "done" && inH(p.created_at)).length,
      post: (D.fbo || []).filter(x => x.status === "ok" && inH(x.at)).length, err: (D.fbo || []).filter(x => x.status === "err" && inH(x.at)).length + (D.fbp || []).filter(p => p.status === "err" && inH(p.created_at)).length };
    f.khach = (D.fbp || []).filter(p => p.kind === "khach_tim" && inH(p.created_at)).length;
    const sdt = (D.leads || []).filter(l => l.phone && ["khach", "chu"].includes(l.who) && inH(l.created_at)).length;
    const zN = z.sent + z.bot + z.read, fN = f.read + f.post, side = parAt(day, h) ? "Cả hai" : sideAt(day, h);
    H.push({ h, side, z, f, zN, fN, sdt, future: h > nowH, now: h === nowH, empty: h < nowH && !zN && !fN });
  }
  return H;
}

let DETAIL = {}, timer = 0;
export async function loadOps(box) {
  if (!box) return;
  const p = box.dataset.p || "hom_nay";
  box.innerHTML = box.innerHTML || '<div class="muted">Đang tải số liệu…</div>';
  const P = period(p), prev = { from: new Date(+P.from - P.days * 864e5), to: P.from };
  const [D, D0, W] = await Promise.all([fetchAll(P.from, P.to), fetchAll(prev.from, prev.to), choAnh().catch(() => null)]);
  const S = compute(D, P.from, P.to), S0 = compute(D0, prev.from, prev.to);
  DETAIL = {};
  let did = 0;
  // con số bấm được: v = mảng (hoặc null = chưa có số), line = cách ghi từng dòng chi tiết
  const N = (v, line, cmp) => {
    if (v == null) return '<b class="na">chưa có số</b>';
    const id = "d" + (++did); DETAIL[id] = { list: v, line };
    const n = Array.isArray(v) ? v.length : v;
    let dl = ""; if (cmp !== undefined && cmp != null) { const c = Array.isArray(cmp) ? cmp.length : cmp, d = n - c; dl = d ? ` <small class="${d > 0 ? "up" : "dn"}">${d > 0 ? "▲" : "▼"}${Math.abs(d)}</small>` : ' <small class="eq">=</small>'; }
    return `<button type="button" class="opn" data-d="${id}">${n}</button>${dl}`;
  };
  const card = (label, html, sub = "") => `<div class="opc"><div class="opl">${label}</div><div class="opv">${html}</div>${sub ? `<div class="ops">${sub}</div>` : ""}</div>`;
  const ln = { lead: l => `${esc(l.name || l.phone)} · ${l.who === "chu" ? "chủ" : "khách"} · ${esc(l.dept || l.source || "")} · ${esc(String(l.need || "").slice(0, 70))} · ${hm(l.created_at)}`,
    zo: o => `${esc(o.name || o.phone)} · ${KIND[o.kind] || o.kind} · ${o.status === "sent" ? "gửi " + hm(o.sent_at) : esc(o.err || o.status)}`,
    conv: c => esc(String(c).replace(/^u-/, "")), zb: m => `${esc(String(m.conv).replace(/^u-/, ""))} · ${hm(m.at)}`,
    zi: z => `${esc(z.sender || "")} · ${esc(z.grp || "")} · ${esc(z.note || z.action || "")} · ${hm(z.created_at)}`,
    fbp: x => `<a href="${esc(x.url)}" target="_blank" rel="noopener">${esc(x.grp || "nhóm")}</a> · ${esc(x.author || "")} · ${esc(x.kind || "")}${x.phone ? " · có SĐT" : ""} · ${esc(String(x.note || "").slice(0, 60))} · ${hm(x.created_at)}`,
    fbo: x => `${esc(x.grp_name || "")} · ${x.status === "ok" ? "đã đăng" : "lỗi: " + esc(x.note || "")} · ${hm(x.at)}`,
    u: u => `${esc(unitHead ? unitHead(u) : u.code)} · ${hm(u.created_at)}`, deal: d => `${esc(d.code)} · ${d.deal === "thue" ? "thuê" : "bán"} · ${esc(d.closer_name || "")} · ${esc(d.status)} · ${hm(d.created_at)}`,
    esc: z => `${esc(z.name || z.conv)} · ${esc(z.why || "")} · ${hm(z.updated_at)}`, al: a => `${esc(String(a.body || "").slice(0, 140))} · ${hm(a.at)}`, vis: u => esc(u) };

  // tình trạng máy
  let dg = {}; try { dg = JSON.parse(D.diag?.[0]?.body || "{}"); } catch {}
  const lastZ = [...(D.zout || []).map(o => o.sent_at), ...(D.zlog || []).map(m => m.at)].filter(Boolean).sort().pop() || null;
  const lastF = [...(D.fbp || []).map(x => x.created_at), ...(D.fbo || []).map(x => x.at)].filter(Boolean).sort().pop() || null;
  const dot = d => { const m = d ? (Date.now() - new Date(d)) / 6e4 : 1e9; return m < 90 ? "🟢" : m < 240 ? "🟡" : "🔴"; };

  const H = P.single ? hourly(D, vnDay(P.from)) : null;
  const pill = k => `<button type="button" class="btn sm${p === k ? " primary" : ""}" data-p="${k}">${{ hom_nay: "Hôm nay", hom_qua: "Hôm qua", "7": "7 ngày", "30": "30 ngày" }[k]}</button>`;
  box.innerHTML = `
  <style>
    .opw{display:grid;gap:10px}.opbar{display:flex;gap:6px;flex-wrap:wrap;align-items:center}.opbar .muted{font-size:12px;margin-left:auto}
    .opg{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:8px}.opc{border:1px solid #e3e8f0;border-radius:10px;padding:8px 10px;background:#fff}
    .opl{font-size:12px;color:#5b6575}.opv{font-size:20px;font-weight:700;color:#132a4f;line-height:1.3}.ops{font-size:11.5px;color:#6b7484}
    .opn{all:unset;cursor:pointer;border-bottom:1px dashed #c9d2e0}.opn:hover{color:#e8692c}.na{font-size:13px;font-weight:500;color:#98a1b0}
    .up{color:#15803d;font-size:12px}.dn{color:#b42318;font-size:12px}.eq{color:#98a1b0;font-size:12px}
    .oph{font-size:14.5px;margin:6px 0 0;color:#132a4f}.opt{width:100%;border-collapse:collapse;font-size:12.5px}.opt th,.opt td{border-bottom:1px solid #eef1f5;padding:5px 4px;text-align:left;vertical-align:top}
    .opt th{color:#5b6575;font-weight:600}.opt .e{color:#b42318}.opt .em{background:#fff4ed}.opt .nw{background:#eef6ff}
    #opDet{border:1px solid #e3e8f0;border-radius:10px;padding:8px 10px;background:#fbfcfe;font-size:12.5px;max-height:320px;overflow:auto}#opDet ol{margin:4px 0 0;padding-left:20px}#opDet li{margin:2px 0}
    @media(max-width:520px){.opg{grid-template-columns:repeat(2,minmax(0,1fr))}.opv{font-size:18px}.opt{font-size:12px}}
  </style>
  <div class="opw">
    <div class="opbar">${["hom_nay", "hom_qua", "7", "30"].map(pill).join("")}<span class="muted">So với ${P.days === 1 ? "ngày trước" : P.days + " ngày trước đó"} · cập nhật ${hm(new Date())}</span></div>
    <div id="opDet" hidden></div>
    <h4 class="oph">Tổng quan</h4>
    <div class="opg">
      ${card("Khách/chủ mới có SĐT", N(S.newPhone, ln.lead, S0.newPhone), S.newPhone ? `${S.newKhach.length} khách · ${S.newChu.length} chủ` : "")}
      ${card("Hẹn xem chờ anh", N(W && W.filter(x => x.k === "hen"), x => `${x.icon} ${esc(x.name ? x.name + ": " : "")}${esc(String(x.text).slice(0, 160))}`), "khách/sales xin hẹn + khách đang hẹn")}
      ${card("Báo chốt căn", N(S.chot, ln.deal, S0.chot), S.chotOk ? S.chotOk.length + " đã xác nhận" : "")}
      ${card("Việc chờ anh", N(W, x => `${x.icon} ${esc(x.name ? x.name + ": " : "")}${esc(String(x.text).slice(0, 160))}`), "cùng số với Hôm nay và Trợ lý của anh")}
    </div>
    <div class="opg">
      ${card("Tiện ích Zalo", `${dot(dg.t || lastZ)} ${dg.v ? "bản " + esc(dg.v) : ""}`, "chạy cuối: " + ago(lastZ) + (dg.t ? " · chẩn đoán " + ago(dg.t) : ""))}
      ${card("Tab Zalo", dg.hidden === true ? "🔴 đang ẩn" : dg.hidden === false ? "🟢 đang hiện" : '<b class="na">chưa có số</b>', dg.t ? "lúc " + hm(dg.t) : "")}
      ${(() => { let fd = null; try { fd = JSON.parse(D.fbdiag?.[0]?.body || "null"); } catch {}
        const st = !fd ? "chưa có số (cần tiện ích 1.9.9)" : !fd.on || !fd.mine ? "🔴 tab FB đang TẮT tự chạy" : fd.msg || "đang bật";
        return card("Tiện ích FB", `${dot(lastF)} ${fd?.v ? "bản " + esc(fd.v) : ""}`, `${P.today ? "hôm nay" : "trong kỳ"} chạy cuối: ${ago(lastF)}<br>Tab FB: ${esc(st)}${fd?.t ? " · " + ago(fd.t) : ""}`); })()}
    </div>
    <h4 class="oph">🎯 Phễu khách theo nguồn (khách/chủ có SĐT mới trong kỳ)</h4>
    ${S.funnel == null ? '<div class="na">chưa có số</div>' : S.funnel.length ? `<table class="opt"><tr><th>Nguồn</th><th>SĐT mới</th><th>Có nhu cầu</th><th>Đã nhắn/gửi căn</th><th>Hẹn xem</th><th>Chốt</th><th>Không nhu cầu</th></tr>${S.funnel.map(r => `<tr><td><b>${r.k}</b></td><td>${N(r.sdt, ln.lead)}</td><td>${N(r.nc, ln.lead)}</td><td>${N(r.nhan, ln.lead)}</td><td>${N(r.hen, ln.lead)}</td><td>${N(r.chot, ln.lead)}</td><td>${N(r.bo, ln.lead)}</td></tr>`).join("")}</table>
    <div class="muted" style="font-size:12px">Đọc từ trái qua phải: cột nào tụt mạnh là chỗ cần chỉnh. Bấm số để xem từng người.</div>` : '<div class="muted">Chưa có khách/chủ mới có SĐT trong kỳ.</div>'}
    <h4 class="oph">Zalo</h4>
    <div class="opg">
      ${card("Tin chủ động đã gửi", N(S.zSent, ln.zo, S0.zSent), S.zout ? S.zout.filter(o => o.status === "fail").length + " lỗi · " + S.zout.filter(o => o.status === "skip").length + " bỏ qua" : "")}
      ${card("Người trả lời lại", N(S.zReplied, ln.conv, S0.zReplied), "trong số người đã nhắn")}
      ${card("Hội thoại có tin tới", N(S.zIn, ln.conv, S0.zIn))}
      ${card("Trợ lý tự trả lời", N(S.zBotConv, ln.conv, S0.zBotConv), S.zBot ? S.zBot.length + " tin" : "")}
      ${card("Cuộc Zalo cần anh (🔔)", N(W && W.filter(x => x.conv), x => `${x.icon} ${esc(x.name)}: ${esc(String(x.text).slice(0, 160))}`))}
      ${card("Bài nhóm đã đọc", N(S.zin, ln.zi, S0.zin), "3 nhóm An Tín Gia")}
      ${card("Căn mới nhập từ nhóm", N(S.zNew, ln.zi, S0.zNew), S.zGia ? `${S.zGia.length} đổi giá · ${S.zHet.length} báo hết` : "")}
      ${card("Ghép căn mới gửi khách hợp", N(S.fit, ln.al, S0.fit), "căn mới về khớp nhu cầu khách trong sổ")}
      ${card("Chốt chặn giữ lại", N(S.chan, ln.al, S0.chan), "tin sai luật không gửi")}
    </div>
    ${S.zByKind ? `<table class="opt"><tr><th>Loại tin</th><th>Đã gửi</th><th>Lỗi</th><th>Bỏ qua</th><th>Đang chờ</th></tr>${S.zByKind.map(x => `<tr><td>${KIND[x.k]}</td><td>${N(x.sent, ln.zo)}</td><td class="${x.fail.length ? "e" : ""}">${N(x.fail, ln.zo)}</td><td>${N(x.skip, ln.zo)}</td><td>${N(x.q, ln.zo)}</td></tr>`).join("") || '<tr><td colspan="5" class="muted">Chưa có tin nào trong kỳ</td></tr>'}</table>` : '<div class="na">Tin chủ động: chưa có số</div>'}
    <h4 class="oph">Facebook</h4>
    <div class="opg">
      ${card("Bài đăng căn", N(S.fbPost, ln.fbo, S0.fbPost), S.fboOk ? `vào ${S.fboOk.length} lượt nhóm · ${S.fboErr.length} lỗi` : "")}
      ${card("Bài nhóm đã đọc", N(S.fbp, ln.fbp, S0.fbp), S.fbWait ? S.fbWait.length + " chờ xử lý" : "")}
      ${card("Bình luận đã gửi", N(S.fbCmt, ln.fbp, S0.fbCmt))}
      ${card("Tin Messenger", N(S.fbIb, ln.fbp, S0.fbIb))}
      ${card("Khách tìm căn", N(S.fbKhach, ln.fbp, S0.fbKhach), S.fbPhoneK ? S.fbPhoneK.length + " SĐT khách" : "")}
      ${card("Chủ đăng căn", N(S.fbChu, ln.fbp, S0.fbChu))}
    </div>
    ${S.fbGroups ? `<table class="opt"><tr><th>Nhóm FB (ra khách/chủ nhiều nhất)</th><th>Đọc</th><th>Khách</th><th>Chủ</th><th>SĐT</th></tr>${S.fbGroups.slice(0, 10).map(g => `<tr><td>${esc(g.grp)}</td><td>${g.read}</td><td>${g.khach}</td><td>${g.chu}</td><td>${g.phone}</td></tr>`).join("") || '<tr><td colspan="5" class="muted">Chưa đọc bài nhóm nào trong kỳ</td></tr>'}</table>` : '<div class="na">Nhóm FB: chưa có số</div>'}
    <h4 class="oph">Web và giỏ hàng</h4>
    <div class="opg">
      ${card("Căn còn hàng", N(S.uOk, ln.u))}
      ${card("Căn mới", N(S.uNew, ln.u, S0.uNew))}
      ${card("Đổi giá (từ nhóm)", N(S.zGia, ln.zi, S0.zGia))}
      ${card("Căn đã hết", N(S.uDone, ln.u, S0.uDone))}
      ${card("Căn thiếu ảnh", N(S.uNoPh, ln.u))}
      ${card("Tới hạn hỏi lại", N(S.uStale, ln.u))}
      ${card("Khách để SĐT trên web", N(S.webLead, ln.lead, S0.webLead))}
      ${card("Tài khoản vào web", N(S.visits, ln.vis, S0.visits))}
    </div>
    ${H ? `<h4 class="oph">Nhật ký từng giờ ${esc(vnDay(P.from).split("-").reverse().join("/"))}</h4>
    <table class="opt"><tr><th>Giờ</th><th>Lịch</th><th>Zalo</th><th>FB</th><th>Ghi chú</th></tr>${H.map(x => `<tr class="${x.empty ? "em" : x.now ? "nw" : ""}"><td>${x.h}h</td><td>${x.side}</td>
      <td>${x.future ? "" : `${x.z.sent} tin gửi · ${x.z.bot} tự trả lời · ${x.z.read} bài nhóm${x.z.fail ? ` · <span class="e">${x.z.fail} lỗi</span>` : ""}`}</td>
      <td>${x.future ? "" : `${x.f.read} bài đọc · ${x.f.khach} khách tìm · ${x.f.cmt} bình luận · ${x.f.post} lượt đăng${x.sdt ? ` · <b>${x.sdt} SĐT mới (khách + chủ)</b>` : ""}${x.f.err ? ` · <span class="e">${x.f.err} lỗi</span>` : ""}`}</td>
      <td>${x.future ? '<span class="muted">chưa tới</span>' : x.now ? "đang chạy" : x.empty ? '<span class="e">trống: không bên nào chạy</span>' : x.side === "Cả hai" ? (!x.fN ? '<span class="e">FB không chạy</span>' : !x.zN ? '<span class="e">Zalo không chạy</span>' : "") : (x.side === "FB" && !x.fN && x.zN) ? "giờ FB nhưng chỉ Zalo chạy" : (x.side === "Zalo" && !x.zN && x.fN) ? "giờ Zalo nhưng chỉ FB chạy" : ""}</td></tr>`).join("")}</table>` : ""}
    <h4 class="oph">Lỗi ${S.errs ? `(${S.errN})` : ""}</h4>
    ${S.errs == null ? '<div class="na">chưa có số</div>' : S.errs.length ? `<table class="opt"><tr><th>Bên</th><th>Lý do</th><th>Số lần</th><th>Đã tự sửa</th></tr>${S.errs.slice(0, 15).map((g, i) => { const id = "e" + i; DETAIL[id] = { list: g.list, line: e => `${esc(e.who || "")} · ${hm(e.at)}${e.fixed ? " · đã làm lại được" : ""}` };
      const f = g.list.filter(e => e.fixed).length; return `<tr><td>${g.src}</td><td>${esc(g.why)}</td><td><button type="button" class="opn" data-d="${id}">${g.list.length}</button></td><td>${f ? f + "/" + g.list.length : "chưa"}</td></tr>`; }).join("")}</table>` : '<div class="muted">Không có lỗi trong kỳ 👍</div>'}
  </div>`;
  box.querySelectorAll("[data-p]").forEach(b => b.onclick = () => { box.dataset.p = b.dataset.p; box.innerHTML = ""; loadOps(box); });
  box.querySelectorAll("[data-d]").forEach(b => b.onclick = () => {
    const d = DETAIL[b.dataset.d], det = box.querySelector("#opDet"); if (!d) return;
    const L = Array.isArray(d.list) ? d.list : [];
    det.hidden = false; det.innerHTML = `<div style="display:flex;gap:8px;align-items:center"><b>${esc(b.closest(".opc")?.querySelector(".opl")?.textContent || b.closest("tr")?.firstElementChild?.textContent || "Chi tiết")}</b> <span class="muted">${L.length} dòng</span><button type="button" class="btn sm" style="margin-left:auto" id="opX">Đóng</button></div>${L.length ? `<ol>${L.slice(0, 200).map(x => `<li>${d.line(x)}</li>`).join("")}</ol>` : '<div class="muted">Không có dòng nào</div>'}`;
    det.querySelector("#opX").onclick = () => det.hidden = true; det.scrollIntoView({ block: "nearest", behavior: "smooth" });
  });
  clearInterval(timer); timer = setInterval(() => { if (!box.isConnected || box.closest("section")?.hidden) return clearInterval(timer); if (box.querySelector("#opDet")?.hidden !== false) loadOps(box); }, 60e3);
}
