import * as Haptics from 'expo-haptics';

import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import {
  CommandOption,
  MentionOption,
  TriggerMatch,
  deriveJobContext,
  detectTrigger,
  filterCommands,
  filterMentions,
} from '@/lib/captureTrigger';
import React, { useState } from 'react';

import { Ionicons } from '@expo/vector-icons';

function SuggestionList({
  type,
  mentionItems,
  commandItems,
  emptyCommandHint,
  onPick,
}: {
  type: 'mention' | 'command';
  mentionItems: MentionOption[];
  commandItems: CommandOption[];
  emptyCommandHint: string;
  onPick: (tokenBody: string) => void;
}) {
  if (type === 'mention') {
    return (
      <View style={styles.suggestionCard}>
        {mentionItems.map((opt) => (
          <TouchableOpacity
            key={opt.handle}
            style={styles.suggestionRow}
            activeOpacity={0.7}
            onPress={() => onPick(opt.handle)}
          >
            <View style={[styles.avatar, { backgroundColor: opt.color }]}>
              <Text style={styles.avatarText}>{opt.initials}</Text>
            </View>
            <Text style={styles.suggestionName}>{opt.name}</Text>
            {opt.org ? <Text style={styles.suggestionMeta}>{opt.org}</Text> : null}
          </TouchableOpacity>
        ))}
      </View>
    );
  }

  return (
    <View style={styles.suggestionCard}>
      {commandItems.length === 0 ? (
        <View style={styles.suggestionRow}>
          <Text style={styles.emptyHint}>{emptyCommandHint}</Text>
        </View>
      ) : (
        commandItems.map((opt) => (
          <TouchableOpacity
            key={opt.slug}
            style={styles.suggestionRow}
            activeOpacity={0.7}
            onPress={() => onPick(opt.slug)}
          >
            <Text style={styles.commandSlug}>/{opt.slug}</Text>
            <Text style={styles.suggestionMeta}>{opt.label}</Text>
          </TouchableOpacity>
        ))
      )}
    </View>
  );
}

interface CaptureBarProps {
  placeholder: string;
  mentions: MentionOption[];
  commands: CommandOption[];
  /** Empty-state hint shown when / has no matches, e.g. "No projects yet". */
  emptyCommandHint: string;
  normalizeText?: (text: string) => string;
  onSend: (raw: string, jobContext: string | null) => Promise<void>;
  onVoice: () => void;
  onManual: () => void;
}

export function CaptureBar({
  placeholder,
  mentions,
  commands,
  emptyCommandHint,
  normalizeText,
  onSend,
  onVoice,
  onManual,
}: CaptureBarProps) {
  const insets = useSafeAreaInsets();
  const [text, setText] = useState('');
  const [cursor, setCursor] = useState(0);
  const [selection, setSelection] = useState<{ start: number; end: number } | undefined>(undefined);
  const [sending, setSending] = useState(false);

  const trimmed = text.trim();
  const hasContent = trimmed.length > 0;

  const trigger: TriggerMatch | null = detectTrigger(text, cursor);
  const mentionItems = trigger?.type === 'mention' ? filterMentions(mentions, trigger.query) : [];
  const commandItems = trigger?.type === 'command' ? filterCommands(commands, trigger.query) : [];
  const showSuggestions =
    !!trigger && (trigger.type === 'mention' ? mentionItems.length > 0 : true);

  function handleTextChange(nextText: string) {
    const normalizedText = normalizeText?.(nextText) ?? nextText;
    setText(normalizedText);

    if (normalizedText !== nextText) {
      const caret = normalizedText.length;
      setCursor(caret);
      setSelection({ start: caret, end: caret });
    }
  }

  function insertToken(tokenBody: string) {
    if (!trigger) return;
    const char = trigger.type === 'mention' ? '@' : '/';
    const before = text.slice(0, trigger.start);
    const after = text.slice(cursor);
    const token = `${char}${tokenBody} `;
    const next = before + token + after;
    const caret = (before + token).length;
    setText(next);
    setCursor(caret);
    setSelection({ start: caret, end: caret });
  }

  async function handleSend() {
    if (!hasContent || sending) return;
    setSending(true);
    try {
      const jobContext = deriveJobContext(text, mentions, commands);
      await onSend(trimmed, jobContext);
      setText('');
      setCursor(0);
      setSelection({ start: 0, end: 0 });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } catch {
      // Caller surfaces the error; keep the text so it can be retried.
    } finally {
      setSending(false);
    }
  }

  return (
    <View>
      {showSuggestions && trigger && (
        <SuggestionList
          type={trigger.type}
          mentionItems={mentionItems}
          commandItems={commandItems}
          emptyCommandHint={emptyCommandHint}
          onPick={insertToken}
        />
      )}

      <View style={[styles.bar, { paddingBottom: insets.bottom + Spacing.md }]}>
        <View style={styles.pill}>
          <TouchableOpacity style={styles.plusButton} onPress={onManual} activeOpacity={0.7}>
            <Ionicons name="add" size={22} color={Colors.textSecondary} />
          </TouchableOpacity>

          <TextInput
            style={styles.input}
            value={text}
            onChangeText={handleTextChange}
            selection={selection}
            onSelectionChange={(e) => {
              const { start } = e.nativeEvent.selection;
              setCursor(start);
              setSelection(undefined);
            }}
            placeholder={placeholder}
            placeholderTextColor={Colors.textTertiary}
            multiline
          />

          {hasContent ? (
            <TouchableOpacity
              style={[styles.iconButton, styles.sendButton]}
              onPress={handleSend}
              disabled={sending}
              activeOpacity={0.85}
            >
              {sending ? (
                <ActivityIndicator size="small" color={Colors.white} />
              ) : (
                <Ionicons name="arrow-up" size={18} color={Colors.white} />
              )}
            </TouchableOpacity>
          ) : (
            <TouchableOpacity style={styles.iconButton} onPress={onVoice} activeOpacity={0.7}>
              <Ionicons name="mic-outline" size={20} color={Colors.textSecondary} />
            </TouchableOpacity>
          )}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.xs,
    paddingLeft: Spacing.xs,
    paddingRight: Spacing.xs,
    paddingVertical: Spacing.xs,
    backgroundColor: Colors.surfaceElevated,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.xl,
  },
  plusButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendButton: {
    backgroundColor: Colors.accent,
  },
  input: {
    flex: 1,
    ...Typography.bodySmall,
    color: Colors.textPrimary,
    maxHeight: 120,
    paddingTop: Platform.OS === 'ios' ? 7 : 4,
    paddingBottom: Platform.OS === 'ios' ? 7 : 4,
    paddingHorizontal: Spacing.xs,
  },
  suggestionCard: {
    backgroundColor: Colors.white,
    borderTopWidth: 1,
    borderTopColor: Colors.borderLight,
    paddingVertical: Spacing.xs,
    ...{
      shadowColor: '#1A1916',
      shadowOffset: { width: 0, height: -2 },
      shadowOpacity: 0.06,
      shadowRadius: 8,
      elevation: 4,
    },
  },
  suggestionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
  },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    ...Typography.labelSmall,
    color: Colors.white,
    fontSize: 9,
  },
  suggestionName: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  suggestionMeta: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    flexShrink: 1,
  },
  commandSlug: {
    ...Typography.bodyMedium,
    color: Colors.textSecondary,
  },
  emptyHint: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    fontStyle: 'italic',
  },
});
