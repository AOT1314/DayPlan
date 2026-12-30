"use client";
import { useEffect, useState } from "react";
import { Bell, CalendarClock, Cloud, Smartphone } from "lucide-react";
import { day } from "./data";
import { reminderCalendar } from "./bridge";
import type { useAutoSync } from "./auto-sync";

const OFFLINE = "neural.pages.offline";
type Phase = "preparing" | "ready" | "unsupported" | "error";
function isApp() {
  return (
    matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}
type Badging = {
  setAppBadge?: (value: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};
function badge(count: number) {
  const b = navigator as Badging;
  const p = count ? b.setAppBadge?.(count) : b.clearAppBadge?.();
  p?.catch(() => {});
}
async function notify(count: number, sample = false) {
  const sw = await navigator.serviceWorker.getRegistration("./");
  if (!sw?.active) throw Error("not ready");
  await sw.showNotification("Neural · 复习提醒", {
    body: count
      ? "今天还有 " + count + " 篇笔记待复习。"
      : "今天的复习已经完成。",
    tag: sample ? "neural-test" : "neural-today",
    icon: "./neural/192.png",
  });
}
export function useDevice(
  owner: string,
  due: number,
  now: Date | null,
  openReview: () => void,
) {
  const [online, connect] = useState(true),
    [phase, report] = useState<Phase>("preparing"),
    [offline, keep] = useState(false),
    [installed, install] = useState(false),
    [allowed, allow] = useState(false),
    [reminder, remind] = useState(false),
    [message, say] = useState(""),
    [clock, setClock] = useState("20:00");
  const key = "neural.1." + owner;
  useEffect(() => {
    const app = isApp();
    install(app);
    try {
      const other = localStorage.getItem(OFFLINE);
      if (other && other !== owner) localStorage.removeItem(OFFLINE);
      const enabled = localStorage.getItem(key + ".offline");
      if (enabled !== "0") {
        localStorage.setItem(OFFLINE, owner);
        keep(true);
      } else keep(false);
      allow(localStorage.getItem(key + ".notify") === "1");
      setClock(localStorage.getItem(key + ".clock") || "20:00");
    } catch {}
    const update = () => connect(navigator.onLine);
    update();
    addEventListener("online", update);
    addEventListener("offline", update);
    let gone = false;
    function ready() {
      if (!gone) report("ready");
    }
    function failure() {
      if (!gone) report("error");
    }
    if (!("serviceWorker" in navigator)) report("unsupported");
    else {
      const sw = navigator.serviceWorker;
      sw.getRegistration("./")
        .then(async (prior) => {
          if (prior?.active) ready();
          if (!navigator.onLine && prior) return;
          const reg = await sw.register("./sw.js", {
            scope: "./",
            updateViaCache: "none",
          });
          if (reg.active) ready();
          const installing = reg.installing;
          installing?.addEventListener("statechange", () => {
            if (installing.state === "redundant" && !reg.active) failure();
          });
          await sw.ready;
          ready();
        })
        .catch(async () => {
          try {
            if ((await sw.getRegistration("./"))?.active) {
              ready();
              return;
            }
          } catch {}
          failure();
        });
    }
    return () => {
      gone = true;
      removeEventListener("online", update);
      removeEventListener("offline", update);
    };
  }, [key, owner]);
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    const click = (event: MessageEvent) => {
      if (event.data?.type === "open-review") openReview();
    };
    navigator.serviceWorker.addEventListener("message", click);
    return () => navigator.serviceWorker.removeEventListener("message", click);
  }, [openReview]);
  function setOffline(next: boolean) {
    try {
      if (next) localStorage.setItem(OFFLINE, owner);
      else localStorage.removeItem(OFFLINE);
      localStorage.setItem(key + ".offline", next ? "1" : "0");
      keep(next);
      if (next) navigator.storage?.persist?.().catch(() => {});
    } catch {
      say("浏览器无法保存偏好。");
    }
  }
  async function toggleNotifications(next: boolean) {
    say("");
    try {
      if (!next) {
        localStorage.removeItem(key + ".notify");
        allow(false);
        badge(0);
        remind(false);
        return;
      }
      let system = false;
      if ("Notification" in window && "serviceWorker" in navigator) {
        try {
          if ((await Notification.requestPermission()) === "granted") {
            await notify(due, true);
            system = true;
          }
        } catch {}
      }
      localStorage.setItem(key + ".notify", "1");
      allow(true);
      if (system) {
        if (new Date().toTimeString().slice(0, 5) >= clock)
          localStorage.setItem(key + ".lastNotification", day());
        say("已发送测试通知。");
      } else
        say(
          "系统通知暂不可用，已开启应用内提醒。iPhone 可从主屏幕打开并检查通知权限。",
        );
    } catch {
      say("提醒设置未保存，请检查本机存储。");
    }
  }
  function changeClock(s: string) {
    if (!/^\d{2}:\d{2}$/.test(s)) return;
    setClock(s);
    try {
      localStorage.setItem(key + ".clock", s);
    } catch {}
  }
  useEffect(() => {
    if (!allowed || !now) return;
    if (!due) remind(false);
    badge(due);
    function check() {
      if (
        document.hidden ||
        due === 0 ||
        new Date().toTimeString().slice(0, 5) < clock
      )
        return;
      try {
        if (localStorage.getItem(key + ".lastNotification") === day()) return;
        localStorage.setItem(key + ".lastNotification", day());
        if (
          phase === "ready" &&
          "Notification" in window &&
          Notification.permission === "granted"
        )
          notify(due).catch(() => remind(true));
        else remind(true);
      } catch {}
    }
    check();
    document.addEventListener("visibilitychange", check);
    return () => document.removeEventListener("visibilitychange", check);
  }, [clock, allowed, due, phase, now, key]);
  async function calendar() {
    const file = new File(
      [
        reminderCalendar(
          new Date(),
          clock,
          new URL("./", location.href).href.replace(/\/$/, ""),
        ),
      ],
      "Neural-Review.ics",
      { type: "text/calendar" },
    );
    if (navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file] });
        return;
      } catch (e) {
        if ((e as Error).name === "AbortError") return;
      }
    }
    const a = document.createElement("a");
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    say("打开下载的日历文件，确认添加后生效。");
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  }
  return {
    online,
    installed,
    phase,
    offline,
    setOffline,
    allowed,
    toggleNotifications,
    clock,
    changeClock,
    calendar,
    message,
    reminder,
    dismiss: () => remind(false),
  };
}
type Device = ReturnType<typeof useDevice>;
type Auto = ReturnType<typeof useAutoSync>;
function Switch({
  title,
  value,
  disabled,
  onClick,
}: {
  title: string;
  value: boolean;
  disabled?: boolean;
  onClick: (next: boolean) => void;
}) {
  return (
    <button
      type="button"
      className="settingSwitch"
      role="switch"
      aria-checked={value}
      disabled={disabled}
      onClick={() => onClick(!value)}
    >
      <span>{title}</span>
      <span className="knob" aria-hidden="true" />
    </button>
  );
}
export function DeviceSettings({
  device: m,
  auto: a,
  busy,
  rev,
  linked,
  manage,
}: {
  device: Device;
  auto: Auto;
  busy: boolean;
  rev: number;
  linked: boolean;
  manage: () => void;
}) {
  return (
    <>
      <h3>
        <Smartphone />
        这台设备
      </h3>
      <div className="prefs">
        <Switch
          title="离线打开笔记和星图"
          value={m.offline}
          disabled={m.phase !== "ready" && !m.offline}
          onClick={m.setOffline}
        />
        <small>
          {m.phase === "preparing"
            ? "正在准备离线文件…"
            : m.phase === "unsupported"
              ? "此浏览器不支持离线启动。"
              : m.phase === "error"
                ? "离线文件未就绪，请联网刷新。"
                : m.offline
                  ? "离线文件已就绪。拿到已解锁设备的人可查看本机笔记，仅在自己的设备上开启。"
                  : "关闭后仍保留本机笔记，打开应用需要联网。"}
        </small>
        {!m.installed && (
          <details>
            <summary>添加到 iPhone 主屏幕</summary>
            <p>
              用 Safari 打开
              Neural，在共享菜单中选择「添加到主屏幕」，打开「作为网页 App
              打开」。首次从主屏幕打开时请保持联网。
            </p>
          </details>
        )}
      </div>
      <h3>
        <Cloud />
        跨设备同步
      </h3>
      <div className="prefs">
        <div className="syncPhase">
          <b>{linked ? "已连接 DayPlan" : "尚未连接日程账户"}</b>
          <button onClick={manage} className="link">
            {linked ? "管理连接" : "连接 GitHub"}
          </button>
        </div>
        <Switch
          title="自动同步"
          value={a.enabled}
          disabled={busy || a.running || (!linked && !a.enabled)}
          onClick={a.change}
        />
        <small>
          在每台设备分别开启后，笔记、课程和复习记录会通过日程授权，同步到私有
          DayPlan-Data 仓库里的 Neural/space-v1.json。仓库会保留版本历史。
        </small>
        {a.enabled && (
          <div className="syncPhase" role="status">
            <span className={a.conflict ? "urgent" : ""}>
              {!m.online
                ? "已存到本机，联网后同步"
                : a.running
                  ? "正在同步…"
                  : a.state || "等待同步"}
              {rev > 0 && !a.conflict ? " · 版本 " + rev : ""}
            </span>
            {!a.conflict && (
              <button
                className="link"
                onClick={a.check}
                disabled={a.running || !m.online}
              >
                立即同步
              </button>
            )}
          </div>
        )}
        {a.conflict && <small>关闭自动同步可手动选择版本。</small>}
      </div>
      {!a.enabled && linked && (
        <p>手动同步时，先在原设备上传，再到新设备读取。读取会替换本机内容。</p>
      )}
    </>
  );
}
export function Alerts({ device: m }: { device: Device }) {
  return (
    <>
      <h3>
        <Bell />
        复习提醒
      </h3>
      <div className="prefs">
        <Switch
          title="通知与图标角标"
          value={m.allowed}
          onClick={m.toggleNotifications}
        />
        <small>
          每天到点或之后首次打开时，提醒一次待复习的内容。iPhone
          请先添加到主屏幕。系统通知不可用时，在应用内提醒。
        </small>
        <label className="timePref">
          提醒时间
          <input
            type="time"
            value={m.clock}
            onChange={(e) => m.changeClock(e.target.value)}
          />
        </label>
        <button className="link calendarLink" onClick={m.calendar}>
          <CalendarClock size={17} />
          添加到系统日历
        </button>
        <small>
          关闭应用后也想收到提醒，可导入每天 {m.clock}{" "}
          的日历事件。日历提醒独立运行，不含笔记内容，修改或取消请到日历中操作。
        </small>
        {m.message && <small role="status">{m.message}</small>}
      </div>
    </>
  );
}
