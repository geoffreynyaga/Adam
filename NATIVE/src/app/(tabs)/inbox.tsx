import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import { INBOX_ITEMS, InboxGroup, InboxItem } from '@/data/mock';
import React, { useState } from 'react';
import {
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';

import { AnimatedEntrance } from '@/components/ui/AnimatedEntrance';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { Input } from '@/components/ui/Input';
import { SafeAreaView } from 'react-native-safe-area-context';

const GROUP_META: Record<InboxGroup, { label: string; description: string; color: string }> = {
  needs_attention: {
    label: 'NEEDS ATTENTION',
    description: 'These need your focus soon.',
    color: Colors.error,
  },
  follow_up: {
    label: 'FOLLOW UP',
    description: 'Waiting on you or someone else.',
    color: Colors.warning,
  },
  review_later: {
    label: 'REVIEW LATER',
    description: 'No rush, but don\'t forget.',
    color: Colors.info,
  },
};

const INBOX_TYPE_ICONS: Record<InboxItem['type'], keyof typeof Ionicons.glyphMap> = {
  note: 'document-text-outline',
  follow_up: 'arrow-undo-outline',
  reminder: 'alarm-outline',
  link: 'link-outline',
  action: 'checkmark-circle-outline',
};

function InboxCard({
  item,
  onPress,
}: {
  item: InboxItem;
  onPress: () => void;
}) {
  return (
    <TouchableOpacity
      style={styles.itemCard}
      onPress={onPress}
      activeOpacity={0.85}
    >
      <View style={styles.itemIcon}>
        <Ionicons
          name={INBOX_TYPE_ICONS[item.type]}
          color={Colors.textSecondary}
          size={18}
        />
      </View>
      <View style={styles.itemContent}>
        <Text style={styles.itemTitle}>{item.title}</Text>
        {item.body && (
          <Text style={styles.itemBody} numberOfLines={2}>
            {item.body}
          </Text>
        )}
        <Text style={styles.itemDate}>{item.createdAt}</Text>
      </View>
      <Ionicons name="arrow-forward" color={Colors.textTertiary} size={16} />
    </TouchableOpacity>
  );
}

export default function InboxScreen() {
  const [captureSheet, setCaptureSheet] = useState(false);
  const [detailItem, setDetailItem] = useState<InboxItem | null>(null);
  const [dismissed, setDismissed] = useState<string[]>([]);

  const visibleItems = INBOX_ITEMS.filter((i) => !dismissed.includes(i.id));
  const groups: InboxGroup[] = ['needs_attention', 'follow_up', 'review_later'];

  const totalCount = visibleItems.length;

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <AnimatedEntrance delay={0}>
          <View style={styles.header}>
            <View>
              <Text style={styles.screenTitle}>Inbox</Text>
              <Text style={styles.screenSub}>
                {totalCount} item{totalCount !== 1 ? 's' : ''} to review
              </Text>
            </View>
          </View>
        </AnimatedEntrance>

        {/* Groups */}
        {groups.map((group, gi) => {
          const items = visibleItems.filter((i) => i.group === group);
          if (items.length === 0) return null;
          const meta = GROUP_META[group];

          return (
            <AnimatedEntrance key={group} delay={gi * 80}>
              <View style={styles.groupSection}>
                <View style={styles.groupHeaderRow}>
                  <View style={[styles.groupDot, { backgroundColor: meta.color }]} />
                  <View style={styles.groupHeaderText}>
                    <Text style={styles.groupLabel}>{meta.label}</Text>
                    <Text style={styles.groupDesc}>{meta.description}</Text>
                  </View>
                  <Text style={styles.groupCount}>{items.length}</Text>
                </View>

                {items.map((item) => (
                  <InboxCard
                    key={item.id}
                    item={item}
                    onPress={() => setDetailItem(item)}
                  />
                ))}
              </View>
            </AnimatedEntrance>
          );
        })}

        {totalCount === 0 && (
          <AnimatedEntrance delay={100}>
            <EmptyState
              title="All clear"
              body="Your inbox is empty. Capture anything that needs your attention."
              actionLabel="Capture something"
              onAction={() => setCaptureSheet(true)}
            />
          </AnimatedEntrance>
        )}

        {/* Quick capture hint */}
        {totalCount > 0 && (
          <AnimatedEntrance delay={300}>
            <View style={styles.captureHint}>
              <Text style={styles.captureHintText}>
                Tap + to capture anything — notes, links, tasks, reminders.
              </Text>
            </View>
          </AnimatedEntrance>
        )}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* Capture Sheet */}
      <BottomSheet
        visible={captureSheet}
        onClose={() => setCaptureSheet(false)}
        title="Capture"
      >
        <View style={styles.sheetContent}>
          <Text style={styles.sheetNote}>
            Toss it in and sort it later. No pressure right now.
          </Text>
          <Input
            label="What's on your mind?"
            placeholder="Idea, task, reminder, link..."
            multiline
            numberOfLines={4}
            style={{ minHeight: 100, textAlignVertical: 'top' }}
          />
          <Button
            label="Capture"
            onPress={() => setCaptureSheet(false)}
            fullWidth
            style={{ marginTop: Spacing.xl }}
          />
        </View>
      </BottomSheet>

      {/* Item Detail Sheet */}
      {detailItem && (
        <BottomSheet
          visible={!!detailItem}
          onClose={() => setDetailItem(null)}
          title="Inbox Item"
        >
          <View style={styles.sheetContent}>
            <View style={styles.detailIconRow}>
              <View style={styles.detailIconBig}>
                <Ionicons
                  name={INBOX_TYPE_ICONS[detailItem.type]}
                  color={Colors.textSecondary}
                  size={28}
                />
              </View>
            </View>
            <Text style={styles.detailTitle}>{detailItem.title}</Text>
            {detailItem.body && (
              <Text style={styles.detailBody}>{detailItem.body}</Text>
            )}
            <View style={styles.detailMeta}>
              <Text style={styles.detailMetaLabel}>Added</Text>
              <Text style={styles.detailMetaValue}>{detailItem.createdAt}</Text>
            </View>
            <View style={styles.detailActions}>
              <Button
                label="Convert to Task"
                onPress={() => setDetailItem(null)}
                fullWidth
                style={{ marginBottom: Spacing.md }}
              />
              <Button
                label="Mark as Done"
                variant="secondary"
                onPress={() => {
                  setDismissed((prev) => [...prev, detailItem.id]);
                  setDetailItem(null);
                }}
                fullWidth
                style={{ marginBottom: Spacing.md }}
              />
              <Button
                label="Archive"
                variant="ghost"
                onPress={() => {
                  setDismissed((prev) => [...prev, detailItem.id]);
                  setDetailItem(null);
                }}
                fullWidth
                icon={<Ionicons name="archive-outline" color={Colors.textSecondary} size={14} />}
              />
            </View>
          </View>
        </BottomSheet>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.surface },
  scroll: { flex: 1 },
  content: { paddingHorizontal: Spacing.screen, paddingTop: Spacing.lg },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.xxl,
  },
  screenTitle: { ...Typography.h1, color: Colors.textPrimary },
  screenSub: { ...Typography.body, color: Colors.textTertiary, marginTop: 4 },
  groupSection: { marginBottom: Spacing.xxxl },
  groupHeaderRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  groupDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginTop: 5,
  },
  groupHeaderText: { flex: 1 },
  groupLabel: { ...Typography.labelCaps, color: Colors.textTertiary },
  groupDesc: { ...Typography.bodySmall, color: Colors.textTertiary, marginTop: 2 },
  groupCount: {
    ...Typography.bodyMedium,
    color: Colors.textTertiary,
  },

  itemCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.white,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    gap: Spacing.md,
    ...Shadows.sm,
  },
  itemIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  itemContent: { flex: 1 },
  itemTitle: { ...Typography.bodyMedium, color: Colors.textPrimary, marginBottom: 3 },
  itemBody: { ...Typography.bodySmall, color: Colors.textSecondary, marginBottom: 4 },
  itemDate: { ...Typography.label, color: Colors.textTertiary },

  captureHint: {
    backgroundColor: Colors.surfaceElevated,
    borderRadius: Radius.lg,
    padding: Spacing.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
  },
  captureHintText: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    textAlign: 'center',
  },

  sheetContent: { paddingHorizontal: Spacing.xl },
  sheetNote: {
    ...Typography.body,
    color: Colors.textTertiary,
    marginBottom: Spacing.xl,
    textAlign: 'center',
    fontStyle: 'italic',
  },
  detailIconRow: { alignItems: 'center', marginBottom: Spacing.lg },
  detailIconBig: {
    width: 64, height: 64,
    borderRadius: 32,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  detailTitle: { ...Typography.h3, color: Colors.textPrimary, marginBottom: Spacing.sm },
  detailBody: { ...Typography.body, color: Colors.textSecondary, marginBottom: Spacing.lg },
  detailMeta: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: Colors.borderLight,
    marginBottom: Spacing.lg,
  },
  detailMetaLabel: { ...Typography.label, color: Colors.textTertiary },
  detailMetaValue: { ...Typography.bodySmallMedium, color: Colors.textPrimary },
  detailActions: { gap: 0 },
});
