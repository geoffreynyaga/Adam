import { useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import {
  ActivityIndicator,
  Keyboard,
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
import { ApiError } from '@/api/utils';
import { buildEnvelopeCommands, buildMentionOptions } from '@/lib/captureSources';
import { FinanceLockGate } from '@/components/finance/FinanceLockGate';
import { TransactionFormSheet } from '@/components/finance/TransactionFormSheet';
import { CaptureBar } from '@/components/capture/CaptureBar';
import { CaptureOutboxCard } from '@/components/capture/CaptureOutboxCard';
import { AnimatedEntrance } from '@/components/ui/AnimatedEntrance';
import { Card } from '@/components/ui/Card';
import { ProgressBar } from '@/components/ui/ProgressBar';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';
import { normalizeFinanceCaptureText } from '@/features/finance/normalize-finance-capture-text';
import { useVoiceContext } from '@/features/voice/VoiceContext';
import {
  CaptureOutboxItem,
  loadCaptureOutbox,
  makeCaptureOutboxId,
  saveCaptureOutbox,
} from '@/lib/captureOutbox';

interface FinanceCaptureOutboxPayload {
  raw: string;
  jobContext: string | null;
  cycleId?: number;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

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

function num(value: string | number): string {
  const n = typeof value === 'string' ? parseFloat(value) : value;
  return Math.round(n).toLocaleString();
}

function EnvelopeCard({ env }: { env: Envelope }) {
  const allocated = parseFloat(env.allocated_kes);
  const spent = parseFloat(env.spent_kes);
  const remaining = parseFloat(env.remaining_kes);
  const pct = allocated > 0 ? spent / allocated : 0;
  const over = remaining < 0;
  const warn = !over && pct >= 0.75;
  const accentColor = over ? Colors.error : warn ? Colors.warning : Colors.textPrimary;
  const barColor = over ? Colors.error : warn ? Colors.warning : Colors.textTertiary;

  return (
    <View style={styles.envCard}>
      <View style={styles.envCardTop}>
        <View style={styles.envCardInfo}>
          <View style={styles.envNameRow}>
            <Text style={[styles.envName, { color: accentColor }]} numberOfLines={1}>
              {env.name}
            </Text>
            {env.is_fixed && (
              <View style={styles.fixedPill}>
                <Text style={styles.fixedPillText}>FIXED</Text>
              </View>
            )}
          </View>
          <Text style={styles.envSub} numberOfLines={1}>
            {num(spent)} / {num(allocated)}
          </Text>
        </View>
        <View style={styles.envCardRight}>
          <Text style={[styles.envRemain, { color: over ? Colors.error : Colors.textSecondary }]}>
            {num(Math.abs(remaining))}
          </Text>
          <Text style={styles.envRemainLabel}>{over ? 'over' : 'left'}</Text>
        </View>
      </View>

      <ProgressBar
        progress={Math.min(pct, 1)}
        color={barColor}
        height={4}
        style={{ marginTop: Spacing.sm }}
      />

      {env.telescoping_notice && (
        <Text style={styles.envNotice}>{env.telescoping_notice.message}</Text>
      )}
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function FinanceScreen() {
  const queryClient = useQueryClient();
  const [addSheet, setAddSheet] = useState(false);
  const [filterType, setFilterType] = useState<'all' | 'out' | 'in'>('all');
  const [txExpanded, setTxExpanded] = useState(false);
  const { openFinanceVoice } = useVoiceContext();
  const [captureOutbox, setCaptureOutbox] = useState<
    CaptureOutboxItem<FinanceCaptureOutboxPayload>[]
  >([]);
  const captureOutboxRef = useRef(captureOutbox);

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
    retry: (count, err) => !(err instanceof ApiError && err.status === 403) && count < 2,
  });

  const {
    data: cycle,
    isLoading: cycleLoading,
    error: cycleError,
  } = useQuery({
    queryKey: ['finance', 'cycle', 'current'],
    queryFn: GetCurrentCycleAPI,
    retry: (count, err) => !(err instanceof ApiError && err.status === 403) && count < 2,
  });

  const isLocked = cycleError instanceof ApiError && cycleError.status === 403;

  const { data: transactions = [], isLoading: txLoading } = useQuery({
    queryKey: ['finance', 'transactions', cycle?.id],
    queryFn: () => GetTransactionsAPI(cycle!.id),
    enabled: !!cycle,
  });

  const isLoading = snapshotLoading || cycleLoading;

  const envelopes = cycle?.envelopes ?? [];
  const orderedEnvelopes = useMemo(
    () => [...envelopes].sort((a, b) => a.priority - b.priority || a.name.localeCompare(b.name)),
    [envelopes],
  );

  const commands = useMemo(() => buildEnvelopeCommands(envelopes), [envelopes]);

  useEffect(() => {
    loadCaptureOutbox<FinanceCaptureOutboxPayload>('financeCaptureOutbox').then((items) => {
      captureOutboxRef.current = items;
      setCaptureOutbox(items);
    });
  }, []);

  async function updateCaptureOutbox(items: CaptureOutboxItem<FinanceCaptureOutboxPayload>[]) {
    captureOutboxRef.current = items;
    setCaptureOutbox(items);
    await saveCaptureOutbox('financeCaptureOutbox', items);
  }

  async function runCaptureOutboxItem(item: CaptureOutboxItem<FinanceCaptureOutboxPayload>) {
    await updateCaptureOutbox(
      captureOutboxRef.current.map((existing) =>
        existing.id === item.id ? { ...existing, status: 'processing', error: undefined } : existing,
      ),
    );
    try {
      await BatchFinanceCaptureAPI({
        raw: item.payload.raw,
        job_context: item.payload.jobContext ?? undefined,
        cycle_id: item.payload.cycleId,
        source: 'web',
      });
      await updateCaptureOutbox(captureOutboxRef.current.filter((existing) => existing.id !== item.id));
      queryClient.invalidateQueries({ queryKey: ['finance'] });
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Could not capture money event.';
      await updateCaptureOutbox(
        captureOutboxRef.current.map((existing) =>
          existing.id === item.id ? { ...existing, status: 'failed', error: message } : existing,
        ),
      );
    }
  }

  async function handleCapture(raw: string, jobContext: string | null) {
    const item: CaptureOutboxItem<FinanceCaptureOutboxPayload> = {
      id: makeCaptureOutboxId(),
      raw,
      payload: { raw, jobContext, cycleId: cycle?.id },
      status: 'processing',
      createdAt: new Date().toISOString(),
    };
    await updateCaptureOutbox([...captureOutboxRef.current, item]);
    void runCaptureOutboxItem(item);
  }

  const filteredTx = filterType === 'all'
    ? transactions
    : transactions.filter((t) => t.direction === filterType);

  const TX_DEFAULT = 5;
  const TX_MAX = 20;
  const visibleTx = filteredTx.slice(0, txExpanded ? TX_MAX : TX_DEFAULT);
  const txHasMore = !txExpanded && filteredTx.length > TX_DEFAULT;
  const txCanCollapse = txExpanded && filteredTx.length > TX_DEFAULT;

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
        {isLocked ? (
          <FinanceLockGate
            onUnlocked={() => queryClient.invalidateQueries({ queryKey: ['finance'] })}
          />
        ) : (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="on-drag"
            onTouchStart={() => Keyboard.dismiss()}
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

        {!isLoading && (
          <AnimatedEntrance delay={140}>
            <Card style={styles.section}>
              <SectionHeader title="RECENT TRANSACTIONS" />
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
              {!txLoading && visibleTx.map((tx, i) => (
                <TransactionRow key={tx.id} tx={tx} last={i === visibleTx.length - 1} />
              ))}
              {(txHasMore || txCanCollapse) && (
                <TouchableOpacity
                  style={styles.txToggle}
                  onPress={() => setTxExpanded((v) => !v)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.txToggleText}>
                    {txHasMore
                      ? `Show ${Math.min(TX_MAX, filteredTx.length) - TX_DEFAULT} more`
                      : 'Show less'}
                  </Text>
                </TouchableOpacity>
              )}
            </Card>
          </AnimatedEntrance>
        )}

        {!isLoading && envelopes.length > 0 && (
          <AnimatedEntrance delay={200}>
            <View style={styles.section}>
              <SectionHeader title="ENVELOPES" />
              <View style={styles.envList}>
                {orderedEnvelopes.map((env) => (
                  <EnvelopeCard key={env.id} env={env} />
                ))}
              </View>
            </View>
          </AnimatedEntrance>
        )}

          <View style={{ height: Spacing.lg }} />
          </ScrollView>
        )}

        <CaptureOutboxCard
          items={captureOutbox}
          label="Finance capture"
          onRetry={(item) => void runCaptureOutboxItem(item)}
          onDismiss={(id) =>
            void updateCaptureOutbox(captureOutboxRef.current.filter((item) => item.id !== id))
          }
        />
        <CaptureBar
          placeholder="Log spend or income. Try 1,200 fuel @sally"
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
    padding: Spacing.lg,
    backgroundColor: Colors.textPrimary,
    borderColor: Colors.textPrimary,
  },
  runwayHeroLabel: {
    ...Typography.labelCaps,
    color: 'rgba(255,255,255,0.5)',
    marginBottom: 2,
  },
  runwayHeroRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: Spacing.xs,
    marginBottom: 2,
  },
  runwayHeroNum: {
    fontFamily: 'Inter-Bold',
    fontSize: 38,
    lineHeight: 44,
    color: Colors.white,
    letterSpacing: -1.5,
  },
  runwayHeroUnit: {
    ...Typography.bodyMedium,
    color: 'rgba(255,255,255,0.6)',
    marginBottom: 6,
  },
  runwayHeroSub: {
    ...Typography.bodySmall,
    color: 'rgba(255,255,255,0.45)',
    marginBottom: Spacing.lg,
  },
  runwayDivider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    marginBottom: Spacing.lg,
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

  txToggle: { paddingTop: Spacing.md, alignSelf: 'flex-start' },
  txToggleText: { ...Typography.bodySmallMedium, color: Colors.accent },

  envList: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.sm },
  envCard: {
    flexBasis: '47%',
    flexGrow: 1,
    backgroundColor: Colors.white,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
  },
  envCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.md,
    marginBottom: 2,
  },
  envCardInfo: { flex: 1, minWidth: 0 },
  envNameRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  envName: { ...Typography.bodyMedium, color: Colors.textPrimary, flexShrink: 1 },
  fixedPill: {
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: Radius.full,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  fixedPillText: { ...Typography.labelSmall, fontSize: 9, color: Colors.textTertiary },
  envSub: { ...Typography.bodySmall, color: Colors.textTertiary, marginTop: 3 },
  envCardRight: { flexDirection: 'row', alignItems: 'baseline', gap: 3 },
  envRemain: { ...Typography.bodySmallMedium, color: Colors.textSecondary },
  envRemainLabel: { ...Typography.label, color: Colors.textTertiary },
  envNotice: { ...Typography.bodySmall, color: Colors.textSecondary, marginTop: Spacing.sm },

  txRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
    paddingVertical: Spacing.md,
  },
  txRowBorder: { borderBottomWidth: 1, borderBottomColor: Colors.borderLight },
  txInfo: { flex: 1 },
  txTitle: { ...Typography.bodyMedium, color: Colors.textPrimary },
  txMeta: { ...Typography.bodySmall, color: Colors.textTertiary, marginTop: 2 },
  txAmount: { ...Typography.bodyMedium, color: Colors.textPrimary },
});
