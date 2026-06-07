import { del, get, patch, post } from './utils';

import type { JobContext } from '@/types';

export interface FinanceCycle {
  id: number;
  cycle_start_date: string;
  cycle_end_date: string;
  status: 'open' | 'closed';
  opening_balance_kes: string;
  expected_income_kes: string;
  actual_income_kes: string;
  closed_at: string | null;
  close_summary: Record<string, unknown>;
  day_of_cycle: number;
  envelopes: Envelope[];
}

export interface Envelope {
  id: number;
  name: string;
  category: string;
  allocated_kes: string;
  is_fixed: boolean;
  rollover_behaviour: string;
  priority: number;
  commitment: number | null;
  spent_kes: string;
  remaining_kes: string;
  context_slug: string | null;
  telescoping_notice: {
    envelope_name: string;
    days_remaining_in_cycle: number;
    projected_days_until_depletion: number;
    message: string;
  } | null;
}

export type CommitmentKind = 'capped' | 'open_ended';
export type CommitmentStatus = 'active' | 'paused' | 'completed' | 'cancelled';

export interface FinancialCommitment {
  id: number;
  name: string;
  kind: CommitmentKind;
  envelope_category: string;
  monthly_amount_kes: string;
  total_amount_kes: string | null;
  start_date: string;
  end_date: string | null;
  status: CommitmentStatus;
  priority: number;
  is_fixed: boolean;
  rollover_behaviour: string;
  notes: string;
  context: number | null;
  lifetime_paid_kes: string;
}

export interface IncomeSourceOption {
  id: number;
  label: string;
  slug: string;
  is_active: boolean;
}

export interface SocialContextOption {
  id: number;
  label: string;
  slug: string;
  is_active: boolean;
}

export type TransactionStatus = 'paid' | 'pending' | 'voided';

export type MoodTag =
  | ''
  | 'happy'
  | 'sad'
  | 'angry'
  | 'ashamed'
  | 'anxious'
  | 'guilty'
  | 'celebratory'
  | 'neutral';

export interface FinanceMood {
  id: number;
  context: number | null;
  score: number | null;
  energy: number | null;
  labels: string[];
  note: string;
  captured_at: string;
  mode: string;
  range_start: string | null;
  range_end: string | null;
  role: string;
  source_kind: string;
  transaction: number | null;
}

export interface Transaction {
  id: number;
  cycle: number;
  envelope: number | null;
  context: number | null;
  direction: 'in' | 'out';
  status: TransactionStatus;
  amount_kes: string;
  occurred_at: string;
  payment_method: string;
  counterparty: string;
  counterparty_contact: string | null;
  note: string;
  location_class: string;
  alcohol_involved: boolean;
  social_context: string;
  mood: MoodTag;
  moods: FinanceMood[];
  income_source: string;
  is_cash_advance: boolean;
  debt: number | null;
  pair_id: string | null;
  source: string;
  confidence: number | null;
  raw_capture_text: string;
  provider_reference: string;
  is_reviewed: boolean;
  created_at: string;
}

export interface RunwaySnapshot {
  snapshot_date: string;
  days_elapsed_in_cycle: number;
  days_remaining_in_cycle: number;
  total_spent_kes: string;
  total_income_received_kes: string;
  rolling_3d_burn_kes: string;
  projected_depletion_date: string | null;
  days_of_runway: string;
  risk_state: 'safe' | 'watch' | 'red';
}

export interface PreSpentItem {
  id: number;
  promised_to_label: string;
  amount_kes: string;
  promised_at: string;
  due_on: string | null;
  context_tag: string;
  alcohol_involved: boolean;
  cooldown_state: string;
  cooldown_review_on: string | null;
  note: string;
}

export type InterContextTransferKind = 'loan' | 'repayment';

export interface InterContextTransfer {
  id: number;
  transfer_kind: InterContextTransferKind;
  from_context: number;
  to_context: number;
  amount_kes: string;
  occurred_at: string;
  reason: string;
  returned: boolean;
  returned_on: string | null;
  settles_transfer: number | null;
  repaid_amount_kes: string;
  outstanding_amount_kes: string;
}

interface FinanceCaptureResult {
  capture_type: 'transaction' | 'prespent';
  transaction?: Transaction;
  prespent?: PreSpentItem;
}

interface Debt {
  id: number;
  name: string;
  kind: string;
  current_balance_kes: string;
  interest_rate_monthly: string;
  minimum_payment_kes: string;
  status: string;
}

export interface DebtStub {
  id: number;
  name: string;
  kind: string;
  current_balance_kes: string;
}

export interface CapturePreview {
  raw: string;
  is_prespent: boolean;
  confidence: number;
  trigger_kinds: string[];
  transaction: {
    amount_kes: string;
    direction: 'in' | 'out';
    occurred_at: string;
    note: string;
    counterparty: string;
    counterparty_contact: string | null;
    payment_method: string;
    status: string;
    location_class: string;
    alcohol_involved: boolean;
    social_context: string;
    income_source: string;
    context: number | null;
    context_slug: string;
    envelope: number | null;
    envelope_name: string | null;
    provider_reference?: string;
    debt?: number;
  } | null;
  mood: {
    score?: number | null;
    energy?: number | null;
    labels: string[];
    note?: string;
    role: string;
    source_kind: string;
  } | null;
  prespent: {
    amount_kes: string;
    promised_to: string | null;
    promised_to_label: string;
    context: number | null;
    context_slug: string;
    promised_at: string;
    due_on: string | null;
    context_tag: string;
    alcohol_involved: boolean;
    note: string;
  } | null;
  debt_action: 'new_debt' | 'repayment' | null;
  new_debt: { name: string; kind: string; amount_kes: string } | null;
  resolved_debt: DebtStub | null;
  all_debts: DebtStub[];
  warnings: string[];
  duplicate_check?: {
    state: 'duplicate' | 'possible_duplicate' | 'new';
    confidence?: number;
    rationale?: string;
    candidate?: {
      id: number;
      amount_kes: string;
      occurred_at: string | null;
      counterparty: string;
      payment_method: string;
      note: string;
      provider_reference: string;
    } | null;
    candidates: Array<{
      id: number;
      amount_kes: string;
      occurred_at: string | null;
      counterparty: string;
      payment_method: string;
      note: string;
      provider_reference: string;
      amount_match?: boolean;
      minutes_from_parsed_time?: number;
    }>;
  };
}

export type CaptureReviewReason =
  | 'low_confidence'
  | 'validation_error'
  | 'possible_duplicate'
  | 'missing_required_field'
  | 'bulk_review';

export interface FinanceCaptureReviewItem {
  id: number;
  item_text: string;
  raw_batch_text: string;
  source: 'voice' | 'web' | 'bulk';
  reason: CaptureReviewReason;
  status: 'pending' | 'confirmed' | 'discarded';
  proposed_payload: {
    index?: number;
    reason?: string;
    preview?: CapturePreview;
    proposed_payload?: Record<string, unknown>;
    status_code?: number;
  };
  created_at: string;
  reviewed_at: string | null;
}

export interface ConfirmPayload {
  raw: string;
  is_prespent: boolean;
  confidence: number;
  trigger_kinds: string[];
  transaction?: CapturePreview['transaction'] & { debt?: number | null };
  mood?: CapturePreview['mood'];
  prespent?: CapturePreview['prespent'];
  create_debt?: { name: string; kind: string } | null;
}

export interface BatchCaptureResult {
  capture_type: 'batch' | 'bulk';
  raw: string;
  saved: Array<{ index: number; [key: string]: unknown }>;
  review: Array<{ index: number; reason: string; review_item_id?: number }>;
  duplicates: Array<{ index: number; [key: string]: unknown }>;
  failed: Array<{ index: number | null; error: string }>;
  summary: {
    saved_count: number;
    review_count: number;
    duplicate_count: number;
    failed_count: number;
  };
  spoken_response?: string;
}

interface RegulationSubstitute {
  id: number;
  name: string;
  category: string;
  cost_type: string;
  amount_kes: string;
  channels_closed: string[];
  status: string;
  purchased_on: string | null;
  notes: string;
}

export type FinanceAnalysisKind = 'daily' | 'weekly' | 'monthly';
export type FinanceAnalysisStatus = 'pending' | 'running' | 'ok' | 'failed';

export interface FinanceAnalysis {
  id: number;
  kind: FinanceAnalysisKind;
  context: number;
  context_slug: string;
  context_name: string;
  context_color: string;
  period_start: string;
  period_end: string;
  status: FinanceAnalysisStatus;
  retry_count: number;
  summary: string;
  body_md: string;
  model_used: string;
  cost_usd: string;
  error_detail: Record<string, unknown>;
  created_at: string;
  completed_at: string | null;
}

export const financeApi = {
  pinStatus: (): Promise<{ has_pin: boolean }> => get('/api/finance/pin/status/'),
  unlockPin: (pin: string) => post('/api/finance/pin/unlock/', { pin }),
  setPin: (pin: string) => post('/api/finance/pin/set/', { pin }),

  getCurrentCycle: (): Promise<FinanceCycle> => get('/api/finance/cycles/current/'),
  closeCycle: () => post('/api/finance/cycles/close/', {}),

  getTransactions: (cycleId?: number): Promise<Transaction[]> =>
    get(`/api/finance/transactions/${cycleId ? `?cycle=${cycleId}` : ''}`),
  captureTransaction: (
    raw: string,
    job_context: JobContext,
    cycle_id?: number,
  ): Promise<FinanceCaptureResult> =>
    post('/api/finance/transactions/capture/', { raw, job_context, cycle_id }),
  previewCapture: (
    raw: string,
    job_context: JobContext,
    cycle_id?: number,
  ): Promise<CapturePreview> =>
    post('/api/finance/transactions/capture/preview/', { raw, job_context, cycle_id }),
  confirmCapture: (payload: ConfirmPayload): Promise<FinanceCaptureResult> =>
    post('/api/finance/transactions/capture/confirm/', payload),
  batchCapture: (
    raw: string,
    job_context: JobContext,
    cycle_id?: number,
  ): Promise<BatchCaptureResult> =>
    post('/api/finance/transactions/capture/batch/', { raw, job_context, source: 'web', cycle_id }),
  createTransaction: (data: Partial<Transaction>) => post('/api/finance/transactions/', data),
  updateTransaction: (id: number, data: Partial<Transaction>): Promise<Transaction> =>
    patch(`/api/finance/transactions/${id}/`, data),
  deleteTransaction: (id: number) => del(`/api/finance/transactions/${id}/`),

  getEnvelopes: (): Promise<Envelope[]> => get('/api/finance/envelopes/'),
  createEnvelope: (data: Partial<Envelope>): Promise<Envelope> =>
    post('/api/finance/envelopes/', data),
  updateEnvelope: (id: number, data: Partial<Envelope>): Promise<Envelope> =>
    patch(`/api/finance/envelopes/${id}/`, data),
  deleteEnvelope: (id: number) => del(`/api/finance/envelopes/${id}/`),

  getCommitments: (): Promise<FinancialCommitment[]> => get('/api/finance/commitments/'),
  createCommitment: (data: Partial<FinancialCommitment>): Promise<FinancialCommitment> =>
    post('/api/finance/commitments/', data),
  updateCommitment: (
    id: number,
    data: Partial<FinancialCommitment>,
  ): Promise<FinancialCommitment> => patch(`/api/finance/commitments/${id}/`, data),
  cancelCommitment: (id: number) => del(`/api/finance/commitments/${id}/`),

  getIncomeSources: (): Promise<IncomeSourceOption[]> => get('/api/finance/income-sources/'),
  createIncomeSource: (data: Partial<IncomeSourceOption>): Promise<IncomeSourceOption> =>
    post('/api/finance/income-sources/', data),
  updateIncomeSource: (
    id: number,
    data: Partial<IncomeSourceOption>,
  ): Promise<IncomeSourceOption> => patch(`/api/finance/income-sources/${id}/`, data),
  deactivateIncomeSource: (id: number) => del(`/api/finance/income-sources/${id}/`),

  getSocialContexts: (): Promise<SocialContextOption[]> => get('/api/finance/social-contexts/'),
  createSocialContext: (data: Partial<SocialContextOption>): Promise<SocialContextOption> =>
    post('/api/finance/social-contexts/', data),
  updateSocialContext: (
    id: number,
    data: Partial<SocialContextOption>,
  ): Promise<SocialContextOption> => patch(`/api/finance/social-contexts/${id}/`, data),
  deactivateSocialContext: (id: number) => del(`/api/finance/social-contexts/${id}/`),
  seedDefaultSocialContexts: (): Promise<{ created: number; options: SocialContextOption[] }> =>
    post('/api/finance/social-contexts/seed-defaults/', {}),

  getRunway: (): Promise<RunwaySnapshot> => get('/api/finance/runway/today/'),

  getPreSpent: (): Promise<PreSpentItem[]> => get('/api/finance/prespent/'),
  honourPreSpent: (id: number) => post(`/api/finance/prespent/${id}/honour/`, {}),
  cancelPreSpent: (id: number, mode: 'soft' | 'hard' = 'soft') =>
    post(`/api/finance/prespent/${id}/cancel/?mode=${mode}`, {}),

  getTransfers: (): Promise<InterContextTransfer[]> => get('/api/finance/transfers/'),
  createTransfer: (data: Partial<InterContextTransfer>): Promise<InterContextTransfer> =>
    post('/api/finance/transfers/', data),

  getDebts: (): Promise<Debt[]> => get('/api/finance/debts/'),

  getSubstitutes: (): Promise<RegulationSubstitute[]> => get('/api/finance/substitutes/'),

  getSettings: (): Promise<{ default_context: number | null; default_payment_method: string }> =>
    get('/api/finance/settings/'),
  updateSettings: (data: { default_context?: number | null; default_payment_method?: string }) =>
    patch('/api/finance/settings/', data),

  listCaptureReview: (): Promise<FinanceCaptureReviewItem[]> => get('/api/finance/capture-review/'),
  confirmCaptureReview: (id: number, payload: ConfirmPayload | Record<string, never>) =>
    post(`/api/finance/capture-review/${id}/confirm/`, payload),
  discardCaptureReview: (id: number) => post(`/api/finance/capture-review/${id}/discard/`, {}),

  getAnalyses: (opts?: {
    kind?: FinanceAnalysisKind;
    days?: number;
  }): Promise<FinanceAnalysis[]> => {
    const params = new URLSearchParams();
    if (opts?.kind) params.set('kind', opts.kind);
    if (opts?.days) params.set('days', String(opts.days));
    const qs = params.toString();
    return get(`/api/finance/analyses/${qs ? `?${qs}` : ''}`);
  },
  retryAnalysis: (id: number): Promise<{ detail: string; analysis: FinanceAnalysis }> =>
    post(`/api/finance/analyses/${id}/retry/`, {}),
};
