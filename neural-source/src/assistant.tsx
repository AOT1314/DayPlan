"use client";
import { useState, useRef, useEffect, useMemo } from "react";
import {
  Cpu,
  RefreshCw,
  NotebookPen,
  Clipboard,
  FileText,
  SendHorizontal,
  ExternalLink,
} from "lucide-react";
import { CloudSetup, hasCloud, generateCloud, type Access } from "./cloud";
import { rank, Space, Note } from "./data";

import {
  discover,
  residency,
  buildPrompt,
  generate,
  snippet,
  preferred,
} from "./local-ai";

function Answer({
  value,
  notes,
  open,
}: {
  value: string;
  notes: Note[];
  open: (n: Note) => void;
}) {
  return (
    <div className="answerText">
      {value.split(/(```[^]*?```)/g).map((part, k) =>
        part.startsWith("```") ? (
          <pre className="code" key={k}>
            {part.slice(3, -3).replace(/^[a-zA-Z+#]*\n/, "")}
          </pre>
        ) : (
          <span key={k}>
            {part.split(/(\[\d{1,3}\]|\*\*[^*\n]+\*\*)/g).map((v, i) => {
              const n = notes[Number(v.slice(1, -1)) - 1];
              if (v.startsWith("**")) return <b key={i}>{v.slice(2, -2)}</b>;
              if (/^\[\d+\]$/.test(v) && n)
                return (
                  <button
                    className="citation"
                    title={n.title}
                    key={i}
                    onClick={() => open(n)}
                  >
                    {v}
                  </button>
                );
              return v;
            })}
          </span>
        ),
      )}
    </div>
  );
}
export function Ask({
  owner,
  online,
  save,
  d,
  start,
  open,
  toast,
}: {
  owner: string;
  online: boolean;
  save: (note: Note | undefined, title: string, body: string) => void;
  d: Space;
  start: string;
  open: (n: Note) => void;
  toast: (msg: string) => void;
}) {
  const [q, setQ] = useState(start),
    [query, search] = useState(start),
    [mode, choose] = useState("search"),
    [answer, show] = useState(""),
    [busy, setBusy] = useState(false),
    [model, setModel] = useState(""),
    [models, setModels] = useState<string[]>([]),
    [status, report] = useState("");
  const [access, authorize] = useState<Access | null>(hasCloud);
  const [without, exclude] = useState<string[]>([]),
    [usage, setUsage] = useState(0);
  const cloud = mode === "cloud";
  const abort = useRef<AbortController | null>(null),
    discovery = useRef<AbortController | null>(null);
  const [task, setTask] = useState(0),
    [checking, inspect] = useState(false),
    [hardware, setHardware] = useState(""),
    [error, fail] = useState(""),
    [produced, credit] = useState("");
  const matches = useMemo(
    () => (query ? rank(d, query).slice(0, 4) : []),
    [d, query],
  );
  const hits = cloud ? matches.filter((n) => !without.includes(n.id)) : matches;
  const prompt = buildPrompt(query, hits, task);
  useEffect(
    () => () => {
      abort.current?.abort();
      discovery.current?.abort();
    },
    [],
  );
  function reset() {
    abort.current?.abort();
    abort.current = null;
    setBusy(false);
    show("");
    fail("");
    credit("");
    setUsage(0);
  }
  async function connect() {
    discovery.current?.abort();
    const control = new AbortController();
    discovery.current = control;
    inspect(true);
    report("");
    setHardware("");
    setModel("");
    setModels([]);
    try {
      const names = await discover(
        AbortSignal.any([control.signal, AbortSignal.timeout(6500)]),
      );
      if (control.signal.aborted) return;
      setModels(names);
      setModel(names[0] || "");
      if (!names.length)
        report(
          "服务已启动，但没有可用的本机模型。请用 Neural-Local.cmd 启动项目自带的模型。",
        );
    } catch {
      if (!control.signal.aborted)
        report(
          /iPhone|iPad|Android/i.test(navigator.userAgent)
            ? "本机模型仅连接当前设备。请在运行模型的 Windows 电脑上打开 Neural，手机可切换到「云端模型」使用 DeepSeek。"
            : "请确认本机 Ollama 已启动并允许当前站点来源。需要时可改用云端模型。",
        );
    } finally {
      if (!control.signal.aborted) inspect(false);
    }
  }
  function switchMode(next: string) {
    if (mode === next) return;
    reset();
    choose(next);
    exclude([]);
    discovery.current?.abort();
    inspect(false);
    if (next === "local") connect();
  }
  async function ask(question: string) {
    if (busy || !question) return;
    reset();
    const local = mode === "local";
    const sources = local ? rank(d, question).slice(0, 4) : hits;
    const text = buildPrompt(question, sources, task);
    const controller = new AbortController();
    abort.current = controller;
    const signal = AbortSignal.any([
      controller.signal,
      AbortSignal.timeout(150000),
    ]);
    setBusy(true);
    search(question);
    setQ(question);
    try {
      if (local) {
        setHardware("");
        await generate(model, text, signal, (value) => {
          if (!controller.signal.aborted) show(value);
        });
        if (controller.signal.aborted) return;
        credit(model);
        residency(model)
          .then((result) => {
            if (!controller.signal.aborted) setHardware(result);
          })
          .catch(() => {});
      } else {
        const response = await generateCloud(text, signal);
        const data = (await response.json()) as {
          answer?: string;
          model?: string;
          tokens?: number;
          limited?: boolean;
          reason?: string;
        };
        if (controller.signal.aborted) return;
        if (!response.ok) {
          const problems: Record<number, string> = {
            401:
              data.reason === "expired"
                ? "此设备凭据已过期，请移除密钥后重新配置。"
                : "API 密钥验证失败，请移除并检查密钥。",
            402: "DeepSeek API 可用余额不足。",
            403: "DeepSeek 拒绝了请求，请检查密钥权限。",
            429: "请求过于频繁，请稍后重试。",
          };
          fail(
            problems[response.status] || "云端未能完成本次生成，请稍后再试。",
          );
          return;
        }
        if (!data.answer) throw Error("missing");
        show(
          data.answer + (data.limited ? "\n\n（回答达到输出长度上限）" : ""),
        );
        credit(data.model || "DeepSeek");
        setUsage(data.tokens || 0);
      }
    } catch (e) {
      if (!controller.signal.aborted)
        fail(
          signal.aborted
            ? "等待超时，请缩短问题或重试。"
            : local
              ? "生成中断。请检查本机服务并重新连接，未改用云端。"
              : "浏览器无法连接 DeepSeek，可能是网络或跨域限制。可复制提问到 DeepSeek 使用。",
        );
    } finally {
      if (abort.current === controller) setBusy(false);
    }
  }
  function find(s: string) {
    reset();
    setQ(s);
    if (s.trim() !== query) exclude([]);
    search(s.trim());
  }
  function saveAnswer() {
    const refs = hits
      .map(
        (n, i) =>
          "[" +
          (i + 1) +
          "] " +
          n.title +
          (n.source ? " · " + n.source.file + " " + n.source.section : ""),
      )
      .join("\n");
    save(
      hits[0],
      (["讲解", "自测", "整理"][task] + " · " + query).slice(0, 98),
      query +
        "\n\n" +
        answer +
        "\n\n生成模型：" +
        produced +
        (refs ? "\n参考笔记\n" + refs : ""),
    );
  }
  const local = mode === "local";
  return (
    <section className="card ask stack">
      <div className="wrap">
        {["本地检索", "本机模型", "云端模型"].map((label, i) => {
          const key = ["search", "local", "cloud"][i];
          return (
            <button
              key={key}
              disabled={busy}
              className={mode === key ? "chip selected" : "chip"}
              aria-pressed={mode === key}
              onClick={() => switchMode(key)}
            >
              {label}
            </button>
          );
        })}
      </div>
      {local && (
        <>
          <div className="engineLine">
            <Cpu size={19} />
            {models.length > 1 ? (
              <select
                aria-label="选择本机模型"
                disabled={busy}
                value={model}
                onChange={(e) => {
                  reset();
                  setHardware("");
                  setModel(e.target.value);
                }}
              >
                {models.map((m) => (
                  <option key={m}>{m}</option>
                ))}
              </select>
            ) : (
              <b>
                {checking
                  ? "正在连接本机…"
                  : model === preferred
                    ? "Qwen3 · 4B"
                    : model || "未连接本机"}
              </b>
            )}
            {model && <small>{hardware || "仅在这台设备运行"}</small>}
            <button
              className="link"
              title="重新连接"
              aria-label="重新连接"
              disabled={busy || checking}
              onClick={() => {
                reset();
                connect();
              }}
            >
              <RefreshCw size={16} className={checking ? "spin" : ""} />
              {!model && !checking ? "重新连接" : ""}
            </button>
          </div>
          {status && <p className="localHint">{status}</p>}
        </>
      )}
      {cloud && !online && (
        <p className="localHint">
          当前离线，DeepSeek 需要联网。可以继续本地检索或预览提问。
        </p>
      )}
      {cloud && online && (
        <CloudSetup
          owner={owner}
          access={access}
          busy={busy}
          onChange={(next) => {
            authorize(next);
            reset();
          }}
        />
      )}
      {(local || cloud) && (
        <>
          <div className="taskChoices">
            {["讲解", "出题", "整理笔记"].map((label, i) => (
              <button
                key={i}
                className={task === i ? "active" : ""}
                aria-pressed={task === i}
                disabled={busy}
                onClick={() => {
                  reset();
                  setTask(i);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
      <form
        className="compose"
        onSubmit={(e) => {
          e.preventDefault();
          if (local) {
            if (model) ask(q.trim());
          } else find(q);
        }}
      >
        <input
          aria-label="问题"
          maxLength={800}
          required
          value={q}
          disabled={busy}
          onChange={(e) => setQ(e.target.value)}
          placeholder={
            local || cloud
              ? [
                  "输入你想弄懂的问题",
                  "输入考点，如链表判环",
                  "输入需要整理的主题",
                ][task]
              : "搜索笔记或提问"
          }
        />
        {busy ? (
          <button
            key="stop"
            type="button"
            className="soft"
            onClick={(event) => {
              event.preventDefault();
              abort.current?.abort();
              abort.current = null;
              setBusy(false);
              fail("已停止生成。");
            }}
          >
            停止生成
          </button>
        ) : (
          <button className="primary" disabled={!q.trim() || (local && !model)}>
            <SendHorizontal size={18} />
            {local ? ["提问", "生成", "整理"][task] : cloud ? "预览" : "检索"}
          </button>
        )}
      </form>
      {busy && !answer && (
        <div role="status" className="pending">
          {local ? "正在本机生成，首次加载可能稍慢…" : "正在等待云端回答…"}
        </div>
      )}
      {error && (
        <p className="urgent" role="alert">
          {error}
        </p>
      )}
      {answer && (
        <div className="generated">
          <Answer value={answer} notes={hits} open={open} />
          {produced && !busy && (
            <div className="wrap">
              <button className="link" onClick={saveAnswer}>
                <NotebookPen size={16} />
                存为笔记
              </button>
              <button
                className="link"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(answer);
                    toast("已复制回答");
                  } catch {
                    toast("请手动选择文字复制");
                  }
                }}
              >
                <Clipboard size={15} />
                复制回答
              </button>
              <small>
                {usage > 0 ? usage + " tokens · " : ""}请对照原文核实
              </small>
            </div>
          )}
        </div>
      )}
      {!query ? (
        <>
          <p>
            {(local || cloud) && task !== 0
              ? "选择一篇笔记作为主题"
              : "最近的自测题"}
          </p>
          {d.notes.slice(0, 4).map((n) => (
            <button
              key={n.id}
              className="suggest"
              onClick={() =>
                find(
                  (local || cloud) && task !== 0
                    ? n.title
                    : n.title + " " + n.question,
                )
              }
            >
              {(local || cloud) && task !== 0 ? n.title : n.question || n.title}
            </button>
          ))}
        </>
      ) : (
        <>
          {q.trim() !== query && (
            <small>
              {local
                ? "下次生成会按新问题匹配笔记。"
                : "问题已修改，请重新提交以更新参考内容。"}
            </small>
          )}
          <h3>
            {cloud
              ? "发送预览"
              : local
                ? "相关笔记"
                : "“" + query + "” 的相关笔记"}
          </h3>
          {!matches.length && (
            <p>
              {cloud
                ? "没有匹配的笔记，本次只发送问题。"
                : "本地没有找到相关内容，试试输入课程名、标题或关键词。"}
            </p>
          )}
          {mode === "cloud" && (
            <>
              {!!matches.length && (
                <div className="referencePicker">
                  <div className="between">
                    <small>附带的笔记节选</small>
                    <button
                      className="link"
                      disabled={busy}
                      onClick={() => {
                        reset();
                        exclude(hits.length ? matches.map((n) => n.id) : []);
                      }}
                    >
                      {hits.length ? "只发问题" : "全部选中"}
                    </button>
                  </div>
                  {matches.map((n) => (
                    <label key={n.id}>
                      <input
                        disabled={busy}
                        type="checkbox"
                        checked={!without.includes(n.id)}
                        onChange={(e) => {
                          reset();
                          exclude(
                            e.target.checked
                              ? without.filter((id) => id !== n.id)
                              : [...without, n.id],
                          );
                        }}
                      />
                      <span>{n.title}</span>
                    </label>
                  ))}
                </div>
              )}
              <details>
                <summary>查看将要发送的内容 · {hits.length} 篇笔记节选</summary>
                <pre>{prompt}</pre>
              </details>
              <div className="wrap">
                {online && access && !busy && (
                  <button
                    className="primary"
                    disabled={q.trim() !== query}
                    onClick={() => ask(query)}
                  >
                    发送至 DeepSeek
                  </button>
                )}
                <button
                  className="soft"
                  disabled={q.trim() !== query}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(prompt);
                      toast("已复制问题与参考资料");
                    } catch {
                      toast("请展开内容，手动复制");
                    }
                  }}
                >
                  <Clipboard size={16} />
                  复制提问
                </button>
                {(!access || error) && (
                  <a
                    href="https://chat.deepseek.com/"
                    rel="noreferrer"
                    target="_blank"
                  >
                    打开 DeepSeek <ExternalLink size={15} />
                  </a>
                )}
              </div>
            </>
          )}
          {local && (
            <details>
              <summary>本机参考内容 · {hits.length} 篇笔记</summary>
              <pre>{prompt}</pre>
            </details>
          )}
          {hits.map((n, i) => {
            const excerpt = snippet(n.body, query, 270);
            return (
              <button className="result" key={n.id} onClick={() => open(n)}>
                <b>
                  <FileText size={17} /> [{i + 1}] {n.title}
                </b>
                {n.source && (
                  <small>
                    {n.source.file} · {n.source.section}
                  </small>
                )}
                <span>
                  {excerpt.slice(0, 270)}
                  {excerpt.length > 270 ? "…" : ""}
                </span>
              </button>
            );
          })}
        </>
      )}
    </section>
  );
}
