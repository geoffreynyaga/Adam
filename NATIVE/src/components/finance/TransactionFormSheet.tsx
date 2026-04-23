import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, TouchableOpacity, View } from 'react-native';

import {
  CreateTransactionAPI,
  GetEnvelopesAPI,
  GetIncomeSourcesAPI,
  GetSocialContextsAPI,
} from '@/api/finance';
import { GetJobContextsAPI } from '@/api/contexts';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { SegmentedControl } from '@/components/ui/SegmentedControl';
import { Colors, Radius, Spacing, Typography } from '@/constants/theme';

interface TransactionFormSheetProps {
  visible: boolean;
  onClose: () => void;
  initialDirection?: 'expense' | 'income';
}

export function TransactionFormSheet({
  visible,
  onClose,
  initialDirection = 'expense',
}: TransactionFormSheetProps) {
  const queryClient = useQueryClient();
  const [txType, setTxType] = useState<'expense' | 'income'>(initialDirection);
  const [txStatus, setTxStatus] = useState<'paid' | 'pending' | 'voided'>('paid');
  const [amountKes, setAmountKes] = useState('');
  const [occurredAt, setOccurredAt] = useState(new Date().toISOString().slice(0, 16));
  const [paymentMethod, setPaymentMethod] = useState('mpesa');
  const [counterparty, setCounterparty] = useState('');
  const [note, setNote] = useState('');
  const [selectedEnvelope, setSelectedEnvelope] = useState<number | null>(null);
  const [selectedContext, setSelectedContext] = useState<number | null>(null);
  const [locationClass, setLocationClass] = useState<'at_home' | 'out_of_home' | 'unknown'>('unknown');
  const [alcoholInvolved, setAlcoholInvolved] = useState(false);
  const [selectedIncomeSource, setSelectedIncomeSource] = useState('');
  const [selectedSocialContext, setSelectedSocialContext] = useState('');
  const [isCashAdvance, setIsCashAdvance] = useState(false);
  const [formError, setFormError] = useState('');

  const { data: liveEnvelopes = [] } = useQuery({
    queryKey: ['finance', 'envelopes'],
    queryFn: GetEnvelopesAPI,
    enabled: visible,
  });

  const { data: jobContexts = [] } = useQuery({
    queryKey: ['job-contexts'],
    queryFn: GetJobContextsAPI,
    enabled: visible,
  });

  const { data: incomeSources = [] } = useQuery({
    queryKey: ['finance', 'income-sources'],
    queryFn: GetIncomeSourcesAPI,
    enabled: visible && txType === 'income',
  });

  const { data: socialContexts = [] } = useQuery({
    queryKey: ['finance', 'social-contexts'],
    queryFn: GetSocialContextsAPI,
    enabled: visible,
  });

  const createTransactionMutation = useMutation({
    mutationFn: CreateTransactionAPI,
    onSuccess: () => {
      resetAndClose();
      queryClient.invalidateQueries({ queryKey: ['finance'] });
    },
    onError: (error) => {
      setFormError(error instanceof Error ? error.message : 'Could not save transaction.');
    },
  });

  const envelopeOptions = useMemo(
    () => liveEnvelopes.map((envelope) => ({ id: envelope.id, label: envelope.name })),
    [liveEnvelopes]
  );

  function reset() {
    setTxType(initialDirection);
    setTxStatus('paid');
    setAmountKes('');
    setOccurredAt(new Date().toISOString().slice(0, 16));
    setPaymentMethod('mpesa');
    setCounterparty('');
    setNote('');
    setSelectedEnvelope(null);
    setSelectedContext(null);
    setLocationClass('unknown');
    setAlcoholInvolved(false);
    setSelectedIncomeSource('');
    setSelectedSocialContext('');
    setIsCashAdvance(false);
    setFormError('');
  }

  function resetAndClose() {
    reset();
    onClose();
  }

  function submit() {
    if (!amountKes.trim()) {
      setFormError('Amount is required.');
      return;
    }

    setFormError('');

    createTransactionMutation.mutate({
      direction: txType === 'income' ? 'in' : 'out',
      status: txStatus,
      amount_kes: amountKes.trim(),
      occurred_at: occurredAt,
      payment_method: paymentMethod,
      counterparty: counterparty.trim() || undefined,
      note: note.trim() || undefined,
      envelope: selectedEnvelope,
      context: selectedContext,
      location_class: locationClass,
      alcohol_involved: alcoholInvolved,
      social_context: selectedSocialContext || undefined,
      income_source: txType === 'income' ? selectedIncomeSource || undefined : undefined,
      is_cash_advance: paymentMethod === 'credit_card' ? isCashAdvance : false,
    });
  }

  return (
    <BottomSheet visible={visible} onClose={resetAndClose} title="Add Transaction">
      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.content}>
          <SegmentedControl
            segments={[
              { key: 'expense', label: 'Expense' },
              { key: 'income', label: 'Income' },
            ]}
            selectedKey={txType}
            onChange={(value) => setTxType(value as 'expense' | 'income')}
            style={{ marginBottom: Spacing.xl }}
          />
          <SegmentedControl
            segments={[
              { key: 'paid', label: 'Paid' },
              { key: 'pending', label: 'Pending' },
              { key: 'voided', label: 'Voided' },
            ]}
            selectedKey={txStatus}
            onChange={(value) => setTxStatus(value as 'paid' | 'pending' | 'voided')}
            style={{ marginBottom: Spacing.lg }}
          />

          <Input
            label="Amount (KES)"
            keyboardType="decimal-pad"
            placeholder="0.00"
            value={amountKes}
            onChangeText={setAmountKes}
          />
          <Input
            label="Occurred at"
            placeholder="2026-04-23T12:30"
            containerStyle={{ marginTop: Spacing.lg }}
            value={occurredAt}
            onChangeText={setOccurredAt}
          />
          <Input
            label="Payment method"
            placeholder="mpesa"
            containerStyle={{ marginTop: Spacing.lg }}
            value={paymentMethod}
            onChangeText={setPaymentMethod}
          />
          <Input
            label="Counterparty"
            placeholder="Who was this with?"
            containerStyle={{ marginTop: Spacing.lg }}
            value={counterparty}
            onChangeText={setCounterparty}
          />
          <Input
            label="Note"
            placeholder="Optional note"
            containerStyle={{ marginTop: Spacing.lg }}
            value={note}
            onChangeText={setNote}
          />

          <Text style={styles.formLabel}>Context</Text>
          <View style={styles.optionWrap}>
            {jobContexts.map((context) => (
              <TouchableOpacity
                key={context.id}
                style={[styles.optionChip, selectedContext === context.id && styles.optionChipActive]}
                onPress={() => setSelectedContext(selectedContext === context.id ? null : context.id)}
                activeOpacity={0.85}
              >
                <Text style={[styles.optionChipText, selectedContext === context.id && styles.optionChipTextActive]}>
                  {context.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {envelopeOptions.length > 0 && (
            <>
              <Text style={[styles.formLabel, styles.formLabelTop]}>Envelope</Text>
              <View style={styles.optionWrap}>
                {envelopeOptions.map((envelope) => (
                  <TouchableOpacity
                    key={envelope.id}
                    style={[styles.optionChip, selectedEnvelope === envelope.id && styles.optionChipActive]}
                    onPress={() => setSelectedEnvelope(selectedEnvelope === envelope.id ? null : envelope.id)}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.optionChipText, selectedEnvelope === envelope.id && styles.optionChipTextActive]}>
                      {envelope.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          <Text style={[styles.formLabel, styles.formLabelTop]}>Location</Text>
          <View style={styles.optionWrap}>
            {[
              { key: 'unknown', label: 'Unknown' },
              { key: 'at_home', label: 'At home' },
              { key: 'out_of_home', label: 'Out' },
            ].map((option) => (
              <TouchableOpacity
                key={option.key}
                style={[styles.optionChip, locationClass === option.key && styles.optionChipActive]}
                onPress={() => setLocationClass(option.key as 'unknown' | 'at_home' | 'out_of_home')}
                activeOpacity={0.85}
              >
                <Text style={[styles.optionChipText, locationClass === option.key && styles.optionChipTextActive]}>
                  {option.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          <View style={[styles.optionWrap, styles.formRowGap]}>
            <TouchableOpacity
              style={[styles.optionChip, alcoholInvolved && styles.optionChipActive]}
              onPress={() => setAlcoholInvolved((current) => !current)}
              activeOpacity={0.85}
            >
              <Text style={[styles.optionChipText, alcoholInvolved && styles.optionChipTextActive]}>
                Alcohol involved
              </Text>
            </TouchableOpacity>

            {paymentMethod === 'credit_card' && (
              <TouchableOpacity
                style={[styles.optionChip, isCashAdvance && styles.optionChipActive]}
                onPress={() => setIsCashAdvance((current) => !current)}
                activeOpacity={0.85}
              >
                <Text style={[styles.optionChipText, isCashAdvance && styles.optionChipTextActive]}>
                  Cash advance
                </Text>
              </TouchableOpacity>
            )}
          </View>

          {txType === 'income' && incomeSources.length > 0 && (
            <>
              <Text style={[styles.formLabel, styles.formLabelTop]}>Income source</Text>
              <View style={styles.optionWrap}>
                {incomeSources.map((source) => (
                  <TouchableOpacity
                    key={source.id}
                    style={[styles.optionChip, selectedIncomeSource === source.slug && styles.optionChipActive]}
                    onPress={() => setSelectedIncomeSource(selectedIncomeSource === source.slug ? '' : source.slug)}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.optionChipText, selectedIncomeSource === source.slug && styles.optionChipTextActive]}>
                      {source.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {socialContexts.length > 0 && (
            <>
              <Text style={[styles.formLabel, styles.formLabelTop]}>Social context</Text>
              <View style={styles.optionWrap}>
                {socialContexts.map((option) => (
                  <TouchableOpacity
                    key={option.id}
                    style={[styles.optionChip, selectedSocialContext === option.slug && styles.optionChipActive]}
                    onPress={() => setSelectedSocialContext(selectedSocialContext === option.slug ? '' : option.slug)}
                    activeOpacity={0.85}
                  >
                    <Text style={[styles.optionChipText, selectedSocialContext === option.slug && styles.optionChipTextActive]}>
                      {option.label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            </>
          )}

          {formError ? <Text style={styles.formError}>{formError}</Text> : null}

          <Button
            label={txType === 'expense' ? 'Add Expense' : 'Add Income'}
            onPress={submit}
            loading={createTransactionMutation.isPending}
            fullWidth
            style={{ marginTop: Spacing.xl }}
          />
        </View>
      </ScrollView>
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  scrollContent: {
    paddingBottom: Spacing.md,
  },
  content: {
    paddingHorizontal: Spacing.xl,
  },
  formLabel: {
    ...Typography.label,
    color: Colors.textSecondary,
    marginTop: Spacing.lg,
    marginBottom: Spacing.xs,
  },
  formLabelTop: {
    marginTop: Spacing.lg,
  },
  optionWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  optionChip: {
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.border,
    backgroundColor: Colors.white,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  optionChipActive: {
    borderColor: Colors.accent,
    backgroundColor: Colors.accentMuted,
  },
  optionChipText: {
    ...Typography.bodySmallMedium,
    color: Colors.textSecondary,
  },
  optionChipTextActive: {
    color: Colors.accent,
  },
  formRowGap: {
    marginTop: Spacing.lg,
  },
  formError: {
    ...Typography.bodySmall,
    color: Colors.error,
    marginTop: Spacing.lg,
  },
});
