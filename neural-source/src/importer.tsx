"use client";
import { useEffect, useRef, useState } from "react";
import {
  FileUp,
  FileText,
  ChevronDown,
  Check,
  LoaderCircle,
  CloudOff,
  Link2,
} from "lucide-react";
import { day, type Space, type Note } from "./data";
import { matchCourse, makeNotes, proposals, type Proposal } from "./knowledge";

export function Importer({
  d,
  courseId,
  save,
}: {
  d: Space;
  courseId: string;
  save: (notes: Note[]) => void;
}) {
  const picker = useRef<HTMLInputElement>(null),
    request = useRef<AbortController | null>(null);
  const [filename, file] = useState(""),
    [items, set] = useState<Proposal[]>([]),
    [course, select] = useState(courseId),
    [info, report] = useState(""),
    [error, problem] = useState(""),
    [open, expand] = useState(-1),
    [drag, hover] = useState(false),
    [skip, skipped] = useState(0),
    [review, schedule] = useState(false);
  useEffect(() => () => request.current?.abort(), []);
  async function read(f: File) {
    request.current?.abort();
    const ctrl = new AbortController();
    request.current = ctrl;
    set([]);
    problem("");
    file(f.name);
    report("准备导入…");
    expand(-1);
    skipped(0);
    try {
      const { extract } = await import("./extract");
      const result = await extract(
        f,
        (s) => {
          if (!ctrl.signal.aborted) report(s);
        },
        ctrl.signal,
      );
      ctrl.signal.throwIfAborted();
      report("整理知识点和相关笔记…");
      await new Promise((r) => setTimeout(r, 15));
      ctrl.signal.throwIfAborted();
      const next = proposals(d, result.list);
      select(courseId || matchCourse(d, next, f.name) || d.courses[0].id);
      set(next);
      skipped(result.skipped);
      report("");
    } catch (e) {
      if (ctrl.signal.aborted) return;
      report("");
      problem(
        e instanceof Error && /[\u4e00-\u9fff]/.test(e.message)
          ? e.message
          : "无法读取这份文件。请检查格式或重新另存，文本文件请使用 UTF-8。",
      );
    }
  }
  function patch(index: number, values: Partial<Proposal>) {
    set((old) => old.map((v, i) => (i === index ? { ...v, ...values } : v)));
  }
  const total = items.filter((n) => n.chosen).length,
    duplicates = items.filter((n) => n.duplicate).length;
  const index = new Map<string, Set<string>>();
  function add(tag: string, id: string) {
    const list = index.get(tag) || new Set<string>();
    list.add(id);
    index.set(tag, list);
  }
  d.notes.forEach((n) => n.tags.forEach((t) => add(t, n.id)));
  items.forEach((n, i) => {
    if (n.chosen) n.tags.filter(Boolean).forEach((t) => add(t, "#" + i));
  });
  function links(n: Proposal, i: number) {
    const refs = new Set<string>();
    n.tags.forEach((t) => index.get(t)?.forEach((id) => refs.add(id)));
    refs.delete("#" + i);
    return refs;
  }
  function proceed() {
    const bad = items.findIndex(
      (n) =>
        n.chosen &&
        (!n.title.trim() ||
          !n.body.trim() ||
          n.tags.length > 16 ||
          n.tags.some((t) => t.length > 30)),
    );
    if (bad !== -1) {
      problem(
        items[bad].section +
          " 需要标题和正文，最多 16 个标签，每个不超过 30 字。",
      );
      expand(bad);
      return;
    }
    const notes = makeNotes(items, course, filename, (i) =>
      review ? day(Math.floor(i / 5)) : "",
    );
    if (d.notes.length + notes.length > 2000) {
      problem("笔记数量将超过 2000 篇，请减少勾选。");
      return;
    }
    if (
      new TextEncoder().encode(
        JSON.stringify({ ...d, notes: [...notes, ...d.notes] }),
      ).length > 1699900
    ) {
      problem("导入后将超过 1.7 MB，请减少所选内容。");
      return;
    }
    save(notes);
  }
  return (
    <div className="importBody">
      <input
        hidden
        type="file"
        aria-label="选择课件文件"
        ref={picker}
        accept=".pdf,.pptx,.docx,.txt,.md"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) read(f);
          e.target.value = "";
        }}
      />
      {!items.length ? (
        <>
          {info ? (
            <div className="drop busy" role="status">
              <LoaderCircle className="spin" />
              <strong>{filename}</strong>
              <span>{info}</span>
              <button
                className="link"
                onClick={() => {
                  request.current?.abort();
                  report("");
                }}
              >
                取消读取
              </button>
            </div>
          ) : (
            <button
              className={"drop" + (drag ? " drag" : "")}
              onClick={() => picker.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                hover(true);
              }}
              onDragLeave={() => hover(false)}
              onDrop={(e) => {
                e.preventDefault();
                hover(false);
                const files = e.dataTransfer.files;
                if (files.length === 1) read(files[0]);
                else problem("请一次选择一份资料。");
              }}
            >
              <FileUp />
              <strong>选择文件</strong>
              <span>PDF、PPTX、DOCX、Markdown 或 TXT</span>
              <small>可拖放到这里 · 最大 40 MB</small>
            </button>
          )}
          {error && (
            <p className="urgent" role="alert">
              {error}
            </p>
          )}
          <div className="privacy">
            <CloudOff size={18} />
            在本机提取文字。确认后只保存选中的笔记，原文件不会上传。
          </div>
          <p>
            按页面、幻灯片或章节整理，最多 360
            条。图片和扫描件需要先做文字识别，公式请对照原文核实。
          </p>
        </>
      ) : (
        <>
          <div className="fileLine">
            <FileText size={19} />
            <strong title={filename}>{filename}</strong>
            <button className="link" onClick={() => picker.current?.click()}>
              更换
            </button>
          </div>
          <div className="importPrefs">
            <label>
              保存到
              <select
                aria-label="选择课程"
                value={course}
                onChange={(e) => select(e.target.value)}
              >
                {d.courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <input
                type="checkbox"
                checked={review}
                onChange={(e) => schedule(e.target.checked)}
              />
              加入复习{review ? " · 每天 5 篇" : ""}
            </label>
          </div>
          <p>轻点标题核对正文、标签和自测题。相同标签会在星图中连线。</p>
          {(skip > 0 || duplicates > 0) && (
            <p className="warn">
              {skip > 0 && "跳过 " + skip + " 个无文字页面。"}
              {duplicates > 0 && "有 " + duplicates + " 条正文重复，默认未选。"}
            </p>
          )}
          <div className="between selection">
            <b>
              已选 {total} / {items.length}
            </b>
            <button
              className="link"
              onClick={() =>
                set(
                  items.map((n) => ({ ...n, chosen: total !== items.length })),
                )
              }
            >
              {total === items.length ? "取消全选" : "全选"}
            </button>
          </div>
          <div className="proposals">
            {items.map((n, i) => {
              const refs = links(n, i);
              return (
                <section className="proposal" key={filename + i}>
                  <div className="proposalLine">
                    <input
                      type="checkbox"
                      aria-label={"选择" + n.section}
                      checked={n.chosen}
                      onChange={(e) => patch(i, { chosen: e.target.checked })}
                    />
                    <button
                      className="summary"
                      aria-expanded={open === i}
                      onClick={() => expand(open === i ? -1 : i)}
                    >
                      <span>
                        <small>
                          {n.section}
                          {n.duplicate ? " · 正文重复" : ""}
                        </small>
                        <strong>{n.title || "待填写标题"}</strong>
                        <span className="concepts">
                          {n.tags
                            .filter(Boolean)
                            .slice(0, 4)
                            .map((t, j) => (
                              <span key={j}>#{t}</span>
                            ))}
                          {!!refs.size && (
                            <small>
                              <Link2 size={13} />
                              {refs.size} 篇关联
                            </small>
                          )}
                        </span>
                      </span>
                      <ChevronDown size={17} />
                    </button>
                  </div>
                  {open === i && (
                    <div className="change stack">
                      <label>
                        标题
                        <input
                          maxLength={100}
                          value={n.title}
                          onChange={(e) => patch(i, { title: e.target.value })}
                        />
                      </label>
                      <label>
                        提取的正文
                        <textarea
                          rows={5}
                          maxLength={50000}
                          value={n.body}
                          onChange={(e) => patch(i, { body: e.target.value })}
                        />
                      </label>
                      <label>
                        标签
                        <input
                          value={n.tags.join(" ")}
                          placeholder="用空格分隔"
                          onChange={(e) =>
                            patch(i, {
                              tags: e.target.value.split(/[\s，,、#]+/),
                            })
                          }
                        />
                      </label>
                      {!!refs.size && (
                        <small>
                          关联到{" "}
                          {Array.from(refs)
                            .slice(0, 4)
                            .map((id) =>
                              id[0] === "#"
                                ? items[Number(id.slice(1))].title
                                : d.notes.find((n) => n.id === id)?.title,
                            )
                            .join("、")}
                          {refs.size > 4 ? " 等" : ""}
                        </small>
                      )}
                      <label>
                        自测题
                        <input
                          maxLength={300}
                          value={n.question}
                          onChange={(e) =>
                            patch(i, { question: e.target.value })
                          }
                        />
                      </label>
                    </div>
                  )}
                </section>
              );
            })}
          </div>
          <div className="importEnd">
            {error && (
              <p className="urgent" role="alert">
                {error}
              </p>
            )}
            <button className="primary" disabled={!total} onClick={proceed}>
              <Check size={18} />
              导入 {total} 篇笔记
            </button>
          </div>
        </>
      )}
    </div>
  );
}
