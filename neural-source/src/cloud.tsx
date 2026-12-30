"use client";
import { useState, useRef } from "react";
import { Cloud, KeyRound, ExternalLink } from "lucide-react";
export type Access = { server: boolean };
let key = "";
export async function generateCloud(prompt: string, signal: AbortSignal) {
  if (!key || !prompt || prompt.length > 12000) throw Error("connection");
  const r = await fetch("https://api.deepseek.com/chat/completions", {
    method: "POST",
    redirect: "error",
    cache: "no-store",
    credentials: "omit",
    referrerPolicy: "no-referrer",
    headers: {
      Authorization: "Bearer " + key,
      "Content-Type": "application/json",
    },
    signal,
    body: JSON.stringify({
      model: "deepseek-flash",
      messages: [{ role: "user", content: prompt }],
      thinking: { type: "disabled" },
      max_tokens: 1700,
      stream: false,
    }),
  });
  if (!r.ok) return Response.json({ reason: "provider" }, { status: r.status });
  const data = await r.json();
  const answer = data.choices?.[0]?.message?.content;
  if (typeof answer !== "string" || !answer.trim()) throw Error("missing");
  return Response.json({
    answer,
    model: "deepseek-flash",
    tokens: data.usage?.total_tokens,
    limited: data.choices[0].finish_reason === "length",
  });
}
export function hasCloud(): Access | null {
  return key ? { server: true } : null;
}
export function CloudSetup({
  access,
  busy,
  onChange,
}: {
  owner: string;
  access: Access | null;
  busy: boolean;
  onChange: (v: Access | null) => void;
}) {
  const [message, say] = useState("");
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="cloudBox">
      <div className="engineLine">
        <Cloud size={19} />
        <b>DeepSeek Flash</b>
        {access && (
          <>
            <small>仅此页面</small>
            <button
              className="link"
              disabled={busy}
              onClick={() => {
                key = "";
                onChange(null);
                say("");
              }}
            >
              移除密钥
            </button>
          </>
        )}
      </div>
      {access ? (
        <p>预览后再发送。DeepSeek API 按用量计费，密钥仅保留在本页内存中。</p>
      ) : (
        <>
          <p>
            可以使用自己的{" "}
            <a
              href="https://platform.deepseek.com/api_keys"
              target="_blank"
              rel="noreferrer"
            >
              DeepSeek API Key <ExternalLink size={13} />
            </a>
            ，也可以直接复制提问。
          </p>
          <form
            className="cloudForm"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              const field = input.current!;
              const k = field.value.trim();
              if (!/^sk-[a-zA-Z0-9_-]{12,256}$/.test(k)) {
                say("请填写完整的 DeepSeek API Key。");
                return;
              }
              key = k;
              field.value = "";
              say("");
              onChange({ server: true });
            }}
          >
            <div>
              <input
                type="password"
                ref={input}
                required
                autoComplete="off"
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
                maxLength={259}
                aria-label="DeepSeek API Key"
                placeholder="粘贴 API Key"
              />
              <button className="primary">
                <KeyRound size={15} />
                配置
              </button>
            </div>
          </form>
          <small>
            仅在发送时由浏览器直连 DeepSeek。密钥不会写入
            GitHub、备份或浏览器存储，刷新后需重填。
          </small>
        </>
      )}
      {message && <small role="alert">{message}</small>}
    </div>
  );
}
