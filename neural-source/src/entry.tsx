import { createRoot } from "react-dom/client";
import Desk from "./desk";
import "./globals.css";
import "./merge.css";

const root = createRoot(document.getElementById("root")!);
let stopped = false;
try {
  stopped =
    !navigator.onLine && localStorage.getItem("neural.1.pages.offline") === "0";
} catch {}
root.render(
  stopped ? (
    <main className="loader">
      <p>已关闭离线访问，请联网后重新载入。</p>
      <button className="link" onClick={() => location.reload()}>
        重新载入
      </button>
    </main>
  ) : (
    <Desk owner="pages" />
  ),
);
