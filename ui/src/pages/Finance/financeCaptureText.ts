const CAPTURE_MESSAGE_START_PATTERN =
  /\b(?:[A-Z0-9]{8,14}\s+Confirmed\.|Dear\s+Customer\b)/gi;
const MPESA_MARKER_PATTERN = /\bM-?PESA\b/i;
const MPESA_REFERENCE_PATTERN = /^[A-Z0-9]{8,14}\s+Confirmed\./i;
const MPESA_BOILERPLATE_PATTERN =
  /\s*(?:New\s+M-?PESA\s+balance|Transaction\s+cost|Amount\s+you\s+can\s+transact|Download\s+My\s+\w*\s*App)\b/i;
const DEBIT_CARD_INDICATORS = [
  /\bDear\s+Customer\b/i,
  /\bDebit\s+has\s+been\s+made\b/i,
  /\bAccount\s+ending\b/i,
  /\bAT\s+POS\b/i,
];
const CREDIT_CARD_INDICATORS = [
  /\bDear\s+Customer\b/i,
  /\btransaction\s+of\b/i,
  /\bAbsa\s+card\b/i,
  /\bavailable\s+balance\b/i,
];
const DEBIT_CARD_PATTERN =
  /^Dear\s+Customer,?\s+a\s+Debit\s+has\s+been\s+made\s+for\s+(KES\s*[\d,]+(?:\.\d{1,2})?)\s+in\s+Account\s+ending\s+([X*\d]+\d{4})\s+AT\s+POS\s+(.+?)(?:\.\s*please\s+call\b.*)?$/i;
const CREDIT_CARD_PATTERN =
  /^Dear\s+Customer,?\s+transaction\s+of\s+(KES\s*[\d,]+(?:\.\d{1,2})?)\s+has\s+been\s+made\s+on\s+your\s+Absa\s+card\s+([X*\d]+\d{4})\s+at\s+(.+?)(?:\.\s*Your\s+available\s+balance\b.*)?$/i;

type CaptureMessageType = 'mpesa' | 'debit_card' | 'credit_card' | 'unknown';

function hasAllIndicators(text: string, indicators: RegExp[]): boolean {
  return indicators.every(indicator => indicator.test(text));
}

function classifyCaptureMessage(text: string): CaptureMessageType {
  if (MPESA_REFERENCE_PATTERN.test(text) && MPESA_MARKER_PATTERN.test(text)) {
    return 'mpesa';
  }
  if (hasAllIndicators(text, DEBIT_CARD_INDICATORS)) {
    return 'debit_card';
  }
  if (hasAllIndicators(text, CREDIT_CARD_INDICATORS)) {
    return 'credit_card';
  }
  return 'unknown';
}

function normalizeAmount(amount: string): string {
  return amount.replace(/^KES\s*/i, 'KES ');
}

function normalizeMerchant(merchant: string): string {
  return merchant.replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');
}

function visibleCardEnding(maskedNumber: string): string {
  const digits = maskedNumber.match(/\d{4}$/)?.[0];
  return digits ?? maskedNumber.toUpperCase();
}

function normalizeMpesaSegment(segment: string): string | null {
  const trimmed = segment.trim();
  const referenceMatch = trimmed.match(/^([A-Z0-9]{8,14})\s+Confirmed\.\s*/i);
  if (!referenceMatch) return null;

  const reference = referenceMatch[1].toUpperCase();
  const body = trimmed.slice(referenceMatch[0].length);
  const boilerplateIndex = body.search(MPESA_BOILERPLATE_PATTERN);
  const usefulBody = (boilerplateIndex >= 0 ? body.slice(0, boilerplateIndex) : body)
    .replace(/\s+/g, ' ')
    .replace(/\.\s+on\s+(?=\d)/i, ' on ')
    .trim()
    .replace(/[.\s]+$/, '');

  if (!usefulBody) return `M-PESA ${reference} Confirmed.`;
  return `M-PESA ${reference} Confirmed. ${usefulBody}.`;
}

function normalizeDebitCardSegment(segment: string): string | null {
  const trimmed = segment.trim();
  const debitMatch = trimmed.match(DEBIT_CARD_PATTERN);
  if (!debitMatch) return null;

  const [, amount, accountEnding, merchant] = debitMatch;
  return (
    `DEBIT CARD ${normalizeAmount(amount)} at ${normalizeMerchant(merchant)}. ` +
    `Account ending ${accountEnding.toUpperCase()}.`
  );
}

function normalizeCreditCardSegment(segment: string): string | null {
  const trimmed = segment.trim();
  const creditMatch = trimmed.match(CREDIT_CARD_PATTERN);
  if (!creditMatch) return null;

  const [, amount, maskedCard, merchant] = creditMatch;
  return (
    `CREDIT CARD ${normalizeAmount(amount)} at ${normalizeMerchant(merchant)}. ` +
    `Card ending ${visibleCardEnding(maskedCard)}.`
  );
}

function normalizeCaptureSegment(segment: string): string | null {
  switch (classifyCaptureMessage(segment)) {
    case 'mpesa':
      return normalizeMpesaSegment(segment);
    case 'debit_card':
      return normalizeDebitCardSegment(segment);
    case 'credit_card':
      return normalizeCreditCardSegment(segment);
    default:
      return null;
  }
}

/**
 * Removes balance, fee, limit and support text from known finance SMS formats.
 * Unrecognized text is returned unchanged.
 */
export function normalizeFinanceCapturePaste(text: string): string {
  const matches = Array.from(text.matchAll(CAPTURE_MESSAGE_START_PATTERN));
  if (matches.length === 0) return text;

  const pieces: string[] = [];
  const prefix = text.slice(0, matches[0].index).trim();
  if (prefix) pieces.push(prefix);

  let changed = false;
  matches.forEach((match, index) => {
    const start = match.index ?? 0;
    const end = matches[index + 1]?.index ?? text.length;
    const segment = text.slice(start, end).trim();
    const normalized = normalizeCaptureSegment(segment);
    if (normalized) {
      pieces.push(normalized);
      changed = true;
    } else if (segment) {
      pieces.push(segment);
    }
  });

  return changed ? pieces.join('\n') : text;
}
