import React from 'react';
import { Printer } from 'lucide-react';
import { money } from '../utils';
import { Voucher } from '../types';

interface VoucherTableProps {
  rows: Voucher[];
  onVoid: (v: Voucher) => void;
  onPay: (v: Voucher) => void;
}

export default function VoucherTable({ rows, onVoid, onPay }: VoucherTableProps) {
  return (
    <div className="table-wrap">
      <table>
        <thead>
          <tr>
            <th>VOUCHER</th>
            <th>DATE</th>
            <th>PARTY / HEAD</th>
            <th>STATUS</th>
            <th className="right">AMOUNT</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          {rows.map((v) => (
            <tr key={v.id}>
              <td>
                <b className="voucher-no">{v.voucher_no}</b><small>
                  {v.kind === 'INCOME'
                    ? 'Income receipt'
                    : v.kind === 'PAYMENT'
                    ? 'Bill payment'
                    : 'Expense receipt'}
                </small>
              </td>
              <td>
                {new Date(v.date + 'T12:00').toLocaleDateString('en-IN', {
                  day: '2-digit',
                  month: 'short',
                  year: 'numeric',
                })}
              </td>
              <td>
                <b>{v.party || '—'}</b><small>{v.code} · {v.narration || v.bill_no || '—'}</small>
              </td>
              <td>
                <span
                  className={`pill ${
                    v.status === 'CANCELLED' ? 'red' : v.bill_status === 'UNPAID' ? 'amber' : ''
                  }`}
                >
                  {v.status === 'CANCELLED' ? 'REVERSED' : v.bill_status || v.status}
                </span>
                {v.bill_status === 'PARTIAL' && <small>Due {money(v.remaining)}</small>}
              </td>
              <td className="right amount">{money(v.amount)}</td>
              <td className="actions">
                {(v.bill_status === 'UNPAID' || v.bill_status === 'PARTIAL') && (
                  <button className="tiny" onClick={() => onPay(v)}>
                    Pay
                  </button>
                )}
                {v.status === 'POSTED' && (
                  <button className="tiny ghost" onClick={() => onVoid(v)}>
                    Reverse
                  </button>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && (
        <div className="empty">No vouchers yet. Your records will appear here.</div>
      )}
    </div>
  );
}
