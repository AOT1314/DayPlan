import { useRef, useState } from "react";
import "./photos.css";
export async function compressPhoto(file: File) {
  if (!file.size || file.size > 32000000 || file.type === "image/svg+xml")
    throw Error();
  const img = new Image(),
    url = URL.createObjectURL(file),
    c = document.createElement("canvas");
  try {
    img.src = url;
    await img.decode();
    const ctx = c.getContext("2d");
    if (!ctx) throw Error();
    for (const side of [2200, 1800, 1440, 1080, 800]) {
      const ratio = Math.min(
        1,
        side / Math.max(img.naturalWidth, img.naturalHeight),
      );
      c.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      c.height = Math.max(1, Math.round(img.naturalHeight * ratio));
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.drawImage(img, 0, 0, c.width, c.height);
      for (const quality of [0.86, 0.7]) {
        let result = c.toDataURL("image/webp", quality);
        if (!result.startsWith("data:image/webp;"))
          result = c.toDataURL("image/jpeg", quality);
        if (result.length <= 275000 && result.startsWith("data:image/"))
          return result;
      }
    }
    throw Error();
  } finally {
    URL.revokeObjectURL(url);
    c.width = c.height = 0;
  }
}
export function Photos({
  images,
  remove,
}: {
  images?: string[];
  remove?: (index: number) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState(0),
    [zoom, Z] = useState(false);
  if (!images?.length) return null;
  return (
    <div className={"notePhotos" + (remove ? " thumbs" : "")}>
      {images.map((src, i) => (
        <div key={i}>
          <button
            type="button"
            aria-label={"放大图片 " + (i + 1)}
            onClick={() => {
              select(i);
              Z(false);
              dialog.current?.showModal();
            }}
          >
            <img loading="lazy" src={src} alt={"笔记图片 " + (i + 1)} />
          </button>
          {remove && (
            <button
              type="button"
              aria-label={"移除图片 " + (i + 1)}
              onClick={() => remove(i)}
            >
              移除
            </button>
          )}
        </div>
      ))}
      <dialog
        ref={dialog}
        className="photoView"
        aria-label="图片预览"
        onClose={(e) => e.stopPropagation()}
        onCancel={(e) => e.stopPropagation()}
      >
        <header>
          <button type="button" onClick={() => Z(!zoom)}>
            {zoom ? "适应屏幕" : "放大"}
          </button>
          <button type="button" onClick={() => dialog.current?.close()}>
            完成
          </button>
        </header>
        <div key={String(zoom)}>
          <img
            alt="笔记图片预览"
            src={images[selected]}
            style={{ width: zoom ? "220%" : "100%" }}
            onClick={() => Z(!zoom)}
          />
        </div>
      </dialog>
    </div>
  );
}
