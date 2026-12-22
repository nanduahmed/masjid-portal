export type Voucher = {
  id: number;
  voucher_no: string;
  kind: string;
  status: string;
  date: string;
  amount: string;
  code: string;
  party: string;
  mode: string;
  narration: string;
  bill_status: string;
  bill_total: string;
  paid_amount: string;
  remaining: string;
  bill_no: string;
};

export type Page =
  | 'Dashboard'
  | 'Income receipts'
  | 'Expenses receipts'
  | 'Vouchers'
  | 'Members'
  | 'Reports'
  | 'Settings';

export type Mode = 'INCOME' | 'EXPENSE';
