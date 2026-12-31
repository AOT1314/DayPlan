import { mathText } from "./mathText";
import { Photos, compressPhoto } from "./photos";
import {
  planner,
  readSpace,
  writeSpace,
  reportIssue,
  type Overview,
} from "./plan";
("use client");
import { useState, useRef, useEffect, useCallback, FormEvent } from "react";
import {
  CalendarDays,
  CalendarRange,
  NotebookText,
  Orbit,
  ListChecks,
  MessageCircle,
  Folder,
  Settings2,
  Search,
  Plus,
  PanelLeft,
  Check,
  CloudUpload,
  CloudDownload,
  Upload,
  Download,
  Trash2,
  X,
  Pencil,
  CalendarClock,
  FolderPlus,
  CalendarCheck,
  Database,
  SquarePen,
  ChevronLeft,
  Settings,
  BookOpen,
  ChevronRight,
} from "lucide-react";
import {
  Space,
  Note,
  Course,
  day,
  initial,
  rank,
  related,
  palette,
  valid,
} from "./data";
import { Importer } from "./importer";
import { FileUp, Link2, FileText } from "lucide-react";
import { Atlas } from "./atlas";
import { Ask } from "./assistant";
import { useAutoSync } from "./auto-sync";
import { useDevice, DeviceSettings, Alerts } from "./device";

const pages = ["今天", "全部笔记", "知识星图", "复习计划", "学习助手", "日程"];
const icons = [
  CalendarDays,
  NotebookText,
  Orbit,
  ListChecks,
  MessageCircle,
  CalendarRange,
];
function Mark({ c, small = false }: { c: Course; small?: boolean }) {
  return (
    <span
      className={small ? "mark small" : "mark"}
      style={{ color: palette[c.color] }}
    >
      <Folder />
    </span>
  );
}
function blank(course: string): Note {
  return {
    id: "",
    course,
    title: "",
    tags: [],
    question: "",
    body: "",
    updated: 0,
    due: day(),
    level: 0,
  };
}
function dateLabel(date: string) {
  return !date
    ? "未安排"
    : date === day()
      ? "今天"
      : date === day(1)
        ? "明天"
        : date.slice(5).replace("-", "/") + (date < day() ? " · 逾期" : "");
}
function when(n: Note) {
  if (n.sample) return "示例";
  const m = Math.floor((Date.now() - n.updated) / 60000);
  return m < 1
    ? "刚刚"
    : m < 60
      ? m + " 分钟前"
      : m < 1440
        ? Math.floor(m / 60) + " 小时前"
        : new Date(n.updated).toLocaleDateString("zh-CN");
}
const newID = () => crypto.randomUUID();
function Editor({
  budget,
  note,
  courses,
  save,
  toast,
}: {
  note: Note;
  budget: number;
  courses: Course[];
  save: (n: Note) => void;
  toast: (s: string) => void;
}) {
  const [title, t] = useState(note.title),
    [body, b] = useState(note.body);
  const [images, setImages] = useState(note.images || []),
    [loading, load] = useState(false);
  const left =
    budget -
    images.reduce((a, s) => a + s.length + 3, 0) -
    new Blob([JSON.stringify(body), JSON.stringify(title)]).size;
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    const val = (k: string) => String(f.get(k) || "").trim();
    if (loading) return toast("图片处理中，请稍候");
    if ((!body.trim() && !images.length) || !title.trim()) {
      toast("请填写标题，再写正文或添加图片");
      return;
    }
    const tags = [
      ...new Set(
        val("tags")
          .split(/[，,、\s#]+/)
          .filter(Boolean),
      ),
    ];
    if (tags.length > 16 || tags.some((s) => s.length > 30)) {
      toast("最多 16 个标签，每个不超过 30 字");
      return;
    }
    save({
      ...note,
      id: note.id || newID(),
      title: title.trim(),
      body: body.trim(),
      images: images.length ? images : undefined,
      tags,
      course: val("course"),
      question: val("question"),
      due: val("due"),
      updated: Date.now(),
      sample: false,
    });
  }
  return (
    <form id="writeNote" className="stack" onSubmit={submit}>
      <label>
        <input
          aria-label="标题"
          className="noteTitle"
          maxLength={100}
          value={title}
          onChange={(e) => t(e.target.value)}
          required
          placeholder="这次学到了什么？"
          autoFocus
        />
      </label>
      <label>
        <textarea
          aria-label="笔记正文"
          rows={9}
          maxLength={50000}
          placeholder="记录要点、例题或代码…"
          required={!images.length}
          value={body}
          onChange={(e) => b(e.target.value)}
        />
      </label>
      <div>
        <label className="link file">
          <Upload size={16} />
          {loading ? "正在处理图片…" : "添加图片"}
          <input
            hidden
            type="file"
            accept="image/*"
            multiple
            disabled={loading}
            onChange={async (e) => {
              const files = Array.from(e.target.files || []);
              e.target.value = "";
              if (!files.length) return;
              if (images.length + files.length > 12)
                return toast("每篇最多添加 12 张图片");
              load(true);
              const next = [...images];
              let remaining = left;
              try {
                for (const file of files) {
                  const photo = await compressPhoto(file);
                  if (photo.length + 3 > remaining)
                    throw Error("空间不足，未添加剩余图片");
                  remaining -= photo.length + 3;
                  next.push(photo);
                }
              } catch (err) {
                toast(
                  err instanceof Error && err.message.startsWith("空间")
                    ? err.message
                    : "图片无法读取，请尝试 JPG 或 PNG 格式",
                );
              } finally {
                setImages(next);
                load(false);
              }
            }}
          />
        </label>
        <small>
          自动压缩 · 笔记空间约剩 {Math.max(0, Math.floor(left / 1000))} KB
        </small>
        <Photos
          images={images}
          remove={
            loading
              ? undefined
              : (i) => setImages(images.filter((_, j) => j !== i))
          }
        />
      </div>
      <div className="between">
        <label className="link file">
          <Upload size={16} />
          导入 TXT、MD 或 C 文件
          <input
            type="file"
            accept=".txt,.md,.c,.h"
            hidden
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                if (file.size > 200000) throw Error();
                const s = await file.text();
                if (s.length + body.length + 2 > 50000) throw Error();
                if (!title) t(file.name.replace(/\.[^.]+$/, "").slice(0, 100));
                b(body ? body + "\n\n" + s : s);
              } catch {
                toast("文件读取失败，单篇笔记最多 5 万字");
              }
            }}
          />
        </label>
        <small>{body.length} / 50000</small>
      </div>
      <div className="fields">
        <label>
          所属课程
          <select name="course" defaultValue={note.course}>
            {courses.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          下次复习日期
          <input type="date" name="due" defaultValue={note.due} />
        </label>
      </div>
      <label>
        标签
        <input
          name="tags"
          defaultValue={note.tags.join(" ")}
          placeholder="用空格分隔，相同标签会在星图中连线"
        />
      </label>
      <label>
        自测问题
        <input
          name="question"
          maxLength={300}
          defaultValue={note.question}
          placeholder="选填，留空时用标题作为复习提示"
        />
      </label>
    </form>
  );
}
type Popup =
  | ""
  | "read"
  | "import"
  | "edit"
  | "course"
  | "settings"
  | "review"
  | "search"
  | "confirm"
  | "remind";
export default function Desk({
  owner,
  fromDisk = false,
}: {
  owner: string;
  fromDisk?: boolean;
}) {
  const key = "neural.1." + owner;
  const [d, set] = useState<Space | null>(null),
    [page, P] = useState(0),
    [cid, C] = useState(""),
    [modal, M] = useState<Popup>(""),
    [current, N] = useState<Note | null>(null),
    [selected, S] = useState<Course | null>(null),
    [collapsed, toggle] = useState(false),
    [drawer, menu] = useState(false),
    [filter, F] = useState(""),
    [focusId, focus] = useState(""),
    [query, A] = useState(""),
    [revealed, R] = useState(false),
    [msg, T] = useState(""),
    [now, time] = useState<Date | null>(null),
    [name, setName] = useState("同学"),
    [rev, V] = useState(0),
    [busy, B] = useState(false),
    [info, I] = useState(""),
    [danger, D] = useState<{ text: string; ok: () => void } | null>(null),
    [tint, hue] = useState(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null),
    dialog = useRef<HTMLDialogElement>(null),
    [fatal, fail] = useState(false);
  function toast(s: string) {
    T(s);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => T(""), 3200);
  }
  function close() {
    if (modal === "search") F("");
    M("");
    I("");
  }
  const go = useCallback((p: number, c = "") => {
    P(p);
    focus("");
    C(c);
    F("");
    M("");
    menu(false);
    A("");
    window.scrollTo(0, 0);
  }, []);
  const read = useCallback((n: Note) => {
    N(n);
    M("read");
  }, []);
  const explore = useCallback(
    ({ c, n }: { c: Course; n?: Note }) => {
      if (n) read(n);
      else go(1, c.id);
    },
    [go, read],
  );
  useEffect(() => {
    try {
      const s = localStorage.getItem(key),
        snap = s ? JSON.parse(s) : { d: initial(), rev: 0, dirty: false };
      if (!valid(snap.d)) throw Error();
      set(snap.d);
      V(snap.rev);
      const action = new URL(location.href).searchParams.get("action");
      if (action === "review") P(3);
      if (action === "atlas") P(2);
      if (action === "planner") P(5);
      if (action === "write") {
        N(blank(snap.d.courses[0].id));
        M("edit");
      }
      if (action) history.replaceState(history.state, "", "./");
      time(new Date());
      setName(localStorage.getItem(key + ".name") || "同学");
      if (!s) localStorage.setItem(key, JSON.stringify(snap));
    } catch {
      fail(true);
    }
    const t = setInterval(() => time(new Date()), 30000);
    const changed = (e: StorageEvent) => {
      if (e.key === key) {
        try {
          const snap = JSON.parse(e.newValue || "");
          if (valid(snap.d)) {
            set(snap.d);
            V(snap.rev);
            M((old) =>
              ["settings", "edit", "import"].includes(old) ? old : "",
            );
            toast("已更新其他标签页的修改");
          }
        } catch {
          fail(true);
        }
      }
    };
    addEventListener("storage", changed);
    return () => {
      clearInterval(t);
      removeEventListener("storage", changed);
    };
  }, [key]);
  useEffect(() => {
    function shortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" && !modal) {
        e.preventDefault();
        F("");
        M("search");
      }
      if (e.key === "Escape") menu(false);
    }
    document.addEventListener("keydown", shortcut);
    return () => document.removeEventListener("keydown", shortcut);
  }, [modal]);
  useEffect(() => {
    const el = dialog.current;
    if (modal && el) {
      if (!el.open) el.showModal();
      el.scrollTop = 0;
    } else el?.close();
  }, [modal]);
  const [overview, summary] = useState<Overview | null>(null);
  useEffect(() => {
    function update(evt: Event) {
      summary((evt as CustomEvent<Overview>).detail);
    }
    window.addEventListener("neural:plan", update);
    return () => window.removeEventListener("neural:plan", update);
  }, []);
  function openPlan(action: "today" | "account" | "task", note?: Note) {
    go(5);
    requestAnimationFrame(() => {
      const api = planner();
      if (!api) {
        toast("日程正在载入，稍后再试");
        return;
      }
      if (action === "task") {
        if (!api.task(note ? "复习 · " + note.title : "", note?.due))
          toast("先完成正在编辑的任务");
      } else api[action]();
    });
  }
  const held = !!modal && modal !== "settings";
  const auto = useAutoSync(key, owner, d, rev, held || busy, (snap) => {
    V(snap.rev);
    set(snap.d);
  });
  const today = day();
  const device = useDevice(
    owner,
    d?.notes.filter((n) => n.due && n.due <= today).length || 0,
    now,
    () => {
      if (!modal) go(3);
      else toast("请先完成当前操作，再打开复习。");
    },
  );
  const previous = useRef(false);
  useEffect(() => {
    if (!previous.current && auto.conflict)
      toast("两端都有修改，已暂停自动同步。请查看空间设置。");
    previous.current = auto.conflict;
  }, [auto.conflict]);
  if (fatal)
    return (
      <div className="loader">
        本地存储不可用或数据格式异常，已暂停写入。请检查浏览器的存储权限。
      </div>
    );
  if (!now || !d)
    return (
      <div className="loader boot">
        <img src="./neural/180.png" alt="Neural" width={78} height={78} />
      </div>
    );
  const data = d;
  function commit(next: Space, r = rev, dirty = true) {
    if (!valid(next)) {
      toast("保存失败，请检查内容和数量限制");
      return false;
    }
    try {
      const stored = JSON.parse(localStorage.getItem(key) || "null");
      if (
        stored &&
        (stored.rev !== rev ||
          JSON.stringify(stored.d) !== JSON.stringify(data))
      ) {
        toast("数据已变化，请先备份当前编辑的内容，再刷新页面。");
        return false;
      }
      const value = JSON.stringify({ d: next, rev: r, dirty });
      if (new TextEncoder().encode(value).length > 1700000) {
        toast("空间已达 1.7 MB，请先导出备份并清理内容");
        return false;
      }
      localStorage.setItem(key, value);
      V(r);
      set(next);
      return true;
    } catch {
      toast("未保存，请检查浏览器剩余空间");
      return false;
    }
  }
  function confirm(text: string, ok: () => void) {
    D({ text, ok });
    M("confirm");
  }
  function edit(n?: Note) {
    N(n || blank(cid || data.courses[0].id));
    M("edit");
  }
  function course(c?: Course) {
    S(c || null);
    hue(c?.color ?? data.courses.length % 6);
    menu(false);
    M("course");
  }
  function settings() {
    menu(false);
    I("");
    M("settings");
  }
  function start(n: Note) {
    N(n);
    R(false);
    M("review");
  }
  function ask(s: string) {
    go(4);
    A(s);
  }
  const by = (id: string) =>
    data.courses.find((c) => c.id === id) || data.courses[0];
  const scheduled = d.notes
      .filter((n) => n.due)
      .sort((a, b) => a.due.localeCompare(b.due)),
    due = scheduled.filter((n) => n.due <= today),
    done = new Set(d.log.filter((l) => l.date === today).map((l) => l.id)).size;
  const total = due.length + done,
    queue = due.slice(0, 3),
    readableDate =
      now.toLocaleDateString("zh-CN", { month: "long", day: "numeric" }) +
      " " +
      now.toLocaleDateString("zh-CN", { weekday: "long" });
  const notes = (filter.trim() ? rank(d, filter) : d.notes).filter(
    (n) => modal === "search" || !cid || n.course === cid,
  );
  function review(n: Note, grade: number) {
    const level = grade === 0 ? 0 : Math.min(5, n.level + grade),
      next = day([1, 3, 7, 14, 30, 60][level]);
    const nextNotes = data.notes.map((x) =>
      x.id === n.id ? { ...x, due: next, level } : x,
    );
    if (
      commit({
        ...data,
        notes: nextNotes,
        log: [...data.log, { date: today, id: n.id }],
      })
    ) {
      const pending = due.find((x) => x.id !== n.id);
      if (pending) start(pending);
      else close();
      toast("已安排下次复习 · " + next);
    }
  }
  async function sync(push: boolean) {
    B(true);
    I("正在连接…");
    try {
      const remote = await readSpace();
      if (push && remote.rev !== rev) {
        I("云端已有修改，请先导出备份。");
        return;
      }
      const x = push
        ? { ...remote, ...(await writeSpace(data, rev, remote)) }
        : remote;
      if (push) {
        if (commit(data, x.rev, false)) I("已上传到私人空间 · 版本 " + x.rev);
      } else if (!x.rev) I("云端还没有备份，请先从有笔记的设备上传。");
      else if (valid(x.data))
        confirm(
          "读取云端版本 " +
            x.rev +
            " 将替换此设备上的课程、笔记与复习记录。建议先导出本地备份。",
          () => {
            if (commit(x.data!, x.rev, false)) {
              go(0);
              toast("已读取云端版本 " + x.rev);
            }
          },
        );
      else throw Error();
    } catch (error) {
      I(reportIssue(error));
    } finally {
      B(false);
    }
  }
  function backup() {
    const u = URL.createObjectURL(
      new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }),
    );
    const a = document.createElement("a");
    a.href = u;
    a.download = "NEURAL-" + today + ".json";
    a.click();
    setTimeout(() => URL.revokeObjectURL(u), 2500);
  }
  const recentList = d.notes.filter((n) => !n.sample || !queue.includes(n));
  const center = page === 2 ? d.notes.find((n) => n.id === focusId) : undefined;
  const neighbors = center ? d.notes.filter((n) => related(n, center)) : [];
  const inView = notes.find((n) => n.id === focusId) ?? notes[0];
  const openNote = (n: Note) => {
    go(1);
    focus(n.id);
  };
  const empty = (
    <div className="empty">
      {filter ? "没有找到相关笔记" : "暂无笔记"}
      <button className="link" onClick={() => edit()}>
        新建笔记
      </button>
    </div>
  );
  function rows(list: Note[], plan = false) {
    return list.length
      ? list.map((n) => {
          const c = by(n.course);
          return (
            <button
              key={n.id}
              className={"row " + (plan ? "task" : "memo")}
              onClick={() => (plan ? start(n) : openNote(n))}
            >
              {plan && (
                <span
                  className="checkring"
                  style={{ borderColor: palette[c.color] }}
                />
              )}
              <span className="rowmain">
                <strong>{n.title}</strong>
                <small>
                  {plan ? (
                    c.name
                  ) : (
                    <>
                      <span className="meta">{when(n)}</span>
                      {mathText(n.body.slice(0, 120))}
                    </>
                  )}
                </small>
              </span>
              {plan && page !== 0 && (
                <small className={n.due < today ? "urgent" : ""}>
                  {dateLabel(n.due)}
                </small>
              )}
              {!plan && <ChevronRight size={15} />}
            </button>
          );
        })
      : empty;
  }
  function removeNote(n: Note) {
    confirm("删除《" + n.title + "》及其复习记录？", () => {
      if (
        commit({
          ...data,
          notes: data.notes.filter((x) => x.id !== n.id),
          log: data.log.filter((l) => l.id !== n.id),
        })
      ) {
        focus("");
        close();
      }
    });
  }
  function reader(n: Note) {
    return (
      <article className="reader" key={n.id}>
        <div className="readerTools">
          {page === 1 && (
            <button className="back" onClick={() => focus("")}>
              <ChevronLeft />
              笔记
            </button>
          )}
          <button title="编辑" aria-label="编辑" onClick={() => edit(n)}>
            <Pencil />
          </button>
          <button
            title="安排复习"
            aria-label="安排复习"
            onClick={() => openPlan("task", n)}
          >
            <CalendarClock />
          </button>
          <button title="自测" aria-label="自测" onClick={() => start(n)}>
            <BookOpen />
          </button>
          <button
            title="问助手"
            aria-label="问助手"
            onClick={() => ask(n.title + " " + n.question)}
          >
            <MessageCircle />
          </button>
          <button
            title="删除笔记"
            aria-label="删除笔记"
            onClick={() => removeNote(n)}
          >
            <Trash2 />
          </button>
        </div>
        <div className="paper">
          <small>
            {by(n.course).name}　
            {n.sample
              ? "示例笔记"
              : new Date(n.updated).toLocaleString("zh-CN", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}
          </small>
          <h2>{n.title}</h2>
          {n.source && (
            <button
              className="sourceLine"
              title="查找同一份资料的笔记"
              onClick={() => {
                go(1);
                F(n.source!.file);
              }}
            >
              <FileText size={16} />
              <span>{n.source.file}</span>
              <small>{n.source.section}</small>
            </button>
          )}
          {(n.source && n.body.trimStart().startsWith(n.title + "\n")
            ? n.body.trimStart().slice(n.title.length).trimStart()
            : n.body
          )
            .split(/\n\n+/)
            .map((p, i) =>
              /<[^>]+>|;\s*(?:\n|$)|^while\s*\(/m.test(p) ? (
                <pre key={i} className="code">
                  {p}
                </pre>
              ) : (
                <p key={i}>{mathText(p)}</p>
              ),
            )}
          <Photos images={n.images} />
          <div className="wrap tags">
            {n.tags.map((t) => (
              <button
                key={t}
                onClick={() => {
                  go(1);
                  F(t);
                }}
              >
                #{t}
              </button>
            ))}
          </div>
          <button
            className="link toGraph"
            onClick={() => {
              go(2);
              focus(n.id);
            }}
          >
            <Orbit size={17} />
            在星图中查看
          </button>
          <div className="readingReview">
            <button onClick={() => start(n)}>
              <CalendarClock size={17} />
              下次复习　{dateLabel(n.due)}
            </button>
            {n.question && <p>{mathText(n.question)}</p>}
          </div>
          {data.notes.some((x) => related(n, x)) && (
            <div className="stack references">
              <h3>相关笔记</h3>
              {data.notes
                .filter((x) => related(n, x))
                .map((x) => (
                  <button
                    className="link"
                    key={x.id}
                    onClick={() => openNote(x)}
                  >
                    {x.title}
                  </button>
                ))}
            </div>
          )}
        </div>
      </article>
    );
  }
  function nav(mobile = false) {
    return [0, 5, 1, 2, 3, 4].map((i) => {
      const label = pages[i];
      const Icon = icons[i];
      return (
        <button
          key={i}
          className={page === i && (!cid || mobile) ? "active" : ""}
          onClick={() => go(i)}
        >
          <Icon />
          <span>
            {mobile
              ? ["今天", "笔记", "星图", "复习", "助手", "日程"][i]
              : label}
          </span>
          {i === 3 && !mobile && due.length > 0 && <em>{due.length}</em>}
        </button>
      );
    });
  }
  const sections = pages;
  const title = cid ? by(cid).name : sections[page];
  const mTitles = {
    read: "笔记",
    import: "导入资料",
    edit: current?.id ? "编辑笔记" : "新建笔记",
    course: selected ? "管理课程" : "新建课程",
    settings: "空间设置",
    review: "卡片复习",
    search: "搜索笔记",
    confirm: "请确认",
    remind: "复习提醒",
    "": "",
  };
  const create = (
    <button
      aria-label="新建笔记"
      className="composeIcon"
      title="新建笔记"
      onClick={() => edit()}
    >
      <SquarePen />
    </button>
  );
  const searchBox = (
    <div className="searchbox">
      <Search size={18} />
      <input
        placeholder="搜索笔记、课程、标签…"
        value={filter}
        autoFocus={modal === "search"}
        onChange={(e) => F(e.target.value)}
        aria-label="搜索笔记"
      />
    </div>
  );
  return (
    <div
      className={
        "shell" + (collapsed ? " fold" : "") + (drawer ? " drawer" : "")
      }
    >
      {drawer && (
        <button
          aria-label="关闭菜单"
          className="scrim"
          onClick={() => menu(false)}
        />
      )}
      <aside>
        <div className="brand">
          Neural
          <button
            className="pc"
            aria-label="折叠侧栏"
            onClick={() => toggle(true)}
          >
            <PanelLeft />
          </button>
          <button
            className="mob"
            onClick={() => menu(false)}
            aria-label="收起菜单"
          >
            <X />
          </button>
        </div>
        <nav>{nav()}</nav>
        <div className="sidebarTitle">
          课程
          <button
            title="新建课程"
            aria-label="新建课程"
            onClick={() => course()}
          >
            <Plus size={17} />
          </button>
        </div>
        <div className="courseList">
          {d.courses.map((c) => (
            <button
              key={c.id}
              onClick={() => go(1, c.id)}
              className={cid === c.id ? "active" : ""}
            >
              <Mark c={c} small />
              <span>{c.name}</span>
              <small>{d.notes.filter((n) => n.course === c.id).length}</small>
            </button>
          ))}
        </div>
        <div className="foot">
          <button aria-label="空间设置" className="profile" onClick={settings}>
            <span className="avatar">{name.slice(-1)}</span>
            <span>{name}</span>
            <Settings />
          </button>
        </div>
      </aside>
      <div
        className={
          "work page" +
          page +
          (page === 1 && focusId && inView ? " reading" : "")
        }
      >
        <main>
          <div className="intro">
            <div className="headline">
              {collapsed && (
                <button
                  className="pc tool"
                  onClick={() => toggle(false)}
                  aria-label="展开侧栏"
                >
                  <PanelLeft />
                </button>
              )}
              <button
                className="mob tool"
                aria-label="打开菜单"
                onClick={() => menu(true)}
              >
                <PanelLeft />
              </button>
              <h1>{title}</h1>
              {page === 0 && <span className="date">{readableDate}</span>}
              {page === 1 && <small className="amount">{notes.length}</small>}
              {page === 3 && (
                <span className="date">
                  今天已完成 {done} / {total}
                </span>
              )}
            </div>
            <div className="toolbar">
              {(page === 0 || page === 1) && (
                <button
                  aria-label="导入资料"
                  title="导入资料"
                  className="importTool"
                  onClick={() => {
                    T("");
                    if (!device.online) {
                      toast("导入资料需要联网加载解析工具，笔记仍可离线编辑。");
                      return;
                    }
                    M("import");
                  }}
                >
                  <FileUp />
                  <span>导入</span>
                </button>
              )}
              {cid && (
                <button title="管理课程" onClick={() => course(by(cid))}>
                  <Settings2 />
                </button>
              )}
              {page === 1 && !cid && (
                <button title="新建课程" onClick={() => course()}>
                  <FolderPlus />
                </button>
              )}
              {page !== 1 && page !== 5 && (
                <button
                  title="搜索笔记 (Ctrl K)"
                  aria-label="搜索笔记"
                  onClick={() => {
                    F("");
                    M("search");
                  }}
                >
                  <Search />
                </button>
              )}
              {page === 5 ? (
                <button
                  aria-label="添加任务"
                  className="composeIcon"
                  onClick={() => openPlan("task")}
                >
                  <Plus />
                </button>
              ) : (
                create
              )}
            </div>
          </div>
          {device.reminder && due.length > 0 && (
            <div role="status" className="connection">
              <span>今天还有 {due.length} 篇笔记待复习</span>
              <button
                className="link"
                onClick={() => {
                  device.dismiss();
                  go(3);
                }}
              >
                去复习
              </button>
              <button
                className="link"
                aria-label="稍后复习"
                onClick={device.dismiss}
              >
                <X size={18} />
              </button>
            </div>
          )}
          {(!device.online || auto.conflict || fromDisk) && (
            <div className="connection">
              <span>
                {!device.online
                  ? auto.enabled
                    ? "离线中，修改已存到本机，联网后同步"
                    : "离线中，修改仅保存在本机"
                  : auto.conflict
                    ? "两端都有修改，自动同步已暂停"
                    : "网络已恢复，可重新载入在线版本"}
              </span>
              {auto.conflict ? (
                <button className="link" onClick={settings}>
                  空间设置
                </button>
              ) : fromDisk && device.online ? (
                <button className="link" onClick={() => location.reload()}>
                  重新载入
                </button>
              ) : null}
            </div>
          )}
          <iframe
            id="scheduleWindow"
            title="DayPlan 日程"
            src="./planner.html"
            hidden={page !== 5}
            onLoad={() => summary(planner()?.state() ?? null)}
          />
          {page === 0 && (
            <div className="today">
              <div className="dayPreview">
                <button className="peek" onClick={() => openPlan("today")}>
                  <span className="dateBadge">
                    <small>
                      {["日", "一", "二", "三", "四", "五", "六"][now.getDay()]}
                    </small>
                    <b>{now.getDate()}</b>
                  </span>
                  <span>
                    <small>
                      {overview?.name
                        ? (overview.live ? "正在进行" : "下一项") +
                          " · " +
                          overview.start +
                          " – " +
                          overview.end
                        : "DayPlan · 今日日程"}
                    </small>
                    <strong>
                      {overview?.name ||
                        (overview?.total
                          ? "今天的安排已结束"
                          : "查看日程和任务")}
                    </strong>
                  </span>
                </button>
                <button
                  className="addSlot"
                  title="添加任务"
                  aria-label="添加任务"
                  onClick={() => openPlan("task")}
                >
                  <Plus size={21} />
                </button>
              </div>
              <Atlas d={d} open={explore} expand={() => go(2)} />
              <div className="columns">
                <section className="daily">
                  <div className="between">
                    <h2>
                      <button onClick={() => go(3)}>
                        待复习 <span className="amount">{due.length}</span>
                      </button>
                    </h2>
                    <button
                      className="link"
                      onClick={() => (queue.length ? start(queue[0]) : go(3))}
                    >
                      {queue.length ? "开始复习" : "查看计划"}
                    </button>
                  </div>
                  {queue.length ? (
                    rows(queue, true)
                  ) : (
                    <div className="empty">
                      <CalendarCheck />
                      {done ? "今天的复习已完成" : "今天没有待复习的笔记"}
                    </div>
                  )}
                  {due.length > 3 && (
                    <button className="link more" onClick={() => go(3)}>
                      还有 {due.length - 3} 篇
                    </button>
                  )}
                </section>
                <section className="recent">
                  <div className="between">
                    <h2>最近笔记</h2>
                    <button className="link" onClick={() => go(1)}>
                      查看全部
                    </button>
                  </div>
                  {rows((recentList.length ? recentList : d.notes).slice(0, 4))}
                </section>
              </div>
            </div>
          )}
          {page === 1 && (
            <section className="catalog split">
              <div className="notesList">
                {searchBox}
                <div className="listItems">
                  {notes.length
                    ? notes.map((n) => (
                        <button
                          key={n.id}
                          className={
                            "listItem" +
                            (inView?.id === n.id ? " selected" : "")
                          }
                          onClick={() => {
                            focus(n.id);
                            window.scrollTo(0, 0);
                          }}
                        >
                          <strong>{n.title}</strong>
                          <small>
                            <span className="meta">{when(n)}</span>
                            {mathText(n.body.slice(0, 90))}
                          </small>
                          {!cid && (
                            <small className="folderline">
                              <Folder size={14} />
                              {by(n.course).name}
                            </small>
                          )}
                        </button>
                      ))
                    : empty}
                </div>
              </div>
              <div className="readingPane" key={inView?.id}>
                {inView ? (
                  reader(inView)
                ) : (
                  <div className="empty">未选择笔记</div>
                )}
              </div>
            </section>
          )}
          {page === 2 && (
            <>
              {center && (
                <div className="between focusInfo">
                  <strong>
                    {center.title} · {neighbors.length} 篇关联
                  </strong>
                  <button className="link" onClick={() => go(2)}>
                    全部星图
                  </button>
                </div>
              )}
              <Atlas
                key={center?.id || "all"}
                center={center}
                d={d}
                large
                open={explore}
                expand={() => go(2)}
              />
              {center ? (
                <section className="relations">
                  {neighbors.length ? (
                    neighbors.map((n) => (
                      <button
                        className="row"
                        key={n.id}
                        onClick={() => read(n)}
                      >
                        <Link2 size={17} />
                        <span className="rowmain">
                          <strong>{n.title}</strong>
                          <small>
                            {by(n.course).name}　
                            {n.tags
                              .filter((t) => center.tags.includes(t))
                              .map((t) => "#" + t)
                              .join(" ")}
                          </small>
                        </span>
                        <ChevronRight size={16} />
                      </button>
                    ))
                  ) : (
                    <p>
                      还没有共同标签。给这篇笔记和其他笔记加上同一个标签，就能在这里看到连线。
                    </p>
                  )}
                </section>
              ) : (
                <div className="wrap tabs">
                  {d.courses.map((c) => (
                    <button
                      className="chip"
                      key={c.id}
                      onClick={() => go(1, c.id)}
                    >
                      <Mark small c={c} />
                      {c.name}
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          {page === 3 && (
            <section className="plan">
              <div className="between">
                <h2>今天</h2>
                {!!due.length && (
                  <button className="link" onClick={() => start(due[0])}>
                    开始复习
                  </button>
                )}
              </div>
              {due.length ? rows(due, true) : <p>今天没有待复习的笔记。</p>}
              <h2 className="later">接下来</h2>
              {scheduled.length > due.length ? (
                rows(scheduled.slice(due.length), true)
              ) : (
                <p>在笔记中选择日期，就能安排下一次复习。</p>
              )}
            </section>
          )}
          {page === 4 && (
            <Ask
              owner={owner}
              online={device.online}
              key={query}
              start={query}
              d={d}
              open={read}
              toast={toast}
              save={(note, title, body) =>
                edit({
                  ...blank(note?.course || d.courses[0].id),
                  title,
                  body,
                  tags: note?.tags || [],
                  due: "",
                })
              }
            />
          )}
        </main>
      </div>
      <nav className="bottom">{nav(true)}</nav>
      <dialog
        className={modal}
        ref={dialog}
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) close();
        }}
        onClick={(e) => {
          if (
            !busy &&
            modal !== "edit" &&
            modal !== "import" &&
            e.target === dialog.current
          )
            close();
        }}
      >
        <div className="dialogBody" key={modal}>
          <div className="between modhead">
            {modal === "edit" ? (
              <button className="link cancel" onClick={close}>
                取消
              </button>
            ) : (
              <h2>{mTitles[modal]}</h2>
            )}
            {modal === "edit" ? (
              <button
                className="finish"
                title="保存笔记"
                aria-label="保存笔记"
                form="writeNote"
                type="submit"
              >
                <Check />
              </button>
            ) : (
              <>
                <button onClick={close} disabled={busy} aria-label="关闭">
                  <X />
                </button>
              </>
            )}
          </div>
          {modal === "import" && (
            <Importer
              d={d}
              courseId={cid}
              save={(notes) => {
                if (commit({ ...d, notes: [...notes, ...d.notes] })) {
                  go(1, notes[0].course);
                  focus(notes[0].id);
                  toast("已加入 " + notes.length + " 篇笔记和星图");
                }
              }}
            />
          )}
          {modal === "edit" && current && (
            <Editor
              budget={
                1699000 -
                new Blob([
                  JSON.stringify({
                    ...d,
                    notes: d.notes.filter((n) => n.id !== current.id),
                  }),
                ]).size
              }
              note={current}
              courses={d.courses}
              toast={toast}
              save={(n) => {
                const fresh = d.notes.find((row) => row.id === n.id);
                const copy =
                  current.id &&
                  JSON.stringify(fresh) !== JSON.stringify(current);
                if (copy) {
                  n = {
                    ...n,
                    id: newID(),
                    title: n.title.slice(0, 95) + " · 副本",
                  };
                }
                if (
                  commit({
                    ...d,
                    notes: [n, ...d.notes.filter((x) => x.id !== n.id)],
                  })
                ) {
                  close();
                  F("");
                  if (cid && cid !== n.course) C(n.course);
                  if (page === 1) focus(n.id);
                  toast(
                    copy
                      ? "其他页面已修改此笔记，已另存为副本。"
                      : "笔记已保存",
                  );
                }
              }}
            />
          )}
          {modal === "search" && (
            <>
              {searchBox}
              {rows(notes)}
            </>
          )}
          {modal === "remind" && (
            <>
              <p>今天还有 {due.length} 篇待复习</p>
              {due.length > 0 && rows(due, true)}
              <button className="link" onClick={() => go(3)}>
                全部复习计划
              </button>
            </>
          )}
          {modal === "read" && current && reader(current)}
          {modal === "review" && current && (
            <div className="stack" key={current.id}>
              <small>
                {by(current.course).name}　/　{current.title}
              </small>
              <h2>{mathText(current.question || current.title)}</h2>
              {revealed ? (
                <>
                  <pre>{mathText(current.body)}</pre>
                  <Photos images={current.images} />
                  <h3>记得怎么样？</h3>
                  <div className="grades">
                    {["忘记了", "有印象", "已掌握"].map((g, i) => (
                      <button
                        className="soft"
                        key={i}
                        onClick={() => review(current, i)}
                      >
                        {g}
                        <small>
                          {i
                            ? [1, 3, 7, 14, 30, 60][
                                Math.min(5, current.level + i)
                              ]
                            : 1}{" "}
                          天后
                        </small>
                      </button>
                    ))}
                  </div>
                </>
              ) : (
                <>
                  <p>试着不看笔记，用自己的话回答。</p>
                  <button className="primary" onClick={() => R(true)}>
                    查看答案
                  </button>
                </>
              )}
            </div>
          )}
          {modal === "course" && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                const name = String(
                  new FormData(e.currentTarget).get("name"),
                ).trim();
                if (
                  !name ||
                  d.courses.some(
                    (c) => c.name === name && c.id !== selected?.id,
                  )
                ) {
                  toast("请填写不重复的课程名");
                  return;
                }
                const c = { id: selected?.id || newID(), name, color: tint };
                if (
                  commit({
                    ...d,
                    courses: selected
                      ? d.courses.map((x) => (x.id === c.id ? c : x))
                      : [...d.courses, c],
                  })
                )
                  go(1, c.id);
              }}
            >
              <label>
                课程名称
                <input
                  autoFocus
                  required
                  maxLength={24}
                  name="name"
                  defaultValue={selected?.name}
                />
              </label>
              <div className="wrap">
                {palette.map((color, i) => (
                  <button
                    aria-label={"配色 " + (i + 1)}
                    type="button"
                    className={"swatch" + (i === tint ? " chosen" : "")}
                    key={color}
                    style={{ background: color }}
                    onClick={() => hue(i)}
                  >
                    {i === tint && <Check />}
                  </button>
                ))}
              </div>
              <button className="primary">保存课程</button>
              {selected && d.courses.length > 1 && (
                <button
                  type="button"
                  className="delete"
                  onClick={() => {
                    if (d.notes.some((n) => n.course === selected.id))
                      toast("请先移走或删除本课程的笔记");
                    else
                      confirm("删除空课程“" + selected.name + "”？", () => {
                        if (
                          commit({
                            ...d,
                            courses: d.courses.filter(
                              (c) => c.id !== selected.id,
                            ),
                          })
                        )
                          go(1);
                      });
                  }}
                >
                  删除空课程
                </button>
              )}
            </form>
          )}
          {modal === "confirm" && danger && (
            <div className="stack">
              <p>{danger.text}</p>
              <div className="wrap">
                <button className="dark" onClick={danger.ok}>
                  确认
                </button>
                <button className="soft" onClick={close}>
                  取消
                </button>
              </div>
            </div>
          )}
          {modal === "settings" && (
            <div className="stack settings">
              <label>
                本机称呼
                <input
                  maxLength={10}
                  defaultValue={name}
                  onChange={(e) => {
                    const s = e.target.value.trim() || "同学";
                    setName(s);
                    localStorage.setItem(key + ".name", s);
                  }}
                />
              </label>
              <DeviceSettings
                device={device}
                auto={auto}
                busy={busy}
                rev={rev}
                linked={!!overview?.connected}
                manage={() => openPlan("account")}
              />
              {!auto.enabled && overview?.connected && (
                <>
                  <div className="wrap">
                    <button
                      disabled={busy}
                      className="primary"
                      onClick={() =>
                        confirm(
                          "把笔记、课程和复习记录上传至私有 DayPlan-Data 仓库？日程文件不受影响。",
                          () => {
                            settings();
                            void sync(true);
                          },
                        )
                      }
                    >
                      <CloudUpload size={18} />
                      上传当前版本
                    </button>
                    <button
                      disabled={busy}
                      className="soft"
                      onClick={() => sync(false)}
                    >
                      <CloudDownload size={18} />
                      读取云端
                    </button>
                  </div>
                  <small>
                    {info || "当前设备对应的云端版本 · " + (rev || "未同步")}
                  </small>
                </>
              )}
              <Alerts device={device} />
              <h3>
                <Database />
                本地数据
              </h3>
              <p>
                课程、笔记和复习记录合计最多 1.7
                MB。清除浏览器数据前，请先导出。备份中包含笔记原文。
              </p>
              <div className="wrap">
                <button disabled={busy} className="soft" onClick={backup}>
                  <Download size={18} />
                  导出备份
                </button>
                <label className="soft file">
                  <Upload size={18} />
                  恢复备份
                  <input
                    hidden
                    disabled={busy}
                    type="file"
                    accept=".json"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      try {
                        if (f.size > 6000000) throw Error();
                        const next = JSON.parse(await f.text());
                        if (!valid(next)) throw Error();
                        confirm(
                          "用备份中的 " +
                            next.notes.length +
                            " 篇笔记覆盖本机数据？",
                          () => {
                            if (commit(next)) go(0);
                          },
                        );
                      } catch {
                        toast("无法读取这份备份");
                      }
                    }}
                  />
                </label>
              </div>
              {d.notes.some((n) => n.sample) && (
                <button
                  disabled={busy}
                  className="delete"
                  onClick={() =>
                    confirm(
                      "清除所有未编辑的示例笔记？你修改过的内容、个人笔记和课程都会保留。",
                      () => {
                        const notes = d.notes.filter((n) => !n.sample);
                        if (
                          commit({
                            ...d,
                            notes,
                            log: d.log.filter((l) =>
                              notes.some((n) => n.id === l.id),
                            ),
                          })
                        )
                          go(0);
                      },
                    )
                  }
                >
                  清除示例笔记
                </button>
              )}
            </div>
          )}
        </div>
        {msg && (
          <div role="status" className="toast">
            {msg}
          </div>
        )}
      </dialog>
      {!modal && msg && (
        <div role="status" className="toast">
          {msg}
        </div>
      )}
    </div>
  );
}
