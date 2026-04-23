import { Ionicons } from '@expo/vector-icons';
import { Colors, Radius, Shadows, Spacing, Typography } from '@/constants/theme';
import {
  ENVELOPE_CATEGORIES,
  EnvelopeCategory,
  FINANCE_SUMMARY,
  TRANSACTIONS,
  Transaction,
} from '@/data/mock';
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
import { Card } from '@/components/ui/Card';
import { Input } from '@/components/ui/Input';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

function TransactionRow({ tx, last }: { tx: Transaction; last?: boolean }) {
  const isIncome = tx.type === 'income';
  return (
    <View style={[styles.txRow, !last && styles.txRowBorder]}>
      <View style={[styles.txIcon, isIncome ? styles.txIconIncome : styles.txIconExpense]}>
        <Ionicons
          name={isIncome ? 'arrow-down-circle-outline' : 'arrow-up-circle-outline'}
          color={isIncome ? Colors.success : Colors.textSecondary}
          size={18}
        />
      </View>
      <View style={styles.txInfo}>
        <Text style={styles.txTitle}>{tx.title}</Text>
        <Text style={styles.txMeta}>
          {tx.category} · {tx.date.slice(5).replace('-', '/')}
        </Text>
      </View>
      <Text style={[styles.txAmount, { color: isIncome ? Colors.success : Colors.textPrimary }]}>
        {isIncome ? '+' : '-'}${tx.amount.toFixed(2)}
      </Text>
    </View>
  );
}

function EnvelopeRow({ cat, last }: { cat: EnvelopeCategory; last?: boolean }) {
  const pct = cat.spent / cat.budgeted;
  const overBudget = pct > 1;
  const nearBudget = pct > 0.8 && !overBudget;
  const barColor = overBudget ? Colors.error : nearBudget ? Colors.warning : cat.color;

  return (
    <View style={[styles.envRow, !last && styles.txRowBorder]}>
      <View style={styles.envLeft}>
        <View style={[styles.envDot, { backgroundColor: cat.color }]} />
        <View style={styles.envInfo}>
          <View style={styles.envNameRow}>
            <Text style={styles.envName}>{cat.name}</Text>
            {(overBudget || cat.underPressure) && (
              <Ionicons name="warning-outline" color={Colors.warning} size={12} />
            )}
          </View>
          <ProgressBar
            progress={Math.min(pct, 1)}
            color={barColor}
            height={4}
            style={{ marginTop: 6 }}
          />
        </View>
      </View>
      <View style={styles.envRight}>
        <Text style={[styles.envSpent, overBudget && { color: Colors.error }]}>
          ${cat.spent.toFixed(0)}
        </Text>
        <Text style={styles.envBudget}>/${cat.budgeted}</Text>
      </View>
    </View>
  );
}

export default function FinanceScreen() {
  const insets = useSafeAreaInsets();
  const [addSheet, setAddSheet] = useState(false);
  const [txType, setTxType] = useState<'expense' | 'income'>('expense');
  const [filterType, setFilterType] = useState('all');

  const filteredTx =
    filterType === 'all'
      ? TRANSACTIONS
      : TRANSACTIONS.filter((t) => t.type === filterType);

  const pressureCategories = ENVELOPE_CATEGORIES.filter(
    (c) => c.spent / c.budgeted > 0.8 || c.underPressure
  );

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
              <Text style={styles.screenTitle}>Finance</Text>
              <Text style={styles.screenSub}>April 2026</Text>
            </View>
          </View>
        </AnimatedEntrance>

        {/* Runway Hero */}
        <AnimatedEntrance delay={80}>
          <Card style={styles.runwayCard} elevated>
            <Text style={styles.runwayHeroLabel}>Runway</Text>
            <View style={styles.runwayHeroRow}>
              <Text style={styles.runwayHeroNum}>{FINANCE_SUMMARY.runway}</Text>
              <Text style={styles.runwayHeroUnit}>months</Text>
            </View>
            <Text style={styles.runwayHeroSub}>
              At your current burn rate of ${FINANCE_SUMMARY.monthlyBurn.toLocaleString()}/mo
            </Text>
            <View style={styles.runwayDivider} />
            <View style={styles.runwayStats}>
              <View style={styles.runwayStat}>
                <Text style={styles.runwayStatLabel}>Balance</Text>
                <Text style={styles.runwayStatValue}>
                  ${FINANCE_SUMMARY.balance.toLocaleString()}
                </Text>
              </View>
              <View style={styles.runwayStatDivider} />
              <View style={styles.runwayStat}>
                <Text style={styles.runwayStatLabel}>Income</Text>
                <Text style={[styles.runwayStatValue, { color: Colors.success }]}>
                  +${FINANCE_SUMMARY.monthlyIncome.toLocaleString()}
                </Text>
              </View>
              <View style={styles.runwayStatDivider} />
              <View style={styles.runwayStat}>
                <Text style={styles.runwayStatLabel}>Savings rate</Text>
                <Text style={styles.runwayStatValue}>
                  {(FINANCE_SUMMARY.savingsRate * 100).toFixed(0)}%
                </Text>
              </View>
            </View>
          </Card>
        </AnimatedEntrance>

        {/* Watchlist */}
        {pressureCategories.length > 0 && (
          <AnimatedEntrance delay={140}>
            <Card style={styles.section}>
              <SectionHeader title="UNDER PRESSURE" />
              <View style={styles.watchlistRow}>
                {pressureCategories.map((cat) => {
                  const pct = cat.spent / cat.budgeted;
                  return (
                    <View key={cat.id} style={styles.watchChip}>
                      <View style={[styles.watchChipDot, { backgroundColor: cat.color }]} />
                      <View>
                        <Text style={styles.watchChipName}>{cat.name}</Text>
                        <Text style={styles.watchChipPct}>
                          {Math.round(pct * 100)}% used
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </Card>
          </AnimatedEntrance>
        )}

        {/* Envelopes */}
        <AnimatedEntrance delay={200}>
          <Card style={styles.section}>
            <SectionHeader title="BUDGETS" actionLabel="Manage" onAction={() => {}} />
            {ENVELOPE_CATEGORIES.map((cat, i) => (
              <EnvelopeRow
                key={cat.id}
                cat={cat}
                last={i === ENVELOPE_CATEGORIES.length - 1}
              />
            ))}
          </Card>
        </AnimatedEntrance>

        {/* Transactions */}
        <AnimatedEntrance delay={260}>
          <Card style={styles.section}>
            <SectionHeader title="TRANSACTIONS" actionLabel="See all" onAction={() => {}} />
            <SegmentedControl
              segments={[
                { key: 'all', label: 'All' },
                { key: 'expense', label: 'Expenses' },
                { key: 'income', label: 'Income' },
              ]}
              selectedKey={filterType}
              onChange={setFilterType}
              style={{ marginBottom: Spacing.lg }}
            />
            {filteredTx.slice(0, 6).map((tx, i) => (
              <TransactionRow
                key={tx.id}
                tx={tx}
                last={i === Math.min(filteredTx.length, 6) - 1}
              />
            ))}
          </Card>
        </AnimatedEntrance>

        <View style={{ height: 100 }} />
      </ScrollView>

      <TouchableOpacity
        style={[styles.floatingAddBtn, { bottom: insets.bottom + Spacing.xl }]}
        onPress={() => setAddSheet(true)}
        activeOpacity={0.9}
      >
        <Ionicons name="add" color={Colors.white} size={24} />
      </TouchableOpacity>

      {/* Add Transaction Sheet */}
      <BottomSheet
        visible={addSheet}
        onClose={() => setAddSheet(false)}
        title="Add Transaction"
      >
        <View style={styles.sheetContent}>
          <SegmentedControl
            segments={[
              { key: 'expense', label: 'Expense' },
              { key: 'income', label: 'Income' },
            ]}
            selectedKey={txType}
            onChange={(k) => setTxType(k as 'expense' | 'income')}
            style={{ marginBottom: Spacing.xl }}
          />
          <Input
            label="Amount"
            prefix="$"
            keyboardType="decimal-pad"
            placeholder="0.00"
          />
          <Input
            label="Description"
            placeholder="What was it?"
            containerStyle={{ marginTop: Spacing.lg }}
          />
          <Input
            label="Category"
            placeholder="Choose a category"
            containerStyle={{ marginTop: Spacing.lg }}
          />
          <Input
            label="Note"
            placeholder="Optional note"
            containerStyle={{ marginTop: Spacing.lg }}
          />
          <Button
            label={txType === 'expense' ? 'Add Expense' : 'Add Income'}
            onPress={() => setAddSheet(false)}
            fullWidth
            style={{ marginTop: Spacing.xl }}
          />
        </View>
      </BottomSheet>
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
  // Runway Hero
  runwayCard: {
    marginBottom: Spacing.lg,
    padding: Spacing.xl,
    backgroundColor: Colors.textPrimary,
    borderColor: Colors.textPrimary,
  },
  runwayHeroLabel: {
    ...Typography.labelCaps,
    color: 'rgba(255,255,255,0.5)',
    marginBottom: Spacing.sm,
  },
  runwayHeroRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.sm,
    marginBottom: Spacing.xs,
  },
  runwayHeroNum: {
    fontFamily: 'Inter-Bold',
    fontSize: 64,
    lineHeight: 72,
    color: Colors.white,
    letterSpacing: -3,
  },
  runwayHeroUnit: {
    ...Typography.h3,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 12,
  },
  runwayHeroSub: {
    ...Typography.body,
    color: 'rgba(255,255,255,0.45)',
    marginBottom: Spacing.xl,
  },
  runwayDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginBottom: Spacing.xl,
  },
  runwayStats: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  runwayStat: { flex: 1, alignItems: 'center' },
  runwayStatLabel: {
    ...Typography.label,
    color: 'rgba(255,255,255,0.45)',
    marginBottom: 4,
    textAlign: 'center',
  },
  runwayStatValue: {
    ...Typography.bodyMedium,
    color: Colors.white,
    textAlign: 'center',
  },
  runwayStatDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },

  section: { marginBottom: Spacing.lg, padding: Spacing.xl },

  // Watchlist
  watchlistRow: {
    flexDirection: 'row',
    gap: Spacing.md,
    flexWrap: 'wrap',
  },
  watchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.warningLight,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  watchChipName: {
    ...Typography.bodySmallMedium,
    color: Colors.textPrimary,
  },
  watchChipPct: {
    ...Typography.labelSmall,
    color: Colors.textTertiary,
  },

  // Envelope
  envRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  envLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  envDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  envInfo: { flex: 1 },
  envNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  envName: { ...Typography.bodyMedium, color: Colors.textPrimary },
  envRight: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 1,
  },
  envSpent: { ...Typography.bodySmallMedium, color: Colors.textPrimary },
  envBudget: { ...Typography.label, color: Colors.textTertiary },

  // Transactions
  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
  },
  txRowBorder: {
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  txIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txIconIncome: {
    backgroundColor: Colors.successLight,
  },
  txIconExpense: {
    backgroundColor: Colors.surfaceElevated,
  },
  txInfo: { flex: 1 },
  txTitle: { ...Typography.bodyMedium, color: Colors.textPrimary },
  txMeta: { ...Typography.bodySmall, color: Colors.textTertiary, marginTop: 2 },
  txAmount: { ...Typography.bodyMedium, color: Colors.textPrimary },
  watchChipDot: {
    width: 10,
    height: 10,
    borderRadius: 999,
  },
  floatingAddBtn: {
    position: 'absolute',
    right: Spacing.xl,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.accent,
  },

  sheetContent: { paddingHorizontal: Spacing.xl },
});
