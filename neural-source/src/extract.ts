import { Unzip, UnzipInflate, unzipSync } from "fflate";
import { blocks, type Section } from "./knowledge";

const max = 360;
let binaryCache: Promise<Record<string, Uint8Array>> | undefined;
class DocumentAssets {
  async fetch({ kind, filename }: { kind: string; filename: string }) {
    if (!["cMapUrl", "standardFontDataUrl"].includes(kind))
      throw Error("Unknown PDF resource");
    if (!binaryCache)
      binaryCache = fetch(
        new URL("./neural/pdf-resources.bin", document.baseURI),
      )
        .then(async (r) => {
          if (!r.ok) throw Error("Failed to fetch PDF resources");
          return unzipSync(new Uint8Array(await r.arrayBuffer()));
        })
        .catch((e) => {
          binaryCache = undefined;
          throw e;
        });
    const value = (await binaryCache)[kind + "/" + filename];
    if (!value) throw Error("Missing PDF asset");
    return value.slice();
  }
}
const tooMany = "单次最多处理 360 页或小节，请把资料分成几份后导入。";
type Progress = (s: string) => void;
const pause = () => new Promise<void>((r) => setTimeout(r, 0));
function xml(data: Uint8Array) {
  const source = new TextDecoder().decode(data);
  if (/<!DOCTYPE|<!ENTITY/i.test(source))
    throw Error("无法读取包含外部定义的文档。");
  const doc = new DOMParser().parseFromString(source, "application/xml");
  if (doc.querySelector("parsererror"))
    throw Error("文档内部格式异常，请用 Office 重新另存后导入。");
  return doc;
}
const children = (el: Document | Element, tag: string) =>
  Array.from(el.getElementsByTagNameNS("*", tag));
const attr = (el: Element | undefined, n: string) =>
  el ? Array.from(el.attributes).find((a) => a.localName === n)?.value : "";
function text(el: Element) {
  return children(el, "*")
    .map((n) =>
      n.localName === "t"
        ? n.textContent
        : n.localName === "tab"
          ? "\t"
          : n.localName === "br"
            ? "\n"
            : "",
    )
    .join("")
    .trim();
}
function officeParts(bytes: Uint8Array, word: boolean) {
  const parts = new Map<string, Uint8Array>();
  let bytesOut = 0,
    files = 0;
  const zip = new Unzip((entry) => {
    if (++files > 12000) throw Error("文档内部文件过多，请拆分后导入。");
    if (
      !(
        word
          ? /^word\/(document|styles)\.xml$/
          : /^ppt\/(slides\/slide\d+\.xml|_rels\/presentation\.xml\.rels|presentation\.xml)$/
      ).test(entry.name)
    )
      return;
    const chunks: Uint8Array[] = [];
    let length = 0;
    entry.ondata = (err, chunk, final) => {
      if (err) throw Error("无法解压 Office 文档，请确认文件未损坏或加密。");
      length += chunk.byteLength;
      bytesOut += chunk.byteLength;
      if (length > 12000000 || bytesOut > 30000000)
        throw Error("文档解压后内容过大，请拆分后再试。");
      chunks.push(chunk);
      if (final) {
        const buf = new Uint8Array(length);
        let start = 0;
        for (const c of chunks) {
          buf.set(c, start);
          start += c.length;
        }
        parts.set(entry.name, buf);
      }
    };
    entry.start();
  });
  zip.register(UnzipInflate);
  for (let start = 0; start < bytes.length; start += 8192)
    zip.push(bytes.subarray(start, start + 8192), start + 8192 >= bytes.length);
  return parts;
}
function slidePaths(parts: Map<string, Uint8Array>) {
  const manifest = parts.get("ppt/presentation.xml"),
    links = parts.get("ppt/_rels/presentation.xml.rels");
  const fallback = [...parts.keys()]
    .filter((n) => n.startsWith("ppt/slides/"))
    .sort((a, b) => a.localeCompare(b, "en", { numeric: true }));
  if (!manifest || !links) return fallback;
  const targets = new Map(
    children(xml(links), "Relationship").map((e) => [
      e.getAttribute("Id"),
      e.getAttribute("Target"),
    ]),
  );
  const order = children(xml(manifest), "sldId").map((s) => {
    const id =
      Array.from(s.attributes).find((a) => a.localName === "id" && a.prefix)
        ?.value || "";
    const path = targets.get(id)?.replace(/^\/?ppt\/|^\.\//, "");
    return "ppt/" + path;
  });
  return order.length ? order : fallback;
}
async function ppt(
  parts: Map<string, Uint8Array>,
  progress: Progress,
  signal: AbortSignal,
) {
  const paths = slidePaths(parts),
    list: Section[] = [];
  if (!paths.length) throw Error("没有找到幻灯片。请确认文件为未加密的 PPTX。");
  if (paths.length > max) throw Error(tooMany);
  for (const [i, path] of paths.entries()) {
    signal.throwIfAborted();
    if (i % 10 === 0) {
      progress("读取幻灯片 " + (i + 1) + " / " + paths.length);
      await pause();
    }
    const data = parts.get(path);
    if (!data) continue;
    const doc = xml(data);
    const titleShape = children(doc, "sp").find((s) =>
      ["title", "ctrTitle"].includes(attr(children(s, "ph")[0], "type") || ""),
    );
    const paragraphs = children(doc, "p")
      .map(text)
      .filter((s) => s && s !== String(i + 1));
    if (!paragraphs.length) continue;
    const title = (titleShape ? text(titleShape) : "") || paragraphs[0];
    list.push({
      section: "第 " + (i + 1) + " 张幻灯片",
      title: title.slice(0, 85),
      body: paragraphs.join("\n"),
    });
  }
  return { list, skipped: paths.length - list.length };
}
function docx(parts: Map<string, Uint8Array>, name: string) {
  const main = parts.get("word/document.xml");
  if (!main) throw Error("请使用未加密的 DOCX 文件。");
  const style = parts.get("word/styles.xml"),
    heads = new Set<string>();
  if (style)
    for (const s of children(xml(style), "style")) {
      const label = attr(children(s, "name")[0], "val") || "";
      if (/heading|标题|^title$/i.test(label))
        heads.add(attr(s, "styleId") || "");
    }
  const doc = xml(main);
  const lines = children(doc, "p")
    .filter((p) => p.prefix !== "a")
    .map((p, i) => {
      const style = attr(children(p, "pStyle")[0], "val") || "",
        line = text(p);
      const heading =
        heads.has(style) ||
        /^(heading\d?|title|标题\d?)$/i.test(style) ||
        children(p, "outlineLvl").length > 0 ||
        /^第[\d一二三四五六七八九十]+[章节讲]/.test(line);
      return { position: i + 1, text: line, title: heading ? line : "" };
    });
  return { list: blocks(lines, name, "段"), skipped: 0 };
}
async function pdf(bytes: Uint8Array, progress: Progress, signal: AbortSignal) {
  const engine = await import("pdfjs-dist/legacy/build/pdf.mjs");
  engine.GlobalWorkerOptions.workerSrc = new URL(
    "./neural/pdf.worker.js",
    document.baseURI,
  ).href;
  signal.throwIfAborted();
  const task = engine.getDocument({
    data: bytes,
    BinaryDataFactory: DocumentAssets,
    useWorkerFetch: false,
    cMapPacked: true,
    useWasm: false,
    disableFontFace: true,
  });
  const stop = () => void task.destroy();
  signal.addEventListener("abort", stop, { once: true });
  try {
    const doc = await task.promise;
    if (doc.numPages > max) throw Error(tooMany);
    const list: Section[] = [];
    let count = 0;
    for (let i = 1; i <= doc.numPages; i++) {
      signal.throwIfAborted();
      progress("读取 PDF 第 " + i + " / " + doc.numPages + " 页");
      const page = await doc.getPage(i);
      const content = await page.getTextContent();
      const lines: { s: string; h: number }[] = [];
      let y = 0,
        x = 0,
        s = "",
        h = 0;
      function flush() {
        if (s.trim()) lines.push({ s: s.trim(), h });
        s = "";
        h = 0;
      }
      for (const part of content.items) {
        if (!("str" in part)) continue;
        const [px, py] = part.transform.slice(4);
        if (s && Math.abs(py - y) > Math.max(3, part.height * 0.64)) flush();
        if (s && px - x > part.height * 0.2 && !/\s$/.test(s)) s += " ";
        s += part.str.replace(/[\u2e80-\u2fdf]/g, (ch) => ch.normalize("NFKC"));
        y = py;
        x = px + part.width;
        h = Math.max(h, part.height);
        if (part.hasEOL) flush();
      }
      flush();
      page.cleanup();
      const meaningful = lines.filter(
        (l) => !/^[-–\s]*\d{1,4}[-–\s]*$/.test(l.s),
      );
      if (!meaningful.length) continue;
      const title = meaningful
        .slice(0, 6)
        .reduce((a, b) => (b.h > a.h * 1.08 && b.s.length <= 100 ? b : a)).s;
      const body = lines.map((l) => l.s).join("\n");
      count += body.length;
      if (count > 2400000)
        throw Error("文字超过本机处理上限，请拆分 PDF 再导入。");
      list.push({
        section: "第 " + i + " 页",
        title: title.slice(0, 76),
        body,
      });
    }
    return { list, skipped: doc.numPages - list.length };
  } catch (e) {
    if (e instanceof Error && e.name === "PasswordException")
      throw Error("PDF 需要密码，请先使用可读取的副本。");
    throw e;
  } finally {
    signal.removeEventListener("abort", stop);
    if (!signal.aborted) await task.destroy();
  }
}
export async function extract(
  file: File,
  progress: Progress,
  signal: AbortSignal,
) {
  if (file.size > 40 * 1024 * 1024)
    throw Error("文件超过 40 MB，请拆分后导入。");
  if (!file.size) throw Error("这是一个空文件。");
  const format = file.name.split(".").pop()?.toLowerCase();
  const name = file.name.replace(/\.[^.]+$/, "");
  if (!format || !["docx", "pptx", "pdf", "md", "txt"].includes(format))
    throw Error(
      "支持 PDF、PPTX、DOCX、MD 和 TXT。旧版 PPT 或 DOC 请先另存为新版格式。",
    );
  progress("正在读取文字…");
  const data = new Uint8Array(await file.arrayBuffer());
  signal.throwIfAborted();
  let result: { list: Section[]; skipped: number };
  if (format === "pdf") result = await pdf(data, progress, signal);
  else if (format === "docx" || format === "pptx") {
    const parts = officeParts(data, format === "docx");
    signal.throwIfAborted();
    result =
      format === "docx"
        ? docx(parts, name)
        : await ppt(parts, progress, signal);
  } else {
    if (data.length > 4000000) throw Error("文字较多，请拆分成多份导入。");
    const lines = new TextDecoder("utf-8", { fatal: true })
      .decode(data)
      .split(/\r?\n/)
      .map((s, i) => ({
        position: i + 1,
        text: s,
        title: s.match(/^#{1,6}\s+(.+)/)?.[1] || "",
      }));
    result = { list: blocks(lines, name, "行"), skipped: 0 };
  }
  if (result.list.length > max) throw Error(tooMany);
  if (!result.list.length)
    throw Error(
      "未读到文字。扫描件和纯图片需要先做文字识别，再导入带文字层的文件。",
    );
  if (result.list.some((s) => s.body.length > 50000))
    throw Error("有一节超过 5 万字，请拆成较短的小节再导入。");
  return result;
}
