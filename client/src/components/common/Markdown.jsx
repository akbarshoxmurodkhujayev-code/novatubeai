import { Fragment } from "react";

// AI javoblaridagi **qalin**, `kod`, ro'yxat va ``` kod bloklarini xavfsiz ko'rsatadi
const inline = (text) =>
  text.split(/(\*\*[^*]+\*\*|`[^`]+`)/g).map((p, i) => {
    if (p.length > 4 && p.startsWith("**") && p.endsWith("**")) return <strong key={i}>{p.slice(2, -2)}</strong>;
    if (p.length > 2 && p.startsWith("`") && p.endsWith("`")) return <code key={i}>{p.slice(1, -1)}</code>;
    return <Fragment key={i}>{p}</Fragment>;
  });

const tokenPattern = /\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`|\b(?:const|let|var|function|return|if|else|for|while|class|extends|new|import|from|export|default|async|await|try|catch|throw|this|true|false|null|undefined|None|True|False|def|print|pass|in|of|as|with|lambda|yield|public|private|static|void|int|string|bool|fn|mut|pub|struct|impl|use|mod|select|where|insert|update|delete|create|table)\b|\b\d+(?:\.\d+)?\b|\b[A-Za-z_$][\w$]*(?=\s*\()/g;

function highlightCode(code) {
  const tokens = [];
  let cursor = 0;
  for (const match of code.matchAll(tokenPattern)) {
    const token = match[0];
    const start = match.index;
    if (start > cursor) tokens.push(code.slice(cursor, start));
    const className = token.startsWith("//") || token.startsWith("/*") || token.startsWith("#")
      ? "token-comment"
      : /^["'`]/.test(token)
        ? "token-string"
        : /^\d/.test(token)
          ? "token-number"
          : /^(true|false|null|undefined|None|True|False)$/.test(token)
            ? "token-literal"
            : /^(const|let|var|function|return|if|else|for|while|class|extends|new|import|from|export|default|async|await|try|catch|throw|this|def|print|pass|in|of|as|with|lambda|yield|public|private|static|void|int|string|bool|fn|mut|pub|struct|impl|use|mod|select|where|insert|update|delete|create|table)$/.test(token)
              ? "token-keyword"
              : "token-function";
    tokens.push(<span className={className} key={start}>{token}</span>);
    cursor = start + token.length;
  }
  if (cursor < code.length) tokens.push(code.slice(cursor));
  return tokens;
}

export default function Markdown({ text }) {
  const blocks = [];
  const codeBlock = /```([a-zA-Z0-9_-]*)\n?([\s\S]*?)```/g;
  let cursor = 0;
  for (const match of text.matchAll(codeBlock)) {
    if (match.index > cursor) blocks.push({ content: text.slice(cursor, match.index) });
    blocks.push({ code: true, language: match[1], content: match[2] });
    cursor = match.index + match[0].length;
  }
  if (cursor < text.length) blocks.push({ content: text.slice(cursor) });
  if (!blocks.length) blocks.push({ content: text });

  return (
    <div className="md">
      {blocks.map((block, i) => {
        if (block.code) return <pre key={i}><code className={block.language ? `language-${block.language}` : ""}>{highlightCode(block.content.replace(/\n$/, ""))}</code></pre>;
        const out = [];
        let list = null;
        block.content.split("\n").forEach((line) => {
          const li = line.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/);
          if (li) {
            if (!list) { list = []; out.push({ list }); }
            list.push(li[1]);
            return;
          }
          list = null;
          if (!line.trim()) return;
          const h = line.match(/^#{1,3}\s+(.*)/);
          out.push(h ? { h: h[1] } : { p: line });
        });
        return out.map((o, k) => {
          const key = `${i}-${k}`;
          if (o.list) return <ul key={key}>{o.list.map((t, n) => <li key={n}>{inline(t)}</li>)}</ul>;
          if (o.h) return <h4 key={key}>{inline(o.h)}</h4>;
          return <p key={key}>{inline(o.p)}</p>;
        });
      })}
    </div>
  );
}
