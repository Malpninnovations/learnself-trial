import type { ReactNode } from "react";

/** Powers written as plain text ("e^(-kt)", "10^(pKa - pH)", "x^2") shown as real superscripts. */
function powers(text: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  let plain = "", i = 0, n = 0;
  while (i < text.length) {
    const c = text[i];
    if (c === "^" && i > 0 && /\S/.test(text[i - 1])) {
      let exp = "", end = i + 1;
      if (text[end] === "(") {             // ^( ... ) with nested brackets
        let depth = 0;
        for (; end < text.length; end++) {
          if (text[end] === "(") depth++;
          else if (text[end] === ")" && --depth === 0) break;
        }
        if (depth === 0 && end < text.length) { exp = text.slice(i + 2, end); end++; }
      } else {
        const m = /^[-+−]?[A-Za-z0-9.]+/.exec(text.slice(end));
        if (m) { exp = m[0]; end += m[0].length; }
      }
      if (exp) {
        if (plain) out.push(plain);
        out.push(<sup key={`${key}^${n++}`}>{exp}</sup>);
        plain = "";
        i = end;
        continue;
      }
    }
    plain += c;
    i++;
  }
  if (plain) out.push(plain);
  return out;
}

/** Small, safe Markdown renderer for reviewed Learn content (no raw HTML). */
function inline(text: string, key: string): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g).filter(Boolean).flatMap((p, i): ReactNode[] => {
    const k = `${key}-${i}`;
    if (p.startsWith("**")) return [<strong key={k}>{powers(p.slice(2, -2), k)}</strong>];
    if (p.startsWith("`")) return [<code key={k}>{p.slice(1, -1)}</code>];
    if (p.startsWith("*")) return [<em key={k}>{powers(p.slice(1, -1), k)}</em>];
    return powers(p, k);
  });
}

export default function Markdown({ text }: { text: string }) {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: ReactNode[] = [];
  let i = 0;
  while (i < lines.length) {
    const l = lines[i];
    const k = `b${i}`;
    if (l.trim().startsWith("```")) {
      const code: string[] = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith("```")) code.push(lines[i++]);
      out.push(<pre key={k}><code>{code.join("\n")}</code></pre>);
    } else if (l.trim().startsWith("|")) {
      const rows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith("|")) {
        const cells = lines[i].trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
        if (!cells.every((c) => /^:?-{2,}:?$/.test(c))) rows.push(cells);
        i++;
      }
      i--;
      out.push(
        <table key={k}><thead><tr>{rows[0].map((c, j) => <th key={j}>{inline(c, `${k}h${j}`)}</th>)}</tr></thead>
          <tbody>{rows.slice(1).map((r, ri) => <tr key={ri}>{r.map((c, j) => <td key={j}>{inline(c, `${k}${ri}${j}`)}</td>)}</tr>)}</tbody></table>);
    } else if (/^\s*[-*] /.test(l) || /^\s*\d+\. /.test(l)) {
      const ordered = /^\s*\d+\. /.test(l);
      const items: string[] = [];
      while (i < lines.length && (ordered ? /^\s*\d+\. /.test(lines[i]) : /^\s*[-*] /.test(lines[i]))) {
        items.push(lines[i].replace(/^\s*([-*]|\d+\.) /, ""));
        i++;
      }
      i--;
      const lis = items.map((t, j) => <li key={j}>{inline(t, `${k}l${j}`)}</li>);
      out.push(ordered ? <ol key={k}>{lis}</ol> : <ul key={k}>{lis}</ul>);
    } else if (l.trim()) {
      out.push(<p key={k}>{inline(l.trim(), k)}</p>);
    }
    i++;
  }
  return <div className="md">{out}</div>;
}
