import { Ionicons } from '@expo/vector-icons';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import {
  BatchFinanceCaptureAPI,
  Envelope,
  GetCurrentCycleAPI,
  GetRunwayAPI,
  GetTransactionsAPI,
  Transaction,
} from '@/api/finance';
import { GetContactsAPI } from '@/api/people';
import { buildEnvelopeCommands, buildMentionOptions } from '@/lib/captureSources';
import { TransactionFormSheet } from '@/components/finance/TransactionFormSheet';
import { CaptureBar } from '@/components/capture/CaptureBar';
import { AnimatedEntrance } from '@/components/ui/AnimatedEntrance';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import { normalizeFinanceCaptureText } from '@/features/finance/normalize-finance-capture-text';
import { useVoiceContext } from '@/features/voice/VoiceContext';

// ─── Helpers ──────────────────────────────────────────────────────────────────

const ENVELOPE_COLORS = [
  '#4F46E5', '#0891B2', '#059669', '#D97706',
  '#DC2626', '#7C3AED', '#DB2777', '#0D9488',
];

function envColor(index: number): string {
  return ENVELOPE_COLORS[index % ENVELOPE_COLORS.length];
}

function fmtDate(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short' }).format(new Date(iso));
}

function fmtMonth(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric' }).format(new Date(iso));
}

function kes(amount: string | number): string {
  const n = typeof amount === 'string' ? parseFloat(amount) : amount;
  return `Ksh ${Math.round(n).toLocaleString()}`;
}

// ─── Sub-components ───────────────────────────────────────────────────────────

function TransactionRow({ tx, last }: { tx: Transaction; last?: boolean }) {
  const isIncome = tx.direction === 'in';
  const label = tx.counterparty || tx.note || 'Transaction';
  const sub = tx.occurred_at ? fmtDate(tx.occurred_at) : '';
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
        <Text style={styles.txTitle} numberOfLines={1}>{label}</Text>
        <Text style={styles.txMeta}>{sub}{tx.note && tx.counterparty ? ` · ${tx.note}` : ''}</Text>
      </View>
      <Text style={[styles.txAmount, { color: isIncome ? Colors.success : Colors.textPrimary }]}>
        {isIncome ? '+' : '-'}{kes(tx.amount_kes)}
      </Text>
    </View>
  );
}

function EnvelopeRow({ env, index, last }: { env: Envelope; index: number; last?: boolean }) {
  const allocated = parseFloat(env.allocated_kes);
  const spent = parseFloat(env.spent_kes);
  const pct = allocated > 0 ? spent / allocated : 0;
  const overBudget = pct > 1;
  const nearBudget = pct > 0.8 && !overBudget;
  const color = envColor(index);
  const barColor = overBudget ? Colors.error : nearBudget ? Colors.warning : color;

  return (
    <View style={[styles.envRow, !last && styles.txRowBorder]}>
      <View style={styles.envLeft}>
        <View style={[styles.envDot, { backgroundColor: color }]} />
        <View style={styles.envInfo}>
          <View style={styles.envNameRow}>
            <Text style={styles.envName} numberOfLines={1}>{env.name}</Text>
            {(overBudget || env.telescoping_notice) && (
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
          {kes(env.spent_kes)}
        </Text>
        <Text style={styles.envBudget}>/{kes(env.allocated_kes)}</Text>
      </View>
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function FinanceScreen() {
  const queryClient = useQueryClient();
  const [addSheet, setAddSheet] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'out' | 'in'>('all');
  const { openFinanceVoice } = useVoiceContext();

  useFocusEffect(
    React.useCallback(() => {
      queryClient.refetchQueries({ queryKey: ['finance'], type: 'active' });
      queryClient.refetchQueries({ queryKey: ['contacts'], type: 'active' });
    }, [queryClient])
  );

  const { data: contacts = [] } = useQuery({ queryKey: ['contacts'], queryFn: GetContactsAPI });
  const mentions = useMemo(() => buildMentionOptions(contacts), [contacts]);

  const { data: snapshot, isLoading: snapshotLoading } = useQuery({
    queryKey: ['finance', 'runway'],
    queryFn: GetRunwayAPI,
  });

  const { data: cycle, isLoading: cycleLoading } = useQuery({
    queryKey: ['finance', 'cycle', 'current'],
    queryFn: GetCurrentCycleAPI,
  });

  const { data: transactions = [], isLoading: txLoading } = useQuery({
    queryKey: ['finance', 'transactions', cycle?.id],
    queryFn: () => GetTransactionsAPI(cycle!.id),
    enabled: !!cycle,
  });

  const isLoading = snapshotLoading || cycleLoading;

  const envelopes = cycle?.envelopes ?? [];
  const pressureEnvelopes = envelopes.filter(
    (e) => parseFloat(e.spent_kes) / parseFloat(e.allocated_kes) > 0.8,
  );

  const commands = useMemo(() => buildEnvelopeCommands(envelopes), [envelopes]);

  async function handleCapture(raw: string, jobContext: string | null) {
    await BatchFinanceCaptureAPI({
      raw,
      job_context: jobContext ?? undefined,
      cycle_id: cycle?.id,
      source: 'web',
    });
    queryClient.invalidateQueries({ queryKey: ['finance'] });
  }

  const filteredTx = filterType === 'all'
    ? transactions
    : transactions.filter((t) => t.direction === filterType);

  const runwayMonths = snapshot
    ? (parseFloat(snapshot.days_of_runway) / 30).toFixed(1)
    : '--';

  const monthlyBurn = snapshot
    ? Math.round((parseFloat(snapshot.rolling_3d_burn_kes) / 3) * 30)
    : 0;

  const balance = cycle && snapshot
    ? parseFloat(cycle.opening_balance_kes)
      + parseFloat(snapshot.total_income_received_kes)
      - parseFloat(snapshot.total_spent_kes)
    : 0;

  const monthlyIncome = cycle ? parseFloat(cycle.actual_income_kes) : 0;

  const savingsRate =
    monthlyIncome > 0
      ? ((monthlyIncome - (snapshot ? parseFloat(snapshot.total_spent_kes) : 0)) / monthlyIncome)
      : 0;

  const cycleMonth = cycle ? fmtMonth(cycle.cycle_start_date) : '';

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 84 : 0}
      >
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.content}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
        <AnimatedEntrance delay={0}>
          <View style={styles.header}>
            <View>
              <Text style={styles.screenTitle}>Finance</Text>
              {cycleMonth ? <Text style={styles.screenSub}>{cycleMonth}</Text> : null}
            </View>
          </View>
        </AnimatedEntrance>

        {isLoading && (
          <View style={styles.loadingRow}>
            <ActivityIndicator color={Colors.accent} />
          </View>
        )}

        {!isLoading && snapshot && (
          <AnimatedEntrance delay={80}>
            <Card style={styles.runwayCard} elevated>
              <Text style={styles.runwayHeroLabel}>Runway</Text>
              <View style={styles.runwayHeroRow}>
                <Text style={styles.runwayHeroNum}>{runwayMonths}</Text>
                <Text style={styles.runwayHeroUnit}>months</Text>
              </View>
              <Text style={styles.runwayHeroSub}>
                At your current burn rate of {kes(monthlyBurn)}/mo
              </Text>
              <View style={styles.runwayDivider} />
              <View style={styles.runwayStats}>
                <View style={styles.runwayStat}>
                  <Text style={styles.runwayStatLabel}>Balance</Text>
                  <Text style={styles.runwayStatValue}>{kes(balance)}</Text>
                </View>
                <View style={styles.runwayStatDivider} />
                <View style={styles.runwayStat}>
                  <Text style={styles.runwayStatLabel}>Income</Text>
                  <Text style={[styles.runwayStatValue, { color: Colors.success }]}>
                    +{kes(monthlyIncome)}
                  </Text>
                </View>
                <View style={styles.runwayStatDivider} />
                <View style={styles.runwayStat}>
                  <Text style={styles.runwayStatLabel}>Savings rate</Text>
                  <Text style={styles.runwayStatValue}>
                    {(savingsRate * 100).toFixed(0)}%
                  </Text>
                </View>
              </View>
            </Card>
          </AnimatedEntrance>
        )}

        {!isLoading && pressureEnvelopes.length > 0 && (
          <AnimatedEntrance delay={140}>
            <Card style={styles.section}>
              <SectionHeader title="UNDER PRESSURE" />
              <View style={styles.watchlistRow}>
                {pressureEnvelopes.map((env, i) => {
                  const pct = parseFloat(env.spent_kes) / parseFloat(env.allocated_kes);
                  return (
                    <View key={env.id} style={styles.watchChip}>
                      <View style={[styles.watchChipDot, { backgroundColor: envColor(i) }]} />
                      <View>
                        <Text style={styles.watchChipName}>{env.name}</Text>
                        <Text style={styles.watchChipPct}>{Math.round(pct * 100)}% used</Text>
                      </View>
                    </View>
                  );
                })}
              </View>
            </Card>
          </AnimatedEntrance>
        )}

        {!isLoading && envelopes.length > 0 && (
          <AnimatedEntrance delay={200}>
            <Card style={styles.section}>
              <SectionHeader title="BUDGETS" />
              {envelopes.map((env, i) => (
                <EnvelopeRow
                  key={env.id}
                  env={env}
                  index={i}
                  last={i === envelopes.length - 1}
                />
              ))}
            </Card>
          </AnimatedEntrance>
        )}

        {!isLoading && (
          <AnimatedEntrance delay={260}>
            <Card style={styles.section}>
              <SectionHeader title="TRANSACTIONS" />
              <SegmentedControl
                segments={[
                  { key: 'all', label: 'All' },
                  { key: 'out', label: 'Expenses' },
                  { key: 'in', label: 'Income' },
                ]}
                selectedKey={filterType}
                onChange={(k) => setFilterType(k as 'all' | 'out' | 'in')}
                style={{ marginBottom: Spacing.lg }}
              />
              {txLoading && <ActivityIndicator color={Colors.accent} style={{ marginVertical: Spacing.lg }} />}
              {!txLoading && filteredTx.length === 0 && (
                <Text style={styles.emptyTx}>No transactions yet.</Text>
              )}
              {!txLoading && filteredTx.slice(0, 8).map((tx, i) => (
                <TransactionRow
                  key={tx.id}
                  tx={tx}
                  last={i === Math.min(filteredTx.length, 8) - 1}
                />
              ))}
            </Card>
          </AnimatedEntrance>
        )}

          <View style={{ height: Spacing.lg }} />
        </ScrollView>

        <CaptureBar
          placeholder="Log a spend or income. Try: 1,200 fuel @sally /transport"
          mentions={mentions}
          commands={commands}
          emptyCommandHint="No envelopes in the current cycle yet."
          normalizeText={normalizeFinanceCaptureText}
          onSend={handleCapture}
          onVoice={openFinanceVoice}
          onManual={() => setAddSheet(true)}
        />
      </KeyboardAvoidingView>

      <TransactionFormSheet visible={addSheet} onClose={() => setAddSheet(false)} />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: Colors.surface },
  flex: { flex: 1 },
  scroll: { flex: 1 },
  content: { paddingHorizontal: Spacing.screen, paddingTop: Spacing.lg },
  loadingRow: { alignItems: 'center', paddingVertical: Spacing.xxl },

  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: Spacing.xxl,
  },
  screenTitle: { ...Typography.h1, color: Colors.textPrimary },
  screenSub: { ...Typography.body, color: Colors.textTertiary, marginTop: 4 },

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
  runwayStats: { flexDirection: 'row', justifyContent: 'space-between' },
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
  runwayStatDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.1)' },

  section: { marginBottom: Spacing.lg, padding: Spacing.xl },
  emptyTx: { ...Typography.body, color: Colors.textTertiary, textAlign: 'center', paddingVertical: Spacing.lg },

  watchlistRow: { flexDirection: 'row', gap: Spacing.md, flexWrap: 'wrap' },
  watchChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.warningLight,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  watchChipDot: { width: 10, height: 10, borderRadius: 999 },
  watchChipName: { ...Typography.bodySmallMedium, color: Colors.textPrimary },
  watchChipPct: { ...Typography.labelSmall, color: Colors.textTertiary },

  envRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: Spacing.md,
    gap: Spacing.md,
  },
  envLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  envDot: { width: 10, height: 10, borderRadius: 999 },
  envInfo: { flex: 1 },
  envNameRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  envName: { ...Typography.bodyMedium, color: Colors.textPrimary },
  envRight: { flexDirection: 'row', alignItems: 'baseline', gap: 1 },
  envSpent: { ...Typography.bodySmallMedium, color: Colors.textPrimary },
  envBudget: { ...Typography.label, color: Colors.textTertiary },

  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
  },
  txRowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  txIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.surfaceElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  txIconIncome: { backgroundColor: Colors.successLight },
  txIconExpense: { backgroundColor: Colors.surfaceElevated },
  txInfo: { flex: 1 },
  txTitle: { ...Typography.bodyMedium, color: Colors.textPrimary },
  txMeta: { ...Typography.bodySmall, color: Colors.textTertiary, marginTop: 2 },
  txAmount: { ...Typography.bodyMedium, color: Colors.textPrimary },
});
