import type { Note, Space } from "./data";
export type Section = { section: string; title: string; body: string };
export type Proposal = Section & {
  tags: string[];
  question: string;
  chosen: boolean;
  duplicate: boolean;
};
const stop = new Set(
  "我们 你们 这个 那个 一个 一种 为什么 怎么 如何 什么 例如 使用 没有 可以 通过 进行 具体 主要 不是 因此 如果 那么 所有 关于 定义 概念 方法 性质 习题 例题 问题 例子 分析 解答 总结 目标 知识点 学习 内容 课程 课件 讲义 教学 重要 介绍 练习 复习 以及 其中 相关 需要 本节 本章 下列 目录 参考资料 大学 实验 下面 给出 计算 说明 其他 the and for with this from what why how its are was all which that these using into can not our use int void return null else while printf include review chapter slide page section".split(
    " ",
  ),
);
const concepts =
  "链表 双向链表 单向链表 循环链表 指针 数组 递归 字符串 结构体 链表反转 快慢指针 头插法 尾插法 二叉树 二分查找 内存管理 动态规划 栈 队列 时间复杂度 空间复杂度 哈希表 深度优先搜索 广度优先搜索 同余 互素 欧拉函数 素数 费马小定理 中国剩余定理 勒让德符号 二次互反律 积性函数 向量 范数 线性空间 线性变换 线性无关 线性相关 矩阵 行列式 特征值 特征向量 向量空间 正交投影 极限 导数 微分 积分 泰勒公式 文化认同 消费行为 论文写作".split(
    " ",
  );
const norm = (x: string) =>
  x.normalize("NFKC").toLowerCase().replace(/\s+/g, "");
function term(s: string) {
  return s
    .replace(/^(?:第[一二三四五六七八九十\d]+[章节讲课部]|[\d.、\s]+)\s*/, "")
    .replace(/^[\s“”【】#《》]+|[\s“”【】#《》：:。？?]+$/g, "")
    .trim();
}
const segment =
  typeof Intl.Segmenter === "function"
    ? new Intl.Segmenter("zh-CN", { granularity: "word" })
    : null;
function tokens(text: string) {
  const words = segment
    ? Array.from(segment.segment(text), (part) => part.segment)
    : text.match(/[\p{L}][\p{L}\d+#]+/gu) || [];
  return words.filter(
    (w) =>
      w.length >= 2 &&
      w.length <= 18 &&
      /^\p{L}[\p{L}\d+#]*$/u.test(w) &&
      !stop.has(w.toLowerCase()),
  );
}
function prompt(title: string, body: string, tag: string) {
  const line = body
    .split(/\n/)
    .find((l) => l.length < 180 && l.length > 4 && /[？?]$/.test(l));
  if (line) return line.trim();
  const topic = term(title).slice(0, 65) || tag;
  const sentences = body
    .split(/[\n。！？]/)
    .map((v) => v.trim())
    .filter((v) => v && v !== title && v.length < 130);
  for (const text of sentences) {
    const def = text.match(
      /^([\p{L} \d]{2,24}?)(?:是指|指的是|定义为|是由|是满足|是一种|是一个|是指的)(.{6,})/u,
    );
    if (def) return "如何定义「" + def[1] + "」？试着把必要条件说完整。";
    const relation = text.match(
      /^(.{2,32}?)(?:需要满足|应满足|满足|的条件是|必须具备|要求)(.{4,})/,
    );
    if (relation) return "「" + relation[1] + "」需要满足哪些条件？";
  }
  const recalled = sentences.find(
    (line) =>
      tag &&
      tag.length > 1 &&
      line.length > 11 &&
      line.includes(tag) &&
      !/[{};=]/.test(line),
  );
  if (recalled && recalled.split(tag).length === 2 && tag !== topic)
    return "补全原文：" + recalled.replace(tag, "____") + "。";
  const parts = topic.split(/(?:和|与|、| vs\.? )/i).map((s) => s.trim());
  if (parts.length === 2 && parts.every((s) => s.length >= 2))
    return "「" + parts[0] + "」与「" + parts[1] + "」有什么联系和区别？";
  if (/证明|定理|定律|法则|公式/.test(topic))
    return "「" + topic + "」适用的条件是什么？请写出结论并举例。";
  if (/法$|排序|操作|步骤|过程|算法|反转|判环|实现/.test(topic))
    return "不看讲义，你能按顺序讲清「" + topic + "」的关键步骤吗？";
  if (/[？?]$/.test(title)) return title;
  return "请用自己的话解释「" + topic + "」，并举一个例子。";
}
export function proposals(d: Space, sections: Section[]): Proposal[] {
  const known = new Map<string, string>();
  for (const n of d.notes)
    for (const t of n.tags) if (t.length >= 2) known.set(norm(t), t);
  const seen = new Set(d.notes.map((n) => norm(n.body)));
  const counts = new Map<string, number>();
  const candidates = sections.map((s) => {
    const score = new Map<string, { word: string; weight: number }>();
    const top = term(s.title),
      text = norm(s.title + " " + s.body.slice(0, 4000)),
      key = norm(top);
    function add(w: string, weight: number) {
      const k = norm(w);
      if (!k || w.length > 24 || stop.has(k) || /^\d+$/.test(k)) return;
      const old = score.get(k);
      score.set(k, {
        word: known.get(k) || old?.word || w,
        weight: Math.max(old?.weight || 0, weight),
      });
    }
    for (const t of concepts)
      if (text.includes(t)) add(t, key.includes(t) ? 33 : 18);
    for (const [k, w] of known)
      if (text.includes(k)) add(w, key.includes(k) ? 40 : 28);
    if (
      top.length <= 12 &&
      !/[和与的]/.test(top) &&
      /^[\p{L}\d +#]+$/u.test(top)
    )
      add(top, 22);
    for (const m of s.body
      .slice(0, 4000)
      .matchAll(
        /[“「【《]([^”」】》\n]{2,16})[”」】》]|(?:^|\n)([\p{L}]{2,10})(?:是指|指的是|定义为|[:：])/gu,
      ))
      add(m[1] || m[2], 19);
    for (const t of tokens(top)) {
      if (
        [...score.keys()].some(
          (word) => word.length > t.length && word.includes(norm(t)),
        )
      )
        continue;
      add(t, 14);
    }
    const freq = new Map<string, number>();
    for (const t of tokens(s.body.slice(0, 3500)))
      freq.set(t, (freq.get(t) || 0) + 1);
    for (const [w, n] of freq)
      if (n >= 2 || score.size < 2) add(w, Math.min(13, 3 * n));
    for (const k of score.keys()) counts.set(k, (counts.get(k) || 0) + 1);
    return score;
  });
  return sections.map((s, i) => {
    const weighted = [...candidates[i].values()]
      .map((item) => ({
        ...item,
        weight: item.weight + ((counts.get(norm(item.word)) || 0) > 1 ? 4 : 0),
      }))
      .sort((a, b) => b.weight - a.weight);
    const tags = weighted
      .filter((v) => v.weight >= 10 || weighted.length <= 2)
      .slice(0, 4)
      .map((v) => v.word);
    const duplicate = seen.has(norm(s.body));
    seen.add(norm(s.body));
    return {
      ...s,
      tags,
      question: prompt(s.title, s.body, tags[0] || "这个知识点"),
      duplicate,
      chosen: !duplicate,
    };
  });
}
export function matchCourse(d: Space, items: Proposal[], file: string) {
  let best = 0,
    choice = "";
  for (const c of d.courses) {
    const tags = new Set(
      d.notes.filter((n) => n.course === c.id).flatMap((n) => n.tags),
    );
    let weight = norm(file).includes(norm(c.name)) ? 100 : 0;
    for (const it of items)
      weight +=
        it.tags.filter((t) => tags.has(t)).length +
        (norm(it.title).includes(norm(c.name)) ? 5 : 0);
    if (weight > best) {
      best = weight;
      choice = c.id;
    }
  }
  return choice;
}
export function makeNotes(
  items: Proposal[],
  course: string,
  file: string,
  due: (index: number) => string,
): Note[] {
  return items
    .filter((it) => it.chosen)
    .map((it, i) => ({
      id: crypto.randomUUID(),
      title: it.title.trim(),
      body: it.body.trim(),
      tags: [...new Set(it.tags.map((t) => t.trim()).filter(Boolean))],
      course,
      question: it.question.trim(),
      due: due(i),
      level: 0,
      updated: Date.now(),
      source: { file: file.slice(0, 255), section: it.section },
    }));
}
export function blocks(
  lines: { title?: string; text: string; position: number }[],
  name: string,
  unit: string,
): Section[] {
  const out: Section[] = [];
  let heading = "",
    from = 0,
    to = 0,
    group: string[] = [];
  function flush() {
    if (!group.length) return;
    const title =
      heading || group[0].split(/[。！？：:\n]/)[0].slice(0, 48) || name;
    out.push({
      title: title.slice(0, 98),
      section: "第 " + from + (from === to ? "" : "–" + to) + " " + unit,
      body: group.join("\n\n"),
    });
    group = [];
    heading = "";
  }
  let length = 0;
  for (const p of lines) {
    const line = p.text.trim();
    if (!line) continue;
    if (group.length && (p.title || length + line.length > 1600)) {
      flush();
      length = 0;
    }
    if (!group.length) from = p.position;
    if (p.title) heading = p.title;
    to = p.position;
    group.push(line);
    length += line.length + 2;
  }
  flush();
  return out;
}
