export type Course = { id: string; name: string; color: number };
export type Note = {
  id: string;
  title: string;
  body: string;
  images?: string[];
  course: string;
  tags: string[];
  question: string;
  due: string;
  level: number;
  updated: number;
  sample?: boolean;
  source?: { file: string; section: string };
};
export type Space = {
  courses: Course[];
  notes: Note[];
  log: { date: string; id: string }[];
};
export const palette = [
  "#4176f7",
  "#9761e8",
  "#0aa993",
  "#ef893d",
  "#dc568e",
  "#5184a0",
];
export function day(n = 0) {
  const d = new Date();
  d.setDate(d.getDate() + n);
  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0"),
  ].join("-");
}
export function valid(d: any): d is Space {
  const id = (s: any) =>
    typeof s === "string" && /^[a-zA-Z0-9_-]{1,80}$/.test(s);
  const str = (s: any, m = 50000) => typeof s === "string" && s.length <= m;
  const date = (s: any) => str(s, 10) && /^\d{4}-\d{2}-\d{2}$/.test(s);
  return (
    d &&
    Array.isArray(d.courses) &&
    d.courses.length > 0 &&
    d.courses.length <= 32 &&
    d.courses.every(
      (c: any) =>
        c &&
        id(c.id) &&
        str(c.name, 24) &&
        c.name.trim() &&
        Number.isInteger(c.color) &&
        !!palette[c.color],
    ) &&
    new Set(d.courses.map((c: Course) => c.id)).size === d.courses.length &&
    Array.isArray(d.notes) &&
    d.notes.length <= 2000 &&
    d.notes.every(
      (n: any) =>
        n &&
        id(n.id) &&
        str(n.title, 100) &&
        n.title.trim() &&
        str(n.body) &&
        (n.images === undefined ||
          (Array.isArray(n.images) &&
            n.images.length <= 12 &&
            n.images.every(
              (s: unknown) =>
                typeof s === "string" &&
                s.length <= 300000 &&
                /^data:image\/(jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(s),
            ))) &&
        (n.source === undefined ||
          (n.source &&
            str(n.source.file, 255) &&
            str(n.source.section, 100))) &&
        str(n.question, 300) &&
        d.courses.some((c: Course) => c.id === n.course) &&
        Array.isArray(n.tags) &&
        n.tags.length <= 16 &&
        n.tags.every((t: string) => str(t, 30)) &&
        (!n.due || date(n.due)) &&
        typeof n.due === "string" &&
        Number.isInteger(n.level) &&
        n.level >= 0 &&
        n.level <= 5 &&
        Number.isSafeInteger(n.updated) &&
        n.updated >= 0 &&
        n.updated < 8640000000000000 &&
        (n.sample === undefined || typeof n.sample === "boolean"),
    ) &&
    new Set(d.notes.map((n: Note) => n.id)).size === d.notes.length &&
    Array.isArray(d.log) &&
    d.log.every((l: any) => l && id(l.id) && date(l.date))
  );
}
export function initial(): Space {
  const courses = ["C 语言", "初等数论", "线性代数", "英语写作"].map(
    (name, i) => ({ name, id: "c" + i, color: i }),
  );
  const rows: [number, string, string, string, string][] = [
    [
      0,
      "链表反转与指针操作",
      "链表 指针",
      "为什么反转链表之前要先保存 next？",
      "直接改写 cur->next 会丢失通往剩余节点的路径。每轮先保存后继，再让当前节点指向前驱，最后将两个工作指针向前移动。\n\nNode *prev = NULL, *cur = head;\nwhile (cur != NULL) {\n    Node *next = cur->next;\n    cur->next = prev;\n    prev = cur;\n    cur = next;\n}\nhead = prev;\n\n试着用 10 → 20 → 30 手推一遍，每轮记下 prev 和 cur。",
    ],
    [
      1,
      "二次互反律",
      "同余 勒让德符号",
      "什么时候交换勒让德符号的分子和分母需要变号？",
      "设 p、q 是不同的奇素数。只有当它们都除以 4 余 3 时，交换才需要变号。\n\n例如 (3/7) = −(7/3) = −(1/3) = −1。也可列出模 7 的非零平方剩余 1、2、4 验证。",
    ],
    [
      2,
      "线性空间与基",
      "向量 线性无关",
      "一组向量成为空间的基要满足哪两个条件？",
      "这组向量必须线性无关，并且能够张成整个空间。前者保证表示唯一，后者保证表示存在。\n\n例如在实平面内，(1, 1) 和 (1, −1) 构成一组基。向量 (4, 2) 在此基下的坐标为 (3, 1)。",
    ],
    [
      3,
      "学术论文的引言结构",
      "论文写作 英语",
      "引言怎样从研究背景过渡到问题？",
      "先交代现象，再指出现有解释遗漏的因素，最后明确研究问题。以 Z 世代消费为例，可以从线上购物切入，提出价格之外的因素，如文化认同和情绪体验。",
    ],
    [
      0,
      "快慢指针判环",
      "指针 链表",
      "为什么相遇就说明有环？",
      "从同一头节点开始，slow 每次前进一格，fast 前进两格。移动之后，若它们在非空节点相遇，说明有环。无环时快指针会先走到链尾。\n\nwhile (fast && fast->next) {\n    slow = slow->next;\n    fast = fast->next->next;\n    if (slow == fast) return 1;\n}\nreturn 0;",
    ],
    [
      1,
      "中国剩余定理",
      "同余 方程",
      "模数两两互素时，解在哪个模下唯一？",
      "解在所有模数的乘积意义下唯一。例如 x 除以 3 余 2、除以 5 余 3，则 x ≡ 8 (mod 15)。",
    ],
    [
      2,
      "线性变换的核与像",
      "向量 映射",
      "秩与零度如何联系？",
      "在有限维空间上，定义域维数等于核的维数与像的维数之和。把 (x,y,z) 投影到 (x,y)，核是一条直线，像是整个平面。",
    ],
    [
      0,
      "记忆化搜索与背包",
      "递归 动态规划",
      "为什么需要把剩余容量也纳入状态？",
      "同一件物品在不同剩余容量下可能有完全不同的可行选择。用 dp[i][j] 记录从第 i 件开始、剩余容量 j 时可取得的最大价值，可避免重复计算相同子问题。",
    ],
    [
      1,
      "积性函数的定义",
      "互素 乘法性质",
      "积性和完全积性有什么区别？",
      "积性函数 f 满足 f(1)=1，并且当正整数 m,n 互素时 f(mn)=f(m)f(n)。完全积性不要求 m,n 互素。",
    ],
    [
      2,
      "向量范数与齐次性",
      "向量 乘法性质",
      "绝对齐次性和数论中的积性一样吗？",
      "绝对齐次性说的是 ‖a v‖ = |a| ‖v‖，这里 a 是标量而 v 是向量。数论中积性函数的两个输入是互素正整数。两者的运算对象与适用条件不同。",
    ],
    [
      3,
      "APA 文内引用",
      "论文写作 引用",
      "怎样区分叙述式和括号式引用？",
      "叙述式把作者写进句子，只将年份放在括号内。括号式把作者和年份一起列在括号内。完成后核对文内引用和参考文献条目。",
    ],
    [
      0,
      "指针与数组的区别",
      "指针 数组",
      "为什么函数参数里的 sizeof 不能直接得到数组长度？",
      "函数的数组形参会调整为指针。传入长度信息后，函数才知道遍历多少个元素。对仍然是数组的对象 a，可以用 sizeof a / sizeof a[0] 求元素个数。",
    ],
  ];
  return {
    courses,
    notes: rows.map(([c, title, tags, question, body], i) => ({
      id: "s" + i,
      title,
      body,
      course: "c" + c,
      tags: tags.split(" "),
      question,
      due: day(i < 3 ? 0 : i - 2),
      level: 0,
      updated: 0,
      sample: true,
    })),
    log: [],
  };
}
export function related(a: Note, b: Note) {
  return a.id !== b.id && a.tags.some((t) => b.tags.includes(t));
}
export function rank(d: Space, q: string) {
  const byFile = d.notes.filter((n) => n.source?.file === q.trim());
  if (byFile.length) return byFile;
  const query = q
    .toLowerCase()
    .trim()
    .replace(
      /(请问|为什么|怎么|如何|什么是|是什么|一下|帮我|解释|总结|复习|哪些|我的|笔记|[？?。！])/g,
      " ",
    );
  const keys = new Set(query.split(/[^\p{L}\p{N}+#]+/u).filter(Boolean));
  for (const k of [...keys])
    if (/[\u4e00-\u9fff]/.test(k))
      for (let i = 0; i < k.length - 1; i++) keys.add(k.slice(i, i + 2));
  return d.notes
    .map((n) => {
      const title = (
        n.title +
        " " +
        (n.source?.file || "") +
        " " +
        n.tags.join(" ") +
        " " +
        d.courses.find((c) => c.id === n.course)?.name
      ).toLowerCase();
      const body = (n.question + " " + n.body).toLowerCase();
      let score = 0;
      for (const k of keys)
        score += (title.includes(k) ? 6 : body.includes(k) ? 1 : 0) * k.length;
      return { n, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((r) => r.n);
}
