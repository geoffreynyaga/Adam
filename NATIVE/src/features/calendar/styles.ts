import { StyleSheet } from 'react-native';

import { Colors, Radius, Shadows, Spacing, Typography } from '@/constants/theme';

/**
 * Shared styles for the native calendar feature.
 */
export const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.surface },
  container: { flex: 1 },
  scroll: { flex: 1 },
  scrollContent: { paddingHorizontal: Spacing.screen, paddingTop: Spacing.lg },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.screen,
    paddingTop: Spacing.lg,
    marginBottom: Spacing.lg,
    gap: Spacing.md,
  },
  screenTitle: { ...Typography.h1, color: Colors.textPrimary },
  screenSub: { ...Typography.body, color: Colors.textTertiary, marginTop: 4 },
  calendarButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.accentLight,
    backgroundColor: Colors.accentMuted,
  },
  calendarButtonText: {
    ...Typography.bodySmallMedium,
    color: Colors.accent,
  },
  viewToggle: {
    marginHorizontal: Spacing.screen,
    marginBottom: Spacing.lg,
  },

  miniCalendar: {
    marginHorizontal: Spacing.screen,
    backgroundColor: Colors.white,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.lg,
    marginBottom: Spacing.lg,
    ...Shadows.sm,
  },
  calNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  calNavLabel: { ...Typography.h4, color: Colors.textPrimary },
  calGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  calDayLabel: {
    width: '14.28%',
    textAlign: 'center',
    ...Typography.labelSmall,
    color: Colors.textTertiary,
    paddingBottom: Spacing.sm,
  },
  calCell: {
    width: '14.28%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    gap: 2,
  },
  calCellSelected: {
    backgroundColor: Colors.accent,
  },
  calCellText: {
    ...Typography.bodySmall,
    color: Colors.textPrimary,
  },
  calCellTextSelected: {
    color: Colors.white,
    fontFamily: 'Inter-SemiBold',
  },
  calDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.accent,
  },
  calDotSelected: {
    backgroundColor: Colors.white,
  },

  statusBar: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.md,
  },
  statusLabel: {
    flex: 1,
    ...Typography.bodySmall,
    color: Colors.textSecondary,
  },
  statusValue: {
    ...Typography.label,
    color: Colors.accent,
  },

  emptyStateCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    padding: Spacing.xl,
    alignItems: 'center',
    marginBottom: Spacing.lg,
    ...Shadows.sm,
  },
  emptyStateTitle: {
    ...Typography.h4,
    color: Colors.textPrimary,
    marginTop: Spacing.md,
    marginBottom: Spacing.xs,
  },
  emptyStateText: {
    ...Typography.body,
    color: Colors.textSecondary,
    textAlign: 'center',
  },
  emptyStateButton: {
    marginTop: Spacing.lg,
  },

  agendaDateGroup: {
    marginBottom: Spacing.xxl,
  },
  agendaDateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    marginBottom: Spacing.md,
  },
  agendaDateNum: {
    ...Typography.h1,
    color: Colors.textPrimary,
  },
  agendaDateNumToday: {
    color: Colors.accent,
  },
  agendaWeekday: {
    ...Typography.bodyMedium,
    color: Colors.textSecondary,
  },
  agendaMonthYear: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  agendaEventList: {
    gap: Spacing.md,
  },

  eventCard: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    ...Shadows.sm,
  },
  eventCardNoted: {
    backgroundColor: Colors.successLight,
    borderColor: '#BBF7D0',
  },
  eventBody: {
    padding: Spacing.lg,
  },
  eventBodyNoted: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.lg,
  },
  eventHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  eventTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    flex: 1,
  },
  eventAccentDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  eventTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
    flex: 1,
  },
  eventTitleNoted: {
    color: Colors.textSecondary,
  },
  eventTypeBadge: {
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 4,
  },
  eventTypeText: {
    ...Typography.labelSmall,
    textTransform: 'capitalize',
  },
  eventNotedBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    backgroundColor: '#DCFCE7',
  },
  eventNotedBadgeText: {
    ...Typography.labelSmall,
    color: Colors.success,
  },
  eventTime: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
  },
  eventTimeNoted: {
    ...Typography.labelSmall,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  eventLocation: {
    ...Typography.bodySmall,
    color: Colors.textSecondary,
    marginTop: 4,
  },
  eventNote: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 4,
    fontStyle: 'italic',
  },

  dayNav: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.lg,
  },
  dayNavLabel: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },

  timeSlot: {
    flexDirection: 'row',
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  timeLabel: {
    width: 56,
    ...Typography.bodySmall,
    color: Colors.textTertiary,
  },
  timeSlotContent: {
    flex: 1,
    gap: Spacing.sm,
  },
  timeSlotLine: {
    height: 1,
    backgroundColor: Colors.borderLight,
  },
  timeBlock: {
    borderRadius: Radius.lg,
    padding: Spacing.md,
  },
  timeBlockTitle: {
    ...Typography.bodyMedium,
  },
  timeBlockTime: {
    ...Typography.bodySmall,
    marginTop: 4,
  },

  weekStrip: {
    marginBottom: Spacing.lg,
  },
  weekStripContent: {
    gap: Spacing.sm,
  },
  weekCell: {
    width: 72,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    paddingVertical: Spacing.md,
    alignItems: 'center',
    gap: 4,
  },
  weekCellSelected: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  weekCellDay: {
    ...Typography.labelSmall,
    color: Colors.textTertiary,
  },
  weekCellDaySelected: {
    color: Colors.white,
  },
  weekCellNum: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  weekCellNumSelected: {
    color: Colors.white,
  },

  emptyDay: {
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.white,
    padding: Spacing.xl,
    alignItems: 'center',
  },
  emptyDayText: {
    ...Typography.h4,
    color: Colors.textPrimary,
  },
  emptyDaySub: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginTop: Spacing.sm,
    textAlign: 'center',
  },

  sheetContent: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.xl,
  },
  sheetDescription: {
    ...Typography.body,
    color: Colors.textSecondary,
    marginBottom: Spacing.lg,
  },
  notesInput: {
    minHeight: 160,
  },
  optionLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
    marginTop: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  optionGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  optionChip: {
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  optionChipActive: {
    borderColor: Colors.accentLight,
    backgroundColor: Colors.accentMuted,
  },
  optionChipText: {
    ...Typography.bodySmallMedium,
    color: Colors.textSecondary,
  },
  optionChipTextActive: {
    color: Colors.accent,
  },
  calendarRow: {
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    marginBottom: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  calendarRowSelected: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentMuted,
  },
  calendarRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    flex: 1,
  },
  calendarSwatch: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  calendarRowText: {
    flex: 1,
  },
  calendarRowTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  calendarRowMeta: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 2,
  },
  saveButton: {
    marginTop: Spacing.md,
  },
  toggleRow: {
    marginTop: Spacing.xl,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    backgroundColor: Colors.white,
    padding: Spacing.lg,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.md,
  },
  toggleTitle: {
    ...Typography.bodyMedium,
    color: Colors.textPrimary,
  },
  toggleHint: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 4,
    maxWidth: 240,
  },
  notesError: {
    ...Typography.bodySmall,
    color: Colors.error,
    marginTop: Spacing.md,
  },

  detailColorBar: {
    height: 4,
    borderRadius: Radius.full,
    marginBottom: Spacing.lg,
  },
  detailTitle: { ...Typography.h3, color: Colors.textPrimary, marginBottom: Spacing.sm },
  detailTime: { ...Typography.body, color: Colors.textSecondary, marginBottom: Spacing.sm },
  detailLocation: { ...Typography.body, color: Colors.textSecondary, marginBottom: Spacing.sm },
  detailNote: { ...Typography.body, color: Colors.textTertiary, fontStyle: 'italic' },
  detailPath: {
    ...Typography.bodySmall,
    color: Colors.textTertiary,
    marginTop: 4,
  },
  attendeeBlock: {
    marginTop: Spacing.lg,
  },
  attendeeLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
    marginBottom: Spacing.xs,
  },
  attendeeText: {
    ...Typography.body,
    color: Colors.textPrimary,
  },
});
