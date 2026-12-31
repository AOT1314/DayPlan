import "./mathText.css";

// Also handle bounds from older offline notes.
const bounds: Record<string, string> = {
  ₐᵇ: "a,b",
  "₀¹": "0,1",
  "₀ᵃ": "0,a",
  "₀ʰ": "0,h",
};
export function mathText(value: string) {
  const normalized = value.replace(
    /∫(ₐᵇ|₀¹|₀ᵃ|₀ʰ|₀\^\{[^{}\n]{1,12}\})/g,
    (_, s: string) => "∫[" + (bounds[s] || "0," + s.slice(3, -1)) + "]",
  );
  return normalized
    .split(
      /(∫\[[\wπα-ω/+−.-]{1,12}, *[\wπα-ω/+−.-]{1,12}\]|(?:sin|cos)(?:ⁿ(?:⁻[¹²])?|\^n|\^\(n−[12]\))|I[₀-₉ₙ₋]+|V[ₓᵧ]|\)\^\(3\/2\))/g,
    )
    .map((s, i) => {
      if (i % 2 === 0) return s;
      if (s.startsWith("∫")) {
        const [lo, hi] = s.slice(2, -1).split(/, */);
        return (
          <span
            className="mathIntegral"
            key={i}
            aria-label={"积分从" + lo + "到" + hi}
          >
            <span>∫</span>
            <sup>{hi}</sup>
            <sub>{lo}</sub>
          </span>
        );
      }
      if (s.startsWith("I") || s.startsWith("V")) {
        const sub = s
          .slice(1)
          .replace(
            /[₀-₉ₙ₋ₓᵧ]/g,
            (c) => "0123456789n−xy"["₀₁₂₃₄₅₆₇₈₉ₙ₋ₓᵧ".indexOf(c)],
          );
        return (
          <span className="mathPower" key={i}>
            {s[0]}
            <sub>{sub}</sub>
          </span>
        );
      }
      const exp = s.includes("3/2")
        ? "3/2"
        : /[¹1]/.test(s)
          ? "n−1"
          : /[²2]/.test(s)
            ? "n−2"
            : "n";
      return (
        <span className="mathPower" key={i}>
          {s.split(/[ⁿ^]/)[0]}
          <sup>{exp}</sup>
        </span>
      );
    });
}
