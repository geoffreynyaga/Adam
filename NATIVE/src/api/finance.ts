import { get, post, patch, del } from './utils';

export interface FinanceCycle {
  id: number;
  cycle_start_date: string;
  cycle_end_date: string;
  status: 'open' | 'closed';
  opening_balance_kes: string;
  expected_income_kes: string;
  actual_income_kes: string;
  closed_at: string | null;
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

export type TransactionDirection = 'in' | 'out';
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

export interface Transaction {
  id: number;
  cycle: number;
  envelope: number | null;
  context: number | null;
  direction: TransactionDirection;
  status: TransactionStatus;
  amount_kes: string;
  occurred_at: string;
  payment_method: string;
  counterparty: string;
  counterparty_contact: number | null;
  note: string;
  mood: MoodTag;
  income_source: string;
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

export interface CreateTransactionPayload {
  direction: TransactionDirection;
  status?: TransactionStatus;
  amount_kes: string;
  occurred_at?: string;
  payment_method?: string;
  envelope?: number | null;
  context?: number | null;
  counterparty?: string;
  counterparty_contact?: number | null;
  note?: string;
  location_class?: 'at_home' | 'out_of_home' | 'unknown';
  alcohol_involved?: boolean;
  social_context?: string;
  mood?: MoodTag;
  income_source?: string;
  is_cash_advance?: boolean;
}

export const UnlockFinanceAPI = (pin: string) =>
  post<{ unlocked: boolean }>(`/api/finance/pin/unlock/`, { pin });

export const GetCurrentCycleAPI = () => get<FinanceCycle>(`/api/finance/cycles/current/`);

export const GetTransactionsAPI = (cycleId?: number) =>
  get<Transaction[]>(`/api/finance/transactions/${cycleId ? `?cycle=${cycleId}` : ''}`);

export const CreateTransactionAPI = (data: CreateTransactionPayload) =>
  post<Transaction>(`/api/finance/transactions/`, data);

export const UpdateTransactionAPI = (id: number, data: Partial<CreateTransactionPayload>) =>
  patch<Transaction>(`/api/finance/transactions/${id}/`, data);

export const DeleteTransactionAPI = (id: number) =>
  del(`/api/finance/transactions/${id}/`);

export const GetEnvelopesAPI = () => get<Envelope[]>(`/api/finance/envelopes/`);

export const GetCommitmentsAPI = () => get<FinancialCommitment[]>(`/api/finance/commitments/`);

export const CreateCommitmentAPI = (data: Partial<FinancialCommitment>) =>
  post<FinancialCommitment>(`/api/finance/commitments/`, data);

export const UpdateCommitmentAPI = (id: number, data: Partial<FinancialCommitment>) =>
  patch<FinancialCommitment>(`/api/finance/commitments/${id}/`, data);

export const GetIncomeSourcesAPI = () => get<IncomeSourceOption[]>(`/api/finance/income-sources/`);

export const GetSocialContextsAPI = () =>
  get<SocialContextOption[]>(`/api/finance/social-contexts/`);

export const GetRunwayAPI = () => get<RunwaySnapshot>(`/api/finance/runway/today/`);

export interface BatchCaptureResult {
  capture_type: 'batch';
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

export const BatchFinanceCaptureAPI = (params: {
  raw: string;
  job_context?: string;
  cycle_id?: number;
  source: 'voice' | 'web' | 'bulk';
  is_voice?: boolean;
}) => post<BatchCaptureResult>('/api/finance/transactions/capture/batch/', params);
