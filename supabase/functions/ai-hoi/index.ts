// Ô hỏi AI trên web giỏ hàng (anh dặn 14/12/2026): hỏi tự do, AI đọc giỏ hàng người hỏi đang thấy rồi trả lời + chọn căn.
// Khoá AI do anh tự dán vào Supabase → Edge Functions → Secrets: GEMINI_API_KEY (miễn phí) hoặc ANTHROPIC_API_KEY.
// Danh sách căn do trình duyệt gửi lên = đúng những căn tài khoản đó được xem (đã ẩn mã/liên hệ theo quyền), nên AI không lộ thêm gì.
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type", "Access-Control-Allow-Methods": "POST, OPTIONS" };
const J = (o: unknown, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...CORS, "Content-Type": "application/json" } });

const RULES = `Bạn là trợ lý của Minh Thuận Group, môi giới độc lập căn hộ Vinhomes Grand Park (TP Thủ Đức, Q9). KHÔNG phải trang chủ đầu tư.
Trả lời tiếng Việt, ngắn gọn, tự nhiên, xưng "em", gọi người hỏi là "anh" (hoặc "chị" nếu họ xưng vậy). Không dùng "bạn/mình".
Người hỏi gõ tự do, có thể sai chính tả, viết tắt, không dấu: 2pn, 1pn+, ct = cho thuê, 7tr5 = 7,5 triệu, 3ty45 = 3,45 tỷ, bc = ban công, ntrong = nhà trống, ntcb = nội thất cơ bản, full nt, view nk = nội khu, MT161 = mã tin 161.
Giá thuê tính triệu/tháng, giá bán tính tỷ. "Giá tốt" = căn rẻ nhất trong phân khu + loại căn.
CHỈ dùng danh sách căn được gửi kèm, KHÔNG bịa căn, giá, thông tin. Không có căn hợp thì nói thật và gợi ý nới điều kiện (giá, phân khu, loại căn).
Ưu tiên căn còn hàng (status ok). Chọn đúng nhu cầu: đúng loại thuê/bán, loại căn, phân khu, giá trong ngân sách (vượt tối đa 5% thì ghi rõ).
Không tự nêu SĐT hay tên chủ nhà nếu danh sách không có. Không hứa giá, không nhận cọc, không hứa dẫn đi xem.
KHÔNG mở đầu bằng "Dạ em chào", không chào hỏi, không giới thiệu bản thân: vào thẳng câu trả lời. Cấm dùng "bạn", "mình", "anh/chị".
Người hỏi thường là Admin/Sales/CTV đang tìm căn cho khách: trả lời như đồng nghiệp, nêu mã căn (cột ma) hoặc mã tin (cột mt), giá, điểm hợp nhu cầu, mỗi căn 1 dòng.
Admin có thêm cột nguon (Sale tên Zalo / Chủ nhà / Hàng anh), nhom (nhóm Zalo lấy tin), sdt_nguon (có/THIẾU), zalo, thieu (ảnh, SĐT nguồn, khai thác). Hỏi kiểu "căn nào thiếu SĐT", "căn của Mai Bắc", "lọc căn thiếu ảnh" thì LỌC đúng theo các cột này, nêu tổng số và liệt kê.
Hỏi để tìm căn cho khách: tối đa 8 id. Hỏi để LỌC / liệt kê / đếm: trả tối đa 40 id, answer ghi tổng số và nhóm gọn (vd theo người đăng).
Khi người hỏi DÁN BÀI ĐĂNG hoặc gửi ẢNH CHỤP bài đăng/tin nhắn của người khác: đọc ra loại thuê/bán, loại căn, phân khu/toà, diện tích, giá, tầng, hướng, nội thất, mã căn nếu có; rồi tìm căn TRÙNG trên giỏ (cùng phân khu + loại căn + diện tích lệch ≤2m² + giá lệch ≤5%; bài không ghi mã/tầng thì KHÔNG cần khớp mã/tầng, cứ khớp các ý trên là TRÙNG). Giá ghi 2.9 hay 2,9 là như nhau; so số chứ không so chữ. Nếu căn đầu tiên em chọn khớp các ý trên thì đó là căn TRÙNG, KHÔNG được ghi "❌". Có căn trùng thì BẮT BUỘC mở đầu "✅ Căn này có trên giỏ:" + mã căn/mã tin, giá trên giỏ (ghi rõ nếu giá khác bài đăng). Không có thì "❌ Chưa có trên giỏ" + tóm tắt thông tin đọc được để nhập hàng, rồi gợi ý tối đa 3 căn gần giống. Không nói "chưa đúng 100%".
Phần BỘ NHỚ (nếu có) là luật, kiến thức dự án, bài mẫu và hướng dẫn dùng web của Minh Thuận Group: LUÔN làm theo, ưu tiên hơn hiểu biết chung. Câu hỏi về cách dùng web, hoa hồng, phí, luật, dự án thì trả lời theo BỘ NHỚ, ids để rỗng; BỘ NHỚ không có thì nói thật là em chưa có thông tin, anh hỏi Admin 0933114527, không tự bịa.
Trả về DUY NHẤT JSON: {"answer":"câu trả lời (gọn, có thể xuống dòng)","ids":["id căn theo thứ tự hợp nhất"]}`;

// Google hay đổi tên model: thử lần lượt, model nào chạy được thì nhớ lại dùng tiếp. Tắt "suy nghĩ" cho nhanh.
const GM = [Deno.env.get("GEMINI_MODEL"), "gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-lite-latest", "gemini-flash-latest"].filter(Boolean) as string[];
let gmOk = "";
type Img = { mime: string; data: string } | null;
// Cách tắt/giảm "suy nghĩ" khác nhau theo đời model: thử lần lượt, nhớ cách chạy được cho từng model
const THINK: (Record<string, unknown> | null)[] = [{ thinkingLevel: "minimal" }, { thinkingBudget: 0 }, { thinkingLevel: "low" }, null];
const thinkOk: Record<string, number> = {};
let TRACE: string[] = [];
async function gemini(key: string, sys: string, user: string, img: Img = null) {
  let last = "";
  for (const model of gmOk ? [gmOk, ...GM.filter(m => m !== gmOk)] : GM) {
    for (let k = thinkOk[model] ?? 0; k < THINK.length; k++) {
      const gc: Record<string, unknown> = { responseMimeType: "application/json", temperature: 0.3, maxOutputTokens: 6000 };
      if (THINK[k]) gc.thinkingConfig = THINK[k];
      const t0 = Date.now(), ac = new AbortController(), to = setTimeout(() => ac.abort(), 25000);
      let r: Response;
      try { r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, { signal: ac.signal,
        method: "POST", headers: { "Content-Type": "application/json", "x-goog-api-key": key },
        body: JSON.stringify({ systemInstruction: { parts: [{ text: sys }] }, contents: [{ role: "user", parts: [...(img ? [{ inlineData: { mimeType: img.mime, data: img.data } }] : []), { text: user }] }], generationConfig: gc }) }); }
      catch { clearTimeout(to); last = "overloaded (quá 25 giây)"; TRACE.push(`${model}#${k} timeout`); break; }
      clearTimeout(to);
      const d = await r.json();
      TRACE.push(`${model}#${k} ${r.status} ${Date.now() - t0}ms`);
      if (r.ok) { gmOk = model; thinkOk[model] = k; return d?.candidates?.[0]?.content?.parts?.filter((p: { thought?: boolean }) => !p.thought).map((p: { text?: string }) => p.text || "").join("") || ""; }
      last = d?.error?.message || "Gemini lỗi " + r.status;
      if (r.status === 400 && /think|invalid argument|unknown name|invalid value/i.test(last)) continue;   // model không nhận kiểu tắt suy nghĩ này → thử kiểu khác
      break;
    }
    if (!(/no longer available|not found|not supported|invalid argument|overloaded|unavailable|high demand|quota|exhausted/i.test(last))) break;   // lỗi khác thì dừng
  }
  throw new Error(last);
}
async function claude(key: string, sys: string, user: string, img: Img = null) {
  const r = await fetch("https://api.anthropic.com/v1/messages", { method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": key, "anthropic-version": "2023-06-01" },
    body: JSON.stringify({ model: Deno.env.get("CLAUDE_MODEL") || "claude-haiku-5-5", max_tokens: 1200, system: sys, messages: [{ role: "user", content: img ? [{ type: "image", source: { type: "base64", media_type: img.mime, data: img.data } }, { type: "text", text: user }] : user }] }) });
  const d = await r.json(); if (!r.ok) throw new Error(d?.error?.message || "Claude lỗi " + r.status);
  return (d?.content || []).map((c: { text?: string }) => c.text || "").join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  try {
    const gk = Deno.env.get("GEMINI_API_KEY"), ck = Deno.env.get("ANTHROPIC_API_KEY");
    if (!gk && !ck) return J({ error: "NO_KEY" });
    // Chỉ tài khoản đã đăng nhập + đã duyệt mới hỏi được (khoá anon công khai không đủ), giữ lượt miễn phí cho anh
    const SU = Deno.env.get("SUPABASE_URL"), AK = Deno.env.get("SUPABASE_ANON_KEY") || "", auth = req.headers.get("Authorization") || "";
    const ur = await fetch(`${SU}/auth/v1/user`, { headers: { Authorization: auth, apikey: AK } });
    const usr = ur.ok ? await ur.json() : null; if (!usr?.id) return J({ error: "LOGIN" }, 401);
    const pr = await fetch(`${SU}/rest/v1/profiles?id=eq.${usr.id}&select=status`, { headers: { Authorization: auth, apikey: AK } });
    const prof = pr.ok ? (await pr.json())[0] : null; if (prof?.status !== "approved") return J({ error: "LOGIN" }, 403);
    const b = await req.json();
    const q = String(b?.q || "").slice(0, 600).trim(); if (!q) return J({ error: "EMPTY" });
    const units = Array.isArray(b?.units) ? b.units.slice(0, 600) : [];
    const hist = Array.isArray(b?.history) ? b.history.slice(-6) : [];
    const who = String(b?.who || "").slice(0, 40);
    const list = units.map((u: Record<string, unknown>) => Object.values(u).map(v => String(v ?? "").replace(/[\n|]+/g, " ").slice(0, 160)).join("|")).join("\n");
    const head = units[0] ? Object.keys(units[0]).join("|") : "";
    const user = `Người hỏi: ${who}\nHôm nay: ${new Date().toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" })}\n` +
      (hist.length ? "Trao đổi trước:\n" + hist.map((h: { q?: string; a?: string }) => `- Hỏi: ${String(h.q || "").slice(0, 300)}\n  Đáp: ${String(h.a || "").slice(0, 400)}`).join("\n") + "\n" : "") +
      `Giỏ hàng (${units.length} căn, cột: ${head}):\n${list}\n\nCâu hỏi: ${q}`;
    const im = b?.image && typeof b.image.data === "string" && b.image.data.length < 4_000_000 && /^image\/(jpeg|png|webp)$/.test(b.image.mime) ? { mime: b.image.mime, data: b.image.data } : null;
    // Bộ nhớ trợ lý (bảng ai_memory, RLS tự lọc theo quyền người hỏi)
    let mem = "";
    try { const mr = await fetch(`${SU}/rest/v1/ai_memory?active=eq.true&select=kind,body&order=kind,id&limit=300`, { headers: { Authorization: auth, apikey: AK } });
      if (mr.ok) { const L: Record<string, string> = { luat: "Luật", du_an: "Dự án", mau: "Bài mẫu", huong_dan: "Cách dùng web" };
        mem = (await mr.json()).map((m: { kind: string; body: string }) => `- [${L[m.kind] || m.kind}] ${m.body}`).join("\n").slice(0, 24000); } } catch { /* bỏ qua */ }
    const sys = mem ? RULES + "\n\nBỘ NHỚ:\n" + mem : RULES;
    TRACE = [];
    let raw = "";
    if (gk) { try { raw = await gemini(gk, sys, user, im); } catch (e) {   // máy Google đông khách: chờ 2 giây thử lại 1 lần
      if (!/demand|overloaded|unavailable|quota|exhausted|25 giây/i.test(String((e as Error)?.message))) throw e;
      await new Promise(r => setTimeout(r, 2000)); raw = await gemini(gk, sys, user, im); } }
    else raw = await claude(ck!, sys, user, im);
    let out: { answer?: string; ids?: string[] } = {};
    try { out = JSON.parse(raw.replace(/^```(json)?|```$/g, "").trim()); }
    catch { const m = raw.match(/"answer"\s*:\s*"((?:[^"\\]|\\.)*)/); const ids = [...raw.matchAll(/"([0-9a-f]{8}-[0-9a-f-]{27})"/g)].map(x => x[1]);
      out = { answer: m ? m[1].replace(/\\n/g, "\n").replace(/\\"/g, '"') : raw.slice(0, 1500), ids }; }
    const ok = new Set(units.map((u: { id?: string }) => String(u.id)));
    return J({ answer: String(out.answer || "").slice(0, 2000), ids: (out.ids || []).map(String).filter(id => ok.has(id)).slice(0, 40), by: gk ? "gemini" : "claude", model: gk ? gmOk : "", trace: TRACE.slice(-8) });
  } catch (e) { return J({ error: String((e as Error)?.message || e).slice(0, 300) }, 200); }
});
