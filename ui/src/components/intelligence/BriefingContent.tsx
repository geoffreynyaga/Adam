import ReactMarkdown from 'react-markdown';

function preprocess(text: string): string {
  return text
    // strip emojis first, before injecting our own markers
    .replace(/[\u{1F300}-\u{1FAFF}]|[\u{2600}-\u{27BF}]/gu, '')
    // strip horizontal rules
    .replace(/^---+$/gm, '')
    // custom tags — injected markers must come after emoji stripping
    .replace(/\[!warn\]([\s\S]*?)\[\/warn\]/g, (_, c) => `\`⚠warn:${c.trim()}\``)
    .replace(/\[!hint\]([\s\S]*?)\[\/hint\]/g, (_, c) => `\`💡hint:${c.trim()}\``)
    .replace(/@([A-Za-z0-9._-]+)/g, '`@$1`');
}

interface BriefingContentProps {
  text: string;
}

export function BriefingContent({ text }: BriefingContentProps) {
  const processed = preprocess(text);

  return (
    <div
      className="text-sm text-stone-700 leading-relaxed space-y-2"
      style={{ fontFamily: '"Plus Jakarta Sans", ui-sans-serif' }}
    >
      <ReactMarkdown
        components={{
          p: ({ children }) => (
            <p className="text-stone-700">{children}</p>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold text-stone-900">{children}</strong>
          ),
          em: ({ children }) => <span>{children}</span>,
          ul: ({ children }) => (
            <ul className="space-y-1 my-1">{children}</ul>
          ),
          li: ({ children }) => (
            <li className="flex items-baseline gap-2">
              <span className="text-[#EA580C] flex-shrink-0 font-bold">→</span>
              <span className="text-stone-700">{children}</span>
            </li>
          ),
          // if the LLM ignores instructions and uses headers, render them
          // as bold paragraphs instead of giant heading elements
          h1: ({ children }) => <p className="font-semibold text-stone-900">{children}</p>,
          h2: ({ children }) => <p className="font-semibold text-stone-900">{children}</p>,
          h3: ({ children }) => <p className="font-semibold text-stone-800">{children}</p>,
          h4: ({ children }) => <p className="font-medium text-stone-800">{children}</p>,
          // tables can't render sensibly in this surface — drop them entirely
          table: () => null,
          // hr was stripped in preprocess; this is a belt-and-suspenders guard
          hr: () => null,
          code: ({ className, children }) => {
            // Block code fences get className="language-*"; inline code does not
            if (className?.startsWith('language-')) {
              return <code className={className}>{children}</code>;
            }
            const str = String(children);
            if (str.startsWith('⚠warn:')) {
              return <span className="text-red-600 font-medium">{str.slice(6)}</span>;
            }
            if (str.startsWith('💡hint:')) {
              return <span className="text-emerald-700 font-medium">{str.slice(7)}</span>;
            }
            if (str.startsWith('@')) {
              return <span className="text-blue-600 font-medium">{str}</span>;
            }
            return <code>{children}</code>;
          },
        }}
      >
        {processed}
      </ReactMarkdown>
    </div>
  );
}
