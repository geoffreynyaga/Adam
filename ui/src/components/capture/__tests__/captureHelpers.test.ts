import {
  detectTrigger,
  extractMentionHandles,
  buildContextColorMap,
  buildMentionOptions,
} from '../captureHelpers';

describe('detectTrigger', () => {
  it('returns null when no trigger', () => {
    expect(detectTrigger('hello world', 11)).toBeNull();
  });

  it('returns null for empty string', () => {
    expect(detectTrigger('', 0)).toBeNull();
  });

  it('detects mention with query', () => {
    expect(detectTrigger('hello @jo', 9)).toEqual({ type: 'mention', query: 'jo', start: 6 });
  });

  it('detects mention with empty query', () => {
    expect(detectTrigger('hello @', 7)).toEqual({ type: 'mention', query: '', start: 6 });
  });

  it('detects command with query', () => {
    expect(detectTrigger('fix /groc', 9)).toEqual({ type: 'command', query: 'groc', start: 4 });
  });

  it('detects command with empty query', () => {
    expect(detectTrigger('/', 1)).toEqual({ type: 'command', query: '', start: 0 });
  });

  it('respects cursor position, not end of string', () => {
    // cursor is at position 5 — "hello" so far, no trigger
    expect(detectTrigger('@john some more', 5)).toEqual({ type: 'mention', query: 'john', start: 0 });
  });

  it('detects most recent trigger before cursor', () => {
    // text has both @ and /, cursor at end — / wins because it is last
    expect(detectTrigger('@alice /proj', 12)).toEqual({ type: 'command', query: 'proj', start: 7 });
  });

  it('does not trigger on email-like strings', () => {
    // "user@example.com" — @ is followed by non-word char (.) before end, no match
    expect(detectTrigger('user@example.com', 16)).toBeNull();
  });
});

describe('extractMentionHandles', () => {
  it('returns empty array when no mentions', () => {
    expect(extractMentionHandles('hello world')).toEqual([]);
  });

  it('returns empty array for empty string', () => {
    expect(extractMentionHandles('')).toEqual([]);
  });

  it('extracts a single mention', () => {
    expect(extractMentionHandles('hello @john')).toEqual(['@john']);
  });

  it('extracts multiple mentions', () => {
    expect(extractMentionHandles('@alice and @bob work together')).toEqual(['@alice', '@bob']);
  });

  it('deduplicates repeated mentions', () => {
    expect(extractMentionHandles('@alice @alice @alice')).toEqual(['@alice']);
  });

  it('includes @ prefix in returned handles', () => {
    const [handle] = extractMentionHandles('ping @dev');
    expect(handle).toBe('@dev');
  });
});

describe('buildContextColorMap', () => {
  it('maps slug to colorHex', () => {
    const ctxs = [
      { slug: 'work', colorHex: '#FF0000', name: 'Work' },
      { slug: 'personal', colorHex: '#00FF00', name: 'Personal' },
    ];
    expect(buildContextColorMap(ctxs as any)).toEqual({ work: '#FF0000', personal: '#00FF00' });
  });

  it('returns empty object for empty input', () => {
    expect(buildContextColorMap([])).toEqual({});
  });

  it('last duplicate slug wins', () => {
    const ctxs = [
      { slug: 'work', colorHex: '#111111', name: 'Work A' },
      { slug: 'work', colorHex: '#222222', name: 'Work B' },
    ];
    expect(buildContextColorMap(ctxs as any).work).toBe('#222222');
  });
});

describe('buildMentionOptions', () => {
  const colorMap = { work: '#EA580C' };

  it('maps API person to MentionOption shape', () => {
    const people = [{
      id: 1,
      full_name: 'Alice Smith',
      handle: 'alice',
      organisation: { name: 'Acme' },
      context: { slug: 'work' },
    }];
    const [result] = buildMentionOptions(people, colorMap);
    expect(result).toMatchObject({
      id: '1',
      name: 'Alice Smith',
      handle: 'alice',
      initials: 'AS',
      org: 'Acme',
      jobContext: 'work',
      color: '#EA580C',
    });
  });

  it('filters out people with empty handle', () => {
    const people = [
      { id: 1, full_name: 'No Handle', handle: '', context: null },
      { id: 2, full_name: 'Has Handle', handle: 'hasit', context: null },
    ];
    const result = buildMentionOptions(people, colorMap);
    expect(result).toHaveLength(1);
    expect(result[0].handle).toBe('hasit');
  });

  it('uses fallback color when context not in map', () => {
    const people = [{ id: 1, full_name: 'Bob', handle: 'bob', context: { slug: 'unknown' } }];
    const [result] = buildMentionOptions(people, colorMap);
    expect(result.color).toBe('#64748B');
  });

  it('generates two-char initials from full_name', () => {
    const people = [{ id: 1, full_name: 'John Doe Smith', handle: 'jds', context: null }];
    const [result] = buildMentionOptions(people, {});
    expect(result.initials).toBe('JD');
  });

  it('uses name field when full_name absent', () => {
    const people = [{ id: 1, name: 'Zara', handle: 'zara', context: null }];
    const [result] = buildMentionOptions(people, {});
    expect(result.name).toBe('Zara');
  });

  it('trims whitespace from handle', () => {
    const people = [{ id: 1, full_name: 'Dan', handle: '  dan  ', context: null }];
    const [result] = buildMentionOptions(people, {});
    expect(result.handle).toBe('dan');
  });

  it('returns empty array when all people lack handles', () => {
    const people = [{ id: 1, full_name: 'Ghost', handle: null, context: null }];
    expect(buildMentionOptions(people, {})).toHaveLength(0);
  });
});
