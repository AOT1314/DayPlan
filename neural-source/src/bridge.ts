import type { Space } from "./data";
export type Snapshot = { d: Space; rev: number; dirty?: boolean };
export type Remote = { rev: number; data?: Space };

// A revision names the exact cloud snapshot we started from. In older browser
// records the dirty flag is unknown. Don't assume an old record can be discarded.
export function reconcile(local: Snapshot, remote: Remote) {
  if (!Number.isSafeInteger(remote.rev) || remote.rev < 0)
    throw Error("revision");
  if (remote.data && JSON.stringify(remote.data) === JSON.stringify(local.d))
    return "ack";
  if (remote.rev === local.rev) {
    if (remote.rev === 0 && local.dirty === false) return "idle";
    return local.dirty === false ? "idle" : "send";
  }
  if (remote.rev > local.rev && local.dirty === false && remote.data)
    return "receive";
  return "conflict";
}

export function reminderCalendar(now: Date, clock: string, origin: string) {
  const [hour, minute] = clock.split(":").map(Number);
  const start = new Date(now);
  start.setHours(hour, minute, 0, 0);
  if (start <= now) start.setDate(start.getDate() + 1);
  const fmt = (value: number) => String(value).padStart(2, "0");
  const date = [
    start.getFullYear(),
    fmt(start.getMonth() + 1),
    fmt(start.getDate()),
    "T",
    fmt(hour),
    fmt(minute),
    "00",
  ].join("");
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Neural//Review//ZH",
    "CALSCALE:GREGORIAN",
    "BEGIN:VEVENT",
    "UID:daily-review@" + new URL(origin).hostname,
    "DTSTAMP:" + now.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z",
    "DTSTART:" + date,
    "DURATION:PT15M",
    "RRULE:FREQ=DAILY",
    "SUMMARY:Neural · 每日复习",
    "DESCRIPTION:打开 Neural 查看今日复习计划。",
    "URL:" + origin + "/?action=review",
    "BEGIN:VALARM",
    "TRIGGER:PT0M",
    "ACTION:DISPLAY",
    "DESCRIPTION:今天的复习时间到了",
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}
