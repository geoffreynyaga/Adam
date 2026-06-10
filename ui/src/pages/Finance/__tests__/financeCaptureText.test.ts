import { normalizeFinanceCapturePaste } from '../financeCaptureText';

describe('normalizeFinanceCapturePaste', () => {
  it('keeps the useful fields and removes M-PESA boilerplate', () => {
    const raw =
      'UFA8V7NK0O Confirmed. Ksh1,749.00 paid to CHANDARANA CRYSTAL MALL. ' +
      'on 10/6/26 at 4:52 PM.New M-PESA balance is Ksh0.00. Transaction cost, ' +
      'Ksh0.00. Amount you can transact within the day is 495,981.00. ' +
      'Download My OneApp on https://saf.cx/lPKcC';

    expect(normalizeFinanceCapturePaste(raw)).toBe(
      'M-PESA UFA8V7NK0O Confirmed. Ksh1,749.00 paid to CHANDARANA CRYSTAL MALL on 10/6/26 at 4:52 PM.',
    );
  });

  it('normalizes multiple M-PESA messages in one paste', () => {
    const raw = [
      'UFA8V7NK0O Confirmed. Ksh1,749.00 paid to CHANDARANA. New M-PESA balance is Ksh10.00.',
      'UFB1A2BC3D Confirmed. Ksh400.00 sent to JANE DOE. New M-PESA balance is Ksh20.00.',
    ].join('\n');

    expect(normalizeFinanceCapturePaste(raw)).toBe(
      [
        'M-PESA UFA8V7NK0O Confirmed. Ksh1,749.00 paid to CHANDARANA.',
        'M-PESA UFB1A2BC3D Confirmed. Ksh400.00 sent to JANE DOE.',
      ].join('\n'),
    );
  });

  it('leaves ordinary finance notes unchanged', () => {
    const raw = 'Paid 1,749 for groceries at Chandarana';
    expect(normalizeFinanceCapturePaste(raw)).toBe(raw);
  });

  it('does not classify a confirmation as M-PESA without an M-PESA marker', () => {
    const raw = 'ABC12345Z9 Confirmed. Ksh1,749.00 card payment at CHANDARANA.';
    expect(normalizeFinanceCapturePaste(raw)).toBe(raw);
  });

  it('does not classify a generic bank notification as a card transaction', () => {
    const raw = 'Dear Customer, your account statement is now available in the Absa app.';
    expect(normalizeFinanceCapturePaste(raw)).toBe(raw);
  });

  it('keeps debit card details and removes bank support text', () => {
    const raw =
      'Dear Customer a Debit has been made for KES320 in Account ending XX5646 ' +
      'AT POS BREEZE BLISS             NAIROBI      KE. please call 0722130120 for any enquiries';

    expect(normalizeFinanceCapturePaste(raw)).toBe(
      'DEBIT CARD KES 320 at BREEZE BLISS NAIROBI KE. Account ending XX5646.',
    );
  });

  it('keeps credit card details and removes balance and support text', () => {
    const raw =
      'Dear Customer, transaction of KES 1485.00 has been made on your Absa card ' +
      'XXXXXXXXXXXX0453 at FENGRUI TRADING CO. Your available balance to spend is ' +
      '23683.85. Call 0722130120 for queries';

    expect(normalizeFinanceCapturePaste(raw)).toBe(
      'CREDIT CARD KES 1485.00 at FENGRUI TRADING CO. Card ending 0453.',
    );
  });

  it('normalizes mixed M-PESA and bank messages in one paste', () => {
    const raw = [
      'UFA8V7NK0O Confirmed. Ksh1,749.00 paid to CHANDARANA. New M-PESA balance is Ksh10.00.',
      'Dear Customer a Debit has been made for KES320 in Account ending XX5646 AT POS BREEZE BLISS NAIROBI KE. please call 0722130120 for any enquiries',
    ].join('\n');

    expect(normalizeFinanceCapturePaste(raw)).toBe(
      [
        'M-PESA UFA8V7NK0O Confirmed. Ksh1,749.00 paid to CHANDARANA.',
        'DEBIT CARD KES 320 at BREEZE BLISS NAIROBI KE. Account ending XX5646.',
      ].join('\n'),
    );
  });
});
