import React from 'react';
import { Plus, ArrowDownLeft, ArrowUpRight, Wallet, ReceiptText } from 'lucide-react';
import { money } from '../utils';
import { Voucher } from '../types';
import VoucherTable from './VoucherTable';

interface DashboardProps {
  vouchers: Voucher[];
  summary: { income: string; expenses: string; surplus: string; unpaid_bills: string };
  onNewIncome: () => void;
  onNewExpense: () => void;
  onAllVouchers: () => void;
  onVoid: (v: Voucher) => void;
  onPay: (v: Voucher) => void;
}

export default function Dashboard({
  vouchers,
  summary,
  onNewIncome,
  onNewExpense,
  onAllVouchers,
  onVoid,
  onPay,
}: DashboardProps) {
  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">YOUR FINANCIAL OVERVIEW</span>
          <h1>
            Good day. <span className="wave">✳</span>
          </h1>
          <p>A calm, clear view of your masjid’s finances.</p>
        </div>
        <button className="primary" onClick={onNewIncome}>
          <Plus size={17} /> New receipt
        </button>
      </div>
      <div className="stats">
        <div className="stat-card featured">
          <div className="stat-top">
            <span>INCOME RECEIVED</span>
            <div className="stat-icon"><ArrowDownLeft size={17} /></div>
          </div>
          <strong>{money(summary.income)}</strong>
          <small>Posted receipts this FY</small>
          <div className="stat-line" />
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>EXPENSES RECORDED</span>
            <div className="stat-icon sand"><ArrowUpRight size={17} /></div>
          </div>
          <strong>{money(summary.expenses)}</strong>
          <small>Posted expense vouchers</small>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>FUND SURPLUS</span>
            <div className="stat-icon blue"><Wallet size={17} /></div>
          </div>
          <strong>{money(summary.surplus)}</strong>
          <small>Income less expenses</small>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span>UNPAID BILLS</span>
            <div className="stat-icon rose"><ReceiptText size={17} /></div>
          </div>
          <strong>{money(summary.unpaid_bills)}</strong>
          <small>Outstanding payable balance</small>
        </div>
      </div>
      <div className="quick-grid">
        <button className="quick-card green" onClick={onNewIncome}>
          <div className="quick-icon"><ArrowDownLeft /></div>
          <div>
            <span>RECORD MONEY IN</span>
            <h3>Income receipts</h3>
            <p>Donations, collections & rental income</p>
          </div>
          <b>↗</b>
        </button>
        <button className="quick-card peach" onClick={onNewExpense}>
          <div className="quick-icon"><ArrowUpRight /></div>
          <div>
            <span>RECORD MONEY OUT</span>
            <h3>Expenses receipts</h3>
            <p>Payments, bills & supplier dues</p>
          </div>
          <b>↗</b>
        </button>
      </div>
      <section className="panel">
        <div className="panel-head">
          <div>
            <h2>Recent activity</h2>
            <p>Your latest posted records</p>
          </div>
          <button className="text-btn" onClick={onAllVouchers}>
            All vouchers →
          </button>
        </div>
        <VoucherTable rows={vouchers.slice(0, 5)} onVoid={onVoid} onPay={onPay} />
      </section>
    </>
  );
}
