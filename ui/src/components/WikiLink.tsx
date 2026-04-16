/**
 * WikiLink.tsx
 *
 * Two exports:
 *
 * 1. applyWikilinks(content)
 *    Call this on markdown content before passing to ReactMarkdown.
 *    Converts [[slug]] patterns to anchor hrefs that WikiLinkAnchor can intercept.
 *
 * 2. WikiLinkAnchor
 *    Pass as components={{ a: WikiLinkAnchor }} to ReactMarkdown.
 *    Intercepts #wiki:<slug> hrefs, calls GET /api/notes/search/?q=<slug>,
 *    and navigates to /ui/notes/?path=<resolved_path> on click.
 *    Regular links pass through unchanged.
 */

import { useNavigate } from 'react-router-dom';

/**
 * Converts [[slug]] wikilinks to [slug](#wiki:<slug>) so ReactMarkdown
 * renders them as anchors, which WikiLinkAnchor then intercepts.
 */
export function applyWikilinks(content: string): string {
  return content.replace(/\[\[([^\]]+)\]\]/g, (_, slug: string) =>
    `[${slug}](#wiki:${encodeURIComponent(slug)})`
  );
}

interface WikiLinkAnchorProps extends React.ComponentPropsWithoutRef<'a'> {}

export function WikiLinkAnchor({ href, children, ...props }: WikiLinkAnchorProps) {
  const navigate = useNavigate();

  if (href?.startsWith('#wiki:')) {
    const slug = decodeURIComponent(href.slice(6));

    async function handleClick(e: React.MouseEvent<HTMLButtonElement>) {
      e.preventDefault();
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
        // best-effort -- silently ignore if the note cannot be resolved
      }
    }

    return (
      <button
        type="button"
        onClick={handleClick}
        className="inline text-orange-600 hover:text-orange-800 hover:underline font-medium transition-colors cursor-pointer"
        title={`Open note: ${slug}`}
      >
        [[{slug}]]
      </button>
    );
  }

  return (
    <a href={href} target="_blank" rel="noopener noreferrer" {...props}>
      {children}
    </a>
  );
}
