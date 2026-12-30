"use client";
import { useRef, useEffect, useState } from "react";
import { Maximize2, RotateCcw, Plus, Minus, Pause, Play } from "lucide-react";
import { Space, Course, Note, related } from "./data";

const colors = [
  "#639aff",
  "#b585ff",
  "#45ebd4",
  "#ffae62",
  "#ff6d9b",
  "#a1cceb",
];
const clamp = (a: number, b: number, x: number) => Math.max(a, Math.min(b, x));
function seed(n: number) {
  return () => {
    n = (1664525 * n + 1013904223) >>> 0;
    return n / 4294967296;
  };
}
type Point = { x: number; y: number; z: number };
type Item = Point & { c: Course; n?: Note };
// A small, reusable noise texture keeps the sky stationary behind orbiting nodes.
function skyTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 800;
  canvas.height = 320;
  const ctx = canvas.getContext("2d")!,
    img = ctx.createImageData(800, 320),
    random = seed(326);
  const lattice = Float32Array.from({ length: 65536 }, () => random());
  const at = (i: number, j: number) => lattice[(i & 255) + ((j & 255) << 8)];
  const lerp = (a: number, b: number, t: number) =>
    a + (b - a) * t * t * (3 - 2 * t);
  const noise = (x: number, y: number) => {
    const i = Math.floor(x),
      j = Math.floor(y);
    return lerp(
      lerp(at(i, j), at(i + 1, j), x - i),
      lerp(at(i, j + 1), at(i + 1, j + 1), x - i),
      y - j,
    );
  };
  for (let y = 0; y < 320; y++)
    for (let x = 0; x < 800; x++) {
      const u = x / 800,
        v = y / 320;
      let a = u * 5 + 35,
        b = v * 2 + 45,
        r = 0;
      for (let k = 0; k < 7; k++) {
        r += (noise(a, b) - 0.5) * 0.61 ** k;
        const p = a * 1.79 - b * 0.96;
        b = a * 0.96 + b * 1.79;
        a = p;
      }
      const horizon = 0.69 - 0.38 * u + 0.125 * Math.cos(7 * u) + 0.19 * r;
      const band = Math.exp(-Math.abs(v - horizon) * 4.9);
      const density = band * Math.max(0, 0.52 + 0.64 * r) ** 2.15;
      const fade = Math.pow(Math.sin(Math.PI * u), 0.65);
      const g = fade * (0.28 * band + 1.32 * density);
      const i = (y * 800 + x) * 4;
      img.data[i] = 7 + 5 * fade + (34 + 55 * u) * g;
      img.data[i + 1] = 12 + 6 * fade + (57 - 20 * u) * g;
      img.data[i + 2] = 29 + 11 * fade + (108 + 10 * u) * g;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  return canvas;
}
let sky: HTMLCanvasElement | undefined;
const base = [
  [0.335, 0.36, 0.08],
  [0.8, 0.38, -0.04],
  [0.575, 0.66, 0.04],
  [0.133, 0.685, -0.09],
];
function arrange(d: Space) {
  const nodes: Item[] = [];
  d.courses.forEach((c, i) => {
    const a = i * 2.399,
      b =
        d.courses.length <= 4
          ? base[i]
          : [
              0.5 + 0.345 * Math.cos(a) * Math.sqrt((i + 1) / d.courses.length),
              0.55 + 0.32 * Math.sin(a) * Math.sqrt((i + 1) / d.courses.length),
              0.12 * Math.sin(i),
            ];
    const [x, y, z] = d.courses.length === 1 ? [0.5, 0.5, 0] : b;
    nodes.push({ x, y, z, c });
    const members = d.notes.filter((n) => n.course === c.id);
    members.forEach((n, j) => {
      const angle =
        j * 2.4 + (i === 0 ? 3.06 : i === 1 ? -0.2 : i === 2 ? 2.9 : 4.3);
      const r = 0.1 + 0.028 * (j % 4);
      nodes.push({
        x: clamp(0.07, 0.93, x + 0.83 * r * Math.cos(angle)),
        y: clamp(0.12, 0.86, y + 1.2 * r * Math.sin(angle)),
        z: z + 0.065 * Math.cos(3 * angle),
        n,
        c,
      });
    });
  });
  return nodes;
}
function neighborhood(d: Space, center: Note): Item[] {
  const linked = d.notes.filter((n) => related(n, center));
  const courses = new Map(d.courses.map((c) => [c.id, c]));
  return [center, ...linked].map((n, i) => {
    const count = linked.length;
    const angle =
      count > 12
        ? i * 2.4
        : ((i - 1) * Math.PI * 2) / Math.max(1, count) - 1.24;
    const r =
      i === 0 ? 0 : count > 12 ? 0.13 + 0.245 * Math.sqrt(i / count) : 0.33;
    return {
      x: 0.5 + r * Math.cos(angle),
      y: 0.47 + r * Math.sin(angle),
      z: i ? 0.065 * Math.sin(angle * 3) : 0,
      n,
      c: courses.get(n.course)!,
    };
  });
}
export function Atlas({
  center,
  d,
  large,
  open,
  expand,
}: {
  d: Space;
  center?: Note;
  large?: boolean;
  open: (item: { c: Course; n?: Note }) => void;
  expand: () => void;
}) {
  const area = useRef<HTMLCanvasElement>(null),
    view = useRef({ angle: 0, tilt: 0, zoom: 1, spin: false }),
    [spin, set] = useState(false);
  const [hint, hover] = useState("");
  useEffect(() => {
    const canvas = area.current!,
      ctx = canvas.getContext("2d")!,
      v = view.current;
    let w = 0,
      h = 0,
      raf = 0,
      frame = 0,
      drag = false,
      startX = 0,
      startY = 0,
      ax = 0,
      ay = 0,
      over = -1,
      moved = false;
    const nodes = center ? neighborhood(d, center) : arrange(d),
      hubs = nodes.filter((n) => !n.n),
      rand = seed(977);
    const stars = Array.from({ length: 1700 }, () => [
      rand(),
      rand(),
      rand(),
      rand(),
    ]);
    const dust = hubs.flatMap((c) =>
      Array.from(
        { length: Math.max(18, Math.floor(360 / hubs.length)) },
        () => {
          const r = 0.02 + 0.169 * rand() ** 1.7,
            t = rand() * 6.28;
          return {
            x: c.x + r * Math.cos(t),
            y: c.y + 1.34 * r * Math.sin(t),
            z: c.z + (rand() - 0.5) * r,
            c: c.c,
            size: rand(),
            line: rand(),
          };
        },
      ),
    );
    const dot = (x: number, y: number, r: number, col: string, opacity = 1) => {
      ctx.beginPath();
      ctx.arc(x, y, r, 0, 7);
      ctx.globalAlpha = opacity;
      ctx.fillStyle = col;
      ctx.fill();
    };
    function glow(x: number, y: number, r: number, col: string, alpha: number) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, col);
      g.addColorStop(0.33, col + "55");
      g.addColorStop(1, col + "00");
      ctx.fillStyle = g;
      ctx.globalAlpha = alpha;
      ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    }
    function line(a: Point, b: Point, col: string, alpha: number, thick = 0.7) {
      ctx.strokeStyle = col;
      ctx.globalAlpha = alpha;
      ctx.lineWidth = thick;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    let coords: Point[] = [],
      labels: number[][] = [];
    function draw() {
      const cs = Math.cos(v.angle),
        sn = Math.sin(v.angle),
        ct = Math.cos(v.tilt),
        st = Math.sin(v.tilt);
      const project = ({ x, y, z }: Point) => {
        const u = (x - 0.5) * cs + z * sn,
          k = z * cs - (x - 0.5) * sn,
          m = (y - 0.53) * ct - k * st,
          f = v.zoom / (1 - 0.38 * (k * ct + (y - 0.53) * st));
        return { x: w * (0.5 + u * f), y: h * (0.53 + m * f), z: f };
      };
      coords = nodes.map(project);
      labels = [];
      ctx.globalAlpha = 1;
      ctx.drawImage((sky ??= skyTexture()), 0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (const [x, y, r, a] of stars.slice(
        0,
        Math.min(1700, (w * h) / 176),
      )) {
        dot(
          x * w,
          y * h,
          0.26 + 0.9 * r ** 6,
          r > 0.45 ? "#9bb8ff" : "#ffffff",
          0.12 + a * 0.61,
        );
        if (r > 0.992) glow(x * w, y * h, 5, "#92bcff", 0.64);
      }
      const core = new Map(hubs.map((c) => [c.c.id, project(c)]));
      hubs.forEach((c, i) => {
        const p = project(c),
          col = colors[c.c.color];
        glow(p.x, p.y, Math.min(w * 0.36, h * 0.61), col, 0.24);
        for (let j = 0; j < 4; j++) {
          ctx.beginPath();
          ctx.ellipse(
            p.x,
            p.y,
            w * (0.13 + 0.03 * j),
            h * (0.14 + 0.024 * j),
            -0.49 + 0.24 * i,
            0,
            7,
          );
          ctx.lineWidth = 0.65;
          ctx.strokeStyle = col;
          ctx.globalAlpha = 0.2 - j * 0.046;
          ctx.stroke();
        }
        if (hubs.length <= 6)
          for (const b of hubs.slice(i + 1)) {
            const q = project(b);
            for (let j = 0; j < 5; j++) {
              ctx.beginPath();
              ctx.moveTo(p.x, p.y);
              ctx.quadraticCurveTo(
                (p.x + q.x) / 2 + (j - 2) * 6,
                (p.y + q.y) / 2 + (j - 2) * 13,
                q.x,
                q.y,
              );
              ctx.lineWidth = j === 2 ? 0.87 : 0.6;
              ctx.strokeStyle = col;
              ctx.globalAlpha = j === 2 ? 0.53 : 0.2;
              ctx.stroke();
            }
          }
      });
      const particles = dust.map(project);
      dust.forEach((a, i) => {
        const p = particles[i],
          q = core.get(a.c.id)!,
          col = colors[a.c.color];
        if (a.line > 0.48) line(p, q, col, 0.09 + a.size * 0.12, 0.55);
        for (let j = i + 1; j < i + 8 && j < particles.length; j++) {
          const b = particles[j];
          if (Math.hypot(p.x - b.x, p.y - b.y) < w * 0.135)
            line(p, b, col, 0.135, 0.58);
        }
        if (a.size > 0.82) glow(p.x, p.y, 7, col, 0.68);
        dot(p.x, p.y, 0.45 + 1.55 * a.size ** 4, col, 0.4 + 0.6 * a.line);
      });
      const tags = new Map<string, Point>();
      nodes.forEach((item, i) => {
        if (!item.n) return;
        const p = coords[i],
          col = colors[item.c.color];
        if (center) {
          if (i > 0) line(coords[0], p, col, 0.85, 1.5);
          return;
        }
        line(core.get(item.c.id)!, p, col, 0.76, 0.85);
        for (const t of item.n.tags) {
          const b = tags.get(t);
          if (b) line(p, b, "#cedeff", 0.62, 1);
          tags.set(t, p);
        }
      });
      nodes.forEach(({ n, c }, i) => {
        const { x, y, z } = coords[i],
          col = colors[c.color],
          r =
            (center ? (i === 0 ? 9 : 5) : n ? 3.35 : 7.2) *
            clamp(0.7, 1.35, z) *
            (i === over ? 1.4 : 1);
        glow(x, y, 6 * r, col, 0.74);
        glow(x, y, 3 * r, col, 0.89);
        dot(x, y, r, col);
        dot(x, y, 0.69 * r, "#ffffff");
        if (!n) {
          line({ x: x - 4 * r, y, z }, { x: x + 4 * r, y, z }, col, 0.8, 0.85);
          line({ x, y: y - 2 * r, z }, { x, y: y + 2 * r, z }, col, 0.56, 0.85);
        }
      });
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = 1;
      ctx.textBaseline = "middle";
      nodes.forEach(({ n, c }, i) => {
        if (
          n &&
          !center &&
          (!large || w < 600 || nodes.length > 35) &&
          i !== over
        )
          return;
        if (center && i > 0 && i !== over && nodes.length > 32) return;
        const { x, y } = coords[i];
        if (x < 0 || y < 0 || x > w || y > h) return;
        const size = n ? 13 : large ? 16 : w < 500 ? 13 : 14;
        ctx.font = (n ? 400 : 600) + " " + size + "px system-ui, sans-serif";
        let text = n ? n.title : c.name;
        const max = w < 500 ? 8 : 15;
        if (text.length > max) text = text.slice(0, max - 1) + "…";
        const width = ctx.measureText(text).width + 18,
          height = size + 12;
        const left = clamp(4, w - width - 4, x - width / 2),
          top = y > h - 47 ? y - 43 : y + (n ? 8 : 15);
        if (
          i !== over &&
          labels.some(
            ([l, t, r, b]) =>
              l < left + width && r > left && t < top + height && b > top,
          )
        )
          return;
        labels.push([left, top, left + width, top + height, i]);
        ctx.fillStyle = n ? "#0b1127d6" : "#0b10258c";
        ctx.strokeStyle = "#ffffff37";
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.roundRect(left, top, width, height, 18);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#fff";
        ctx.fillText(text, left + 9, top + height / 2 + 1);
      });
    }
    const hit = (e: PointerEvent) => {
      const x = e.offsetX,
        y = e.offsetY;
      let i = -1,
        min = 18;
      coords.forEach((p, j) => {
        let r = Math.hypot(x - p.x, y - p.y);
        if (r < min) {
          i = j;
          min = r;
        }
      });
      return i >= 0
        ? i
        : (labels.find(
            ([l, t, r, b]) => l < x && r > x && t < y && b > y,
          )?.[4] ?? -1);
    };
    canvas.onpointerdown = (e) => {
      drag = true;
      moved = false;
      startX = e.clientX;
      startY = e.clientY;
      ax = v.angle;
      ay = v.tilt;
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove = (e) => {
      if (drag) {
        if (Math.hypot(e.clientX - startX, e.clientY - startY) > 4)
          moved = true;
        if (moved) {
          v.angle = ax + (e.clientX - startX) * 0.008;
          v.tilt = ay + (e.clientY - startY) * 0.008;
          draw();
        }
      } else {
        const i = hit(e);
        canvas.style.cursor = i >= 0 ? "pointer" : "grab";
        if (over !== i) {
          over = i;
          hover(nodes[i]?.n?.title || nodes[i]?.c?.name || "");
          draw();
        }
      }
    };
    canvas.onpointerup = (e) => {
      drag = false;
      const i = hit(e);
      if (!moved && i >= 0) open(nodes[i]);
    };
    canvas.onpointercancel = () => {
      drag = false;
    };
    canvas.onpointerleave = () => {
      over = -1;
      hover("");
      draw();
    };
    const resize = new ResizeObserver(() => {
      const f = Math.min(devicePixelRatio, 2);
      w = canvas.clientWidth;
      h = canvas.clientHeight;
      canvas.width = w * f;
      canvas.height = h * f;
      ctx.setTransform(f, 0, 0, f, 0, 0);
      draw();
    });
    resize.observe(canvas);
    function tick(t: number) {
      if (v.spin && !drag && over === -1 && t - frame > 40) {
        v.angle += 0.004;
        draw();
        frame = t;
      }
      raf = requestAnimationFrame(tick);
    }
    if (spin) raf = requestAnimationFrame(tick);
    function update() {
      draw();
    }
    canvas.addEventListener("adjust", update);
    return () => {
      resize.disconnect();
      cancelAnimationFrame(raf);
      canvas.removeEventListener("adjust", update);
    };
  }, [d, large, spin, open, center]);
  const adjust = (z: number) => {
    const v = view.current;
    if (!z) v.angle = v.tilt = 0;
    v.zoom = z ? clamp(0.55, 3, v.zoom * z) : 1;
    area.current?.dispatchEvent(new Event("adjust"));
  };
  return (
    <section className={"atlas " + (large ? "large" : "")}>
      <canvas
        ref={area}
        aria-label="拖动旋转知识星图，点击发光节点查看笔记和课程"
      />
      {!large && (
        <div className="atlasTitle">
          <h2>知识星图</h2>
          <span>
            {d.courses.length} 门课程　·　{d.notes.length} 篇笔记
          </span>
        </div>
      )}
      {!large && (
        <button aria-label="展开星图" className="glass" onClick={expand}>
          <Maximize2 size={17} />
        </button>
      )}
      <div className="maptools">
        {large && (
          <>
            <button title="放大" onClick={() => adjust(1.2)}>
              <Plus />
            </button>
            <button title="缩小" onClick={() => adjust(1 / 1.2)}>
              <Minus />
            </button>
          </>
        )}
        <button title="回到初始视角" onClick={() => adjust(0)}>
          <RotateCcw />
        </button>
        <button
          title={spin ? "暂停" : "自动旋转"}
          onClick={() => {
            view.current.spin = !spin;
            set(!spin);
          }}
        >
          {spin ? <Pause /> : <Play />}
        </button>
      </div>
      {large && <div className="hint">{hint || "拖动旋转 · 点击节点查看"}</div>}
    </section>
  );
}
