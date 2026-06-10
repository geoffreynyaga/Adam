/**
 * Capture trigger parsing for the mobile WhatsApp-style capture bar.
 *
 * Ported from ui/src/components/capture/captureHelpers.ts so mobile @people and
 * /commands behave like the web capture inputs. Plain TextInput has no inline
 * token nodes, so we parse triggers from the raw string + cursor position.
 */

export interface MentionOption {
  /** Handle without the leading @, e.g. "sally". */
  handle: string;
  /** Display name, e.g. "Sally Mwangi". */
  name: string;
  /** Up to two uppercase initials for the avatar. */
  initials: string;
  /** Organisation or sublabel. */
  org: string;
  /** Job context slug this person belongs to. */
  contextSlug: string | null;
  /** Avatar/context color. */
  color: string;
}

export interface CommandOption {
  /** Slug without the leading /, e.g. "good-drone-co". */
  slug: string;
  /** Display label, e.g. "Good Drone Co". */
  label: string;
  /** Job context slug this command belongs to. */
  contextSlug: string | null;
  /** Dot color. */
  color: string;
}

export interface TriggerMatch {
  type: 'mention' | 'command';
  query: string;
  /** Index of the trigger char (@ or /) in the text. */
  start: number;
}

/**
 * Detect an active @ or / trigger immediately before the cursor. Mirrors the
 * web regex: trigger char followed by word chars, anchored to the cursor.
 */
export function detectTrigger(text: string, cursorPos: number): TriggerMatch | null {
  const before = text.slice(0, cursorPos);

  const mentionMatch = before.match(/@(\w*)$/);
  if (mentionMatch) {
    return { type: 'mention', query: mentionMatch[1], start: before.lastIndexOf('@') };
  }

  const commandMatch = before.match(/\/(\w*)$/);
  if (commandMatch) {
    return { type: 'command', query: commandMatch[1], start: before.lastIndexOf('/') };
  }

  return null;
}

export function filterMentions(all: MentionOption[], query: string): MentionOption[] {
  const q = query.toLowerCase();
  return all
    .filter((m) => m.name.toLowerCase().includes(q) || m.handle.toLowerCase().includes(q))
    .slice(0, 6);
}

export function filterCommands(all: CommandOption[], query: string): CommandOption[] {
  const q = query.toLowerCase();
  return all
    .filter((c) => c.slug.toLowerCase().includes(q) || c.label.toLowerCase().includes(q))
    .slice(0, 6);
}

/**
 * Derive the job context for a capture by scanning the typed tokens against the
 * known people/commands. Last matched token wins, mirroring the web "auto
 * source" behaviour where the most recent @/ token sets the context.
 */
export function deriveJobContext(
  text: string,
  mentions: MentionOption[],
  commands: CommandOption[],
): string | null {
  const tokenRegex = /([@/])([\w-]+)/g;
  let match: RegExpExecArray | null;
  let context: string | null = null;

  while ((match = tokenRegex.exec(text)) !== null) {
    const [, char, value] = match;
    if (char === '@') {
      const person = mentions.find((m) => m.handle.toLowerCase() === value.toLowerCase());
      if (person?.contextSlug) context = person.contextSlug;
    } else {
      const command = commands.find((c) => c.slug.toLowerCase() === value.toLowerCase());
      if (command?.contextSlug) context = command.contextSlug;
    }
  }

  return context;
}
