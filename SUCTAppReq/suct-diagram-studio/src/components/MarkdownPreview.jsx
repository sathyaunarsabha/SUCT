import { useEffect, useId, useState } from 'react';
import mermaid from 'mermaid';

function MermaidCodeBlock({ code }) {
  const uid = useId().replace(/[:]/g, '_');
  const [svg, setSvg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await mermaid.render(`md_mmd_${uid}_${Math.random().toString(36).slice(2, 7)}`, code);
        if (!cancelled) {
          setSvg(res.svg || '');
          setErr('');
        }
      } catch (e) {
        if (!cancelled) {
          setErr(e?.message || 'Could not render diagram');
          setSvg('');
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, uid]);

  if (err) {
    return (
      <pre className="sdd-md-codeblock">
        <code>{code}</code>
      </pre>
    );
  }
  if (!svg) {
    return <div className="sdd-md-mermaid-loading">Rendering diagram…</div>;
  }
  return (
    <div
      className="sdd-md-mermaid"
      dangerouslySetInnerHTML={{ __html: svg }}
    />
  );
}

function renderInline(text, keyPrefix = 'in') {
  const tokens = [];
  const pattern = /(`[^`]+`|\*\*[^*]+\*\*|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/g;
  let last = 0;
  let m;
  let idx = 0;
  while ((m = pattern.exec(text)) !== null) {
    if (m.index > last) tokens.push(text.slice(last, m.index));
    const tok = m[0];
    const k = `${keyPrefix}_${idx++}`;
    if (tok.startsWith('`') && tok.endsWith('`')) {
      tokens.push(<code key={k} className="sdd-md-inline-code">{tok.slice(1, -1)}</code>);
    } else if (tok.startsWith('**') && tok.endsWith('**')) {
      tokens.push(<strong key={k}>{renderInline(tok.slice(2, -2), k)}</strong>);
    } else if (tok.startsWith('*') && tok.endsWith('*')) {
      tokens.push(<em key={k}>{tok.slice(1, -1)}</em>);
    } else if (tok.startsWith('[')) {
      const lm = tok.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      if (lm) {
        tokens.push(
          <a key={k} href={lm[2]} target="_blank" rel="noopener noreferrer" className="sdd-md-link">
            {lm[1]}
          </a>
        );
      } else {
        tokens.push(tok);
      }
    }
    last = pattern.lastIndex;
  }
  if (last < text.length) tokens.push(text.slice(last));
  return tokens;
}

function parseBlocks(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n');
  const blocks = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (!line.trim()) {
      i++;
      continue;
    }

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const lang = line.trim().slice(3).trim().toLowerCase();
      const buf = [];
      i++;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        buf.push(lines[i]);
        i++;
      }
      i++; // consume closing ```
      blocks.push({ type: 'code', lang, content: buf.join('\n') });
      continue;
    }

    // Horizontal rule
    if (/^---+$/.test(line.trim())) {
      blocks.push({ type: 'hr' });
      i++;
      continue;
    }

    // Heading
    const hm = line.match(/^(#{1,4})\s+(.+)$/);
    if (hm) {
      blocks.push({ type: 'heading', level: hm[1].length, text: hm[2] });
      i++;
      continue;
    }

    // Blockquote
    if (line.trim().startsWith('>')) {
      const qLines = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        qLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i++;
      }
      blocks.push({ type: 'blockquote', text: qLines.join(' ') });
      continue;
    }

    // Table
    if (line.trim().startsWith('|') && i + 1 < lines.length && /^\|[\s:|-]+\|/.test(lines[i + 1].trim())) {
      const parseRow = (r) =>
        r
          .trim()
          .replace(/^\|/, '')
          .replace(/\|$/, '')
          .split('|')
          .map((c) => c.trim());
      const headers = parseRow(line);
      i += 2; // skip header + separator
      const rows = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(parseRow(lines[i]));
        i++;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    // Unordered or ordered list
    if (/^\s*[-*]\s+/.test(line) || /^\s*\d+\.\s+/.test(line)) {
      const ordered = /^\s*\d+\.\s+/.test(line);
      const items = [];
      while (i < lines.length && (/^\s*[-*]\s+/.test(lines[i]) || /^\s*\d+\.\s+/.test(lines[i]))) {
        const raw = lines[i];
        const indent = raw.match(/^(\s*)/)[1].length;
        const text = raw.replace(/^\s*(?:[-*]|\d+\.)\s+/, '');
        items.push({ indent, text });
        i++;
      }
      blocks.push({ type: 'list', ordered, items });
      continue;
    }

    // Paragraph
    const pLines = [];
    while (
      i < lines.length &&
      lines[i].trim() &&
      !lines[i].trim().startsWith('```') &&
      !/^#{1,4}\s+/.test(lines[i]) &&
      !/^---+$/.test(lines[i].trim()) &&
      !lines[i].trim().startsWith('>') &&
      !/^\s*[-*]\s+/.test(lines[i]) &&
      !/^\s*\d+\.\s+/.test(lines[i])
    ) {
      pLines.push(lines[i]);
      i++;
    }
    blocks.push({ type: 'paragraph', text: pLines.join(' ') });
  }

  return blocks;
}

export default function MarkdownPreview({ markdown }) {
  const blocks = parseBlocks(markdown);

  return (
    <article className="sdd-md-doc">
      {blocks.map((b, idx) => {
        if (b.type === 'hr') return <hr key={idx} className="sdd-md-hr" />;
        if (b.type === 'heading') {
          const Tag = `h${b.level}`;
          return (
            <Tag key={idx} className={`sdd-md-h${b.level}`}>
              {renderInline(b.text, `h_${idx}`)}
            </Tag>
          );
        }
        if (b.type === 'blockquote') {
          return (
            <blockquote key={idx} className="sdd-md-quote">
              {renderInline(b.text, `q_${idx}`)}
            </blockquote>
          );
        }
        if (b.type === 'code') {
          if (b.lang === 'mermaid') {
            return <MermaidCodeBlock key={idx} code={b.content} />;
          }
          return (
            <pre key={idx} className="sdd-md-codeblock">
              <code>{b.content}</code>
            </pre>
          );
        }
        if (b.type === 'table') {
          return (
            <div key={idx} className="sdd-md-table-wrap">
              <table className="sdd-md-table">
                <thead>
                  <tr>
                    {b.headers.map((h, hi) => (
                      <th key={hi}>{renderInline(h, `th_${idx}_${hi}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {b.rows.map((r, ri) => (
                    <tr key={ri}>
                      {r.map((cell, ci) => (
                        <td key={ci}>{renderInline(cell, `td_${idx}_${ri}_${ci}`)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (b.type === 'list') {
          const ListTag = b.ordered ? 'ol' : 'ul';
          return (
            <ListTag key={idx} className="sdd-md-list">
              {b.items.map((it, ii) => (
                <li
                  key={ii}
                  style={it.indent >= 2 ? { marginLeft: Math.min(it.indent * 8, 32) } : undefined}
                >
                  {renderInline(it.text, `li_${idx}_${ii}`)}
                </li>
              ))}
            </ListTag>
          );
        }
        return (
          <p key={idx} className="sdd-md-p">
            {renderInline(b.text, `p_${idx}`)}
          </p>
        );
      })}
    </article>
  );
}
