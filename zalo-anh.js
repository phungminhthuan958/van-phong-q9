// Đưa ảnh căn từ Zalo lên kho ảnh của web, không cần lưu file về máy.
// Ảnh Zalo thường ở dạng JXL (trình duyệt chưa đọc được), nên giải mã bằng bộ giải mã
// đặt sẵn trong web (lib/jxl, @jsquash/jxl 1.1.0), rồi đổi sang JPEG cạnh dài tối đa 1600px.
// Dùng trong tab app.html đã đăng nhập:
//   const { importPhotos } = await import('./zalo-anh.js');
//   const { urls, fail } = await importPhotos('S5.02.18.08', ['https://photo-stal-...jxl?jxlstatus=1', ...]);
import { sb } from "./supa.js";

const BUCKET = "unit-photos";
let jxlDecode;

async function toBitmap(blob) {
  try { return await createImageBitmap(blob); } catch {}
  if (!jxlDecode) jxlDecode = (await import("./lib/jxl/decode.js")).default;
  const img = await jxlDecode(await blob.arrayBuffer());
  return await createImageBitmap(img);
}

export async function toJpeg(blob, max = 1600) {
  const bm = await toBitmap(blob);
  const s = Math.min(1, max / Math.max(bm.width, bm.height));
  const w = Math.round(bm.width * s), h = Math.round(bm.height * s);
  const cv = document.createElement("canvas"); cv.width = w; cv.height = h;
  cv.getContext("2d").drawImage(bm, 0, 0, w, h);
  return await new Promise(r => cv.toBlob(r, "image/jpeg", 0.85));
}

export async function importPhotos(code, urls, { max = 8 } = {}) {
  // ảnh lưu ở u/ (không mang mã căn trong đường dẫn, 4/12)
  const safe = String(code || "can").replace(/[^\w.-]+/g, "_");
  const out = [], fail = [];
  for (const u of urls.slice(0, max)) {
    try {
      const r = await fetch(u);
      if (!r.ok) throw new Error("HTTP " + r.status);
      const jpg = await toJpeg(await r.blob());
      const path = `u/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
      const { error } = await sb.storage.from(BUCKET).upload(path, jpg, { contentType: "image/jpeg", cacheControl: "31536000" });
      if (error) throw error;
      out.push(sb.storage.from(BUCKET).getPublicUrl(path).data.publicUrl);
    } catch (e) { fail.push([u, String(e && e.message || e)]); }
  }
  return { urls: out, fail };
}
