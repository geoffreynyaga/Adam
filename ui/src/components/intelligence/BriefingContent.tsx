import { Markdown } from '@/components/ui/Markdown';

function preprocess(text: string): string {
  return text
    // strip emojis first, before injecting our own markers
    .replace(/[\u{1F300}-\u{1FAFF}]|[\u{2600}-\u{27BF}]/gu, '')
    // strip horizontal rules
    .replace(/^---+$/gm, '')
    // custom tags — injected markers must come after emoji stripping
    .replace(/\[!warn\]([\s\S]*?)\[\/warn\]/g, (_, c) => `<span class="font-medium text-primary">${c.trim()}</span>`)
    .replace(/\[!hint\]([\s\S]*?)\[\/hint\]/g, (_, c) => `<span class="font-medium text-sumi">${c.trim()}</span>`)
    .replace(/@([A-Za-z0-9._-]+)/g, '<span class="font-medium text-sumi">@$1</span>');
}

interface BriefingContentProps {
  text: string;
}

export function BriefingContent({ text }: BriefingContentProps) {
  const processed = preprocess(text);

  return (
    <div
      className="min-w-0 max-w-full overflow-hidden text-sm text-stone-700 leading-relaxed space-y-2 [overflow-wrap:anywhere]"
      style={{ fontFamily: 'Zen Kaku Gothic New, ui-sans-serif, system-ui' }}
    >
      <Markdown
        className="max-w-full space-y-2 [&_*]:max-w-full [&_a]:break-words [&_code]:break-words [&_h1]:text-sm [&_h1]:font-semibold [&_h1]:text-stone-900 [&_h2]:text-sm [&_h2]:font-semibold [&_h2]:text-stone-900 [&_h3]:text-sm [&_h3]:font-semibold [&_h3]:text-stone-800 [&_h4]:text-sm [&_h4]:font-medium [&_h4]:text-stone-800 [&_hr]:hidden [&_li]:relative [&_li]:pl-6 [&_li]:text-stone-700 [&_li]:before:content-['→'] [&_li]:before:absolute [&_li]:before:left-0 [&_li]:before:top-0 [&_li]:before:font-bold [&_li]:before:text-[#D83A2E] [&_p]:text-stone-700 [&_pre]:max-w-full [&_pre]:overflow-x-auto [&_strong]:font-semibold [&_strong]:text-stone-900 [&_table]:hidden [&_ul]:my-1 [&_ul]:space-y-1 [&_ul]:list-none [&_ul]:pl-0 [&_em]:not-italic"
      >
        {processed}
      </Markdown>
    </div>
  );
}
