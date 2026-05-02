import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';

interface MarkdownProps {
  children: string;
  className?: string;
  enableWikiLinks?: boolean;
  style?: React.CSSProperties;
}

marked.setOptions({ gfm: true, breaks: true });

function addSafeLinkAttrs(html: string) {
  if (typeof document === 'undefined') return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  template.content.querySelectorAll('a').forEach(anchor => {
    const href = anchor.getAttribute('href') ?? '';
    if (!href.startsWith('#wiki:')) {
      anchor.setAttribute('target', '_blank');
      anchor.setAttribute('rel', 'noopener noreferrer');
    }
  });
  return template.innerHTML;
}

export function Markdown({ children, className, enableWikiLinks = false, style }: MarkdownProps) {
  const navigate = useNavigate();
  const html = useMemo(() => {
    const parsed = marked.parse(children, { async: false }) as string;
    const sanitized = DOMPurify.sanitize(parsed, { ADD_ATTR: ['target'] });
    return addSafeLinkAttrs(sanitized);
  }, [children]);

  async function handleClick(event: React.MouseEvent<HTMLDivElement>) {
    if (!enableWikiLinks) return;
    const target = event.target as HTMLElement | null;
    const anchor = target?.closest('a[href^="#wiki:"]') as HTMLAnchorElement | null;
    if (!anchor) return;

    event.preventDefault();
    const slug = decodeURIComponent(anchor.getAttribute('href')!.slice(6));
    try {
      const res = await fetch(`/api/notes/search/?q=${encodeURIComponent(slug)}`, {
        credentials: 'include',
      });
      if (!res.ok) return;
      const data: { matches: string[] } = await res.json();
      if (data.matches.length > 0) {
        navigate(`/ui/notes/?path=${encodeURIComponent(data.matches[0])}`);
      }
    } catch {
      // Best-effort note resolution. Regular rendering still works if search fails.
    }
  }

  return (
    <div
      className={className}
      style={style}
      onClick={handleClick}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}
