import { valid, type Space } from "./data";
export type Overview = {
  name: string;
  live: boolean;
  start: string;
  end: string;
  count: number;
  total: number;
  connected: boolean;
};
type Planner = {
  state: () => Overview;
  today: () => void;
  account: () => void;
  task: (title: string, due?: string) => boolean;
  readNotes: () => Promise<{ data?: Space; sha?: string; rev: number }>;
  writeNotes: (
    data: Space,
    rev: number,
    sha?: string,
  ) => Promise<{ rev: number }>;
};
export function planner() {
  return (
    document.querySelector<HTMLIFrameElement>("#scheduleWindow")
      ?.contentWindow as (Window & { neuralPlanner?: Planner }) | null
  )?.neuralPlanner;
}
export function reportIssue(error: unknown) {
  const code = (error as Error)?.message;
  return (
    (
      {
        connect: "请先在日程中连接 DayPlan 的 GitHub 账户。",
        permissions: "请检查 GitHub 令牌是否允许读写 DayPlan-Data。",
        private: "未能确认仓库为私有，已停止同步。",
        format: "云端备份格式异常，未覆盖任何笔记。",
        size: "内容过大，请先导出备份并精简笔记。",
        conflict: "云端已有修改，请先导出本地备份。",
      } as Record<string, string>
    )[code] || "未能连接 GitHub，请检查网络和授权。本机笔记已保留。"
  );
}
export async function readSpace() {
  const service = planner();
  if (!service) throw Error("connect");
  const remote = await service.readNotes();
  if (remote.rev > 0 && !valid(remote.data)) throw Error("format");
  return remote;
}
export async function writeSpace(
  data: Space,
  rev: number,
  remote: Awaited<ReturnType<typeof readSpace>>,
) {
  if (remote.rev !== rev) throw Error("conflict");
  if (!valid(data)) throw Error("format");
  const service = planner();
  if (!service) throw Error("connect");
  return service.writeNotes(data, rev, remote.sha);
}
