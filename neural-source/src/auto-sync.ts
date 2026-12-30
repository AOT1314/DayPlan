import { readSpace, writeSpace, reportIssue } from "./plan";
("use client");
import { useEffect, useRef, useState } from "react";
import { reconcile, type Snapshot, type Remote } from "./bridge";
import { valid, type Space } from "./data";

export const conflictMessage =
  "两端都有修改，已暂停自动同步。请先导出本机备份，再决定是否读取云端。";
export function useAutoSync(
  key: string,
  owner: string,
  d: Space | null,
  rev: number,
  blocked: boolean,
  accept: (next: Snapshot) => void,
) {
  const [enabled, setEnabled] = useState(false),
    [state, status] = useState(""),
    [running, setRunning] = useState(false),
    [pulse, setPulse] = useState(0);
  const current = useRef({ blocked, accept, enabled }),
    busy = useRef(false);
  current.current = { blocked, accept, enabled };
  const pref = key + ".sync";
  useEffect(() => {
    try {
      setEnabled(localStorage.getItem(pref) === "1");
    } catch {}
    const changed = (e: StorageEvent) => {
      if (e.key === pref) setEnabled(e.newValue === "1");
    };
    addEventListener("storage", changed);
    return () => removeEventListener("storage", changed);
  }, [pref]);
  function change(value: boolean) {
    try {
      localStorage.setItem(pref, value ? "1" : "0");
      status("");
      setEnabled(value);
    } catch {
      status("本机存储不可用");
    }
  }
  useEffect(() => {
    if (!enabled || !d) return;
    function wake() {
      if (!document.hidden) setPulse((i) => i + 1);
    }
    const timer = setInterval(wake, 90000);
    addEventListener("online", wake);
    addEventListener("focus", wake);
    document.addEventListener("visibilitychange", wake);
    return () => {
      clearInterval(timer);
      removeEventListener("online", wake);
      removeEventListener("focus", wake);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [enabled, !!d]);
  useEffect(() => {
    if (!enabled || !d || blocked) return;
    let cancelled = false;
    const timer = setTimeout(async () => {
      if (busy.current || cancelled || document.hidden) return;
      if (!navigator.onLine) {
        status("已存到本机，联网后同步");
        return;
      }
      busy.current = true;
      setRunning(true);
      let retry = false;
      const permitted = () =>
        localStorage.getItem(pref) === "1" && current.current.enabled;
      try {
        const original = localStorage.getItem(key);
        if (!original || !permitted()) return;
        const local: Snapshot = JSON.parse(original);
        if (
          !valid(local.d) ||
          local.rev !== rev ||
          JSON.stringify(local.d) !== JSON.stringify(d)
        )
          return;
        const remote = await readSpace();
        if (
          cancelled ||
          !permitted() ||
          current.current.blocked ||
          original !== localStorage.getItem(key)
        ) {
          retry = true;
          return;
        }
        let action = reconcile(local, remote);
        if (action === "idle") {
          status(local.rev > 0 ? "已同步" : "等待第一条修改");
          return;
        }
        if (action === "conflict") {
          status(conflictMessage);
          return;
        }
        let next: Snapshot;
        if (action === "send") {
          const result = await writeSpace(local.d, local.rev, remote);
          if (result.rev !== local.rev + 1) throw Error("revision");
          // Edits done while uploading belong to a new, still dirty snapshot.
          const latest: Snapshot = JSON.parse(
            localStorage.getItem(key) || "null",
          );
          if (!latest || !valid(latest.d) || latest.rev !== local.rev) {
            retry = true;
            return;
          }
          next = {
            ...latest,
            rev: result.rev,
            dirty: JSON.stringify(latest.d) !== JSON.stringify(local.d),
          };
        } else {
          const data = action === "receive" ? remote.data : local.d;
          if (!valid(data)) throw Error("data");
          next = { d: data, rev: remote.rev, dirty: false };
        }
        localStorage.setItem(key, JSON.stringify(next));
        current.current.accept(next);
        status(next.dirty ? "等待同步" : "已同步");
      } catch (error) {
        status(
          (error as Error)?.message === "conflict"
            ? conflictMessage
            : reportIssue(error),
        );
      } finally {
        setRunning(false);
        busy.current = false;
        if (retry) setPulse((i) => i + 1);
      }
    }, 950);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [d, rev, key, owner, pref, enabled, blocked, pulse]);
  return {
    enabled,
    change,
    state,
    running,
    conflict: enabled && state === conflictMessage,
    check: () => setPulse((i) => i + 1),
  };
}
