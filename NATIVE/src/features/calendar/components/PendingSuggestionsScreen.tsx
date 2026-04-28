import { Ionicons } from '@expo/vector-icons';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  ApproveSuggestionAPI,
  DismissSuggestionAPI,
  GetAllPendingSuggestionsAPI,
  type MeetingSuggestion,
} from '@/api/calendar';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';

export function PendingSuggestionsScreen({ onBack }: { onBack: () => void }) {
  const [suggestions, setSuggestions] = useState<MeetingSuggestion[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [acting, setActing] = useState<number | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await GetAllPendingSuggestionsAPI();
      setSuggestions(data);
    } catch {
      // keep whatever was there
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  async function handleApprove(s: MeetingSuggestion) {
    if (acting !== null) return;
    setActing(s.id);
    try {
      const updated = await ApproveSuggestionAPI(s.id);
      setSuggestions((prev) => prev.filter((x) => x.id !== updated.id));
    } finally {
      setActing(null);
    }
  }

  async function handleDismiss(s: MeetingSuggestion) {
    if (acting !== null) return;
    setActing(s.id);
    try {
      const updated = await DismissSuggestionAPI(s.id);
      setSuggestions((prev) => prev.filter((x) => x.id !== updated.id));
    } finally {
      setActing(null);
    }
  }

  const grouped = suggestions.reduce<Record<string, MeetingSuggestion[]>>((acc, s) => {
    const key = `${s.meeting_date} ${s.meeting_title}`;
    if (!acc[key]) acc[key] = [];
    acc[key].push(s);
    return acc;
  }, {});

  return (
    <SafeAreaView style={s.safe} edges={['top']}>
      <View style={s.header}>
        <TouchableOpacity onPress={onBack} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} activeOpacity={0.7}>
          <Ionicons name="arrow-back" size={22} color={Colors.textPrimary} />
        </TouchableOpacity>
        <Text style={s.title}>Pending action items</Text>
        <View style={{ width: 22 }} />
      </View>

      {loading ? (
        <View style={s.center}>
          <ActivityIndicator color={Colors.accent} />
        </View>
      ) : (
        <ScrollView
          style={s.scroll}
          contentContainerStyle={s.scrollContent}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                load();
              }}
              tintColor={Colors.accent}
            />
          }
        >
          {Object.keys(grouped).length === 0 ? (
            <View style={s.empty}>
              <Ionicons name="checkmark-done-outline" size={32} color={Colors.textTertiary} style={{ marginBottom: Spacing.md }} />
              <Text style={s.emptyTitle}>All clear</Text>
              <Text style={s.emptyText}>No pending action items across your meetings.</Text>
            </View>
          ) : (
            Object.entries(grouped).map(([groupKey, items]) => (
              <View key={groupKey} style={s.group}>
                <Text style={s.groupLabel}>{groupKey}</Text>
                {items.map((item) => (
                  <View key={item.id} style={s.card}>
                    <Text style={s.cardTitle}>{item.title}</Text>
                    {item.description ? <Text style={s.cardDesc}>{item.description}</Text> : null}
                    <View style={s.actions}>
                      <TouchableOpacity
                        style={[s.btn, s.approveBtn]}
                        onPress={() => handleApprove(item)}
                        disabled={acting !== null}
                        activeOpacity={0.8}
                      >
                        {acting === item.id ? (
                          <ActivityIndicator size="small" color={Colors.success} />
                        ) : (
                          <>
                            <Ionicons name="checkmark" size={14} color={Colors.success} />
                            <Text style={[s.btnText, { color: Colors.success }]}>Add task</Text>
                          </>
                        )}
                      </TouchableOpacity>
                      <TouchableOpacity
                        style={[s.btn, s.dismissBtn]}
                        onPress={() => handleDismiss(item)}
                        disabled={acting !== null}
                        activeOpacity={0.8}
                      >
                        <Ionicons name="close" size={14} color={Colors.textTertiary} />
                        <Text style={[s.btnText, { color: Colors.textTertiary }]}>Dismiss</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ))}
              </View>
            ))
          )}
          <View style={{ height: 40 }} />
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  title: {
    ...Typography.h4,
    color: Colors.textPrimary,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: Spacing.xl,
  },
  empty: {
    alignItems: 'center',
    paddingTop: Spacing.xl * 3,
  },
  emptyTitle: {
    ...Typography.bodySmallMedium,
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  emptyText: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    textAlign: 'center',
  },
  group: {
    marginBottom: Spacing.xl,
  },
  groupLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
    marginBottom: Spacing.md,
  },
  card: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    padding: Spacing.md,
    marginBottom: Spacing.sm,
  },
  cardTitle: {
    ...Typography.bodySmallMedium,
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  cardDesc: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
    marginBottom: Spacing.sm,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
    borderRadius: Radius.full,
    borderWidth: 1,
    minWidth: 80,
    justifyContent: 'center',
  },
  approveBtn: {
    borderColor: Colors.success,
    backgroundColor: Colors.successLight,
  },
  dismissBtn: {
    borderColor: Colors.border,
    backgroundColor: Colors.white,
  },
  btnText: {
    ...Typography.labelSmall,
  },
});
