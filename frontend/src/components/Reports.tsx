import React, { useEffect, useState } from 'react';
import { Printer } from 'lucide-react';
import { money } from '../utils';

interface ReportsProps {
  request: (url: string, opts?: any, token?: string) => Promise<any>;
  token: string;
  summary: { income: string; expenses: string; surplus: string; unpaid_bills: string };
}

export default function Reports({ request, token, summary }: ReportsProps) {
  const [tb, setTb] = useState<any>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    request('/api/reports/trial-balance', {}, token).then(setTb).catch((e: any) => setErr(e.message));
  }, [request, token]);

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">FINANCIAL STATEMENTS</span>
          <h1>Reports</h1>
          <p>
            Income and expenditure overview, outstanding bills and ledger trial balance.
          </p>
        </div>
        <button className="secondary" onClick={() => window.print()}>
          <Printer size={15} /> Print
        </button>
      </div>
      <div className="stats three">
        <div className="stat-card">
          <span>INCOME</span>
          <strong>{money(summary.income)}</strong>
        </div>
        <div className="stat-card">
          <span>EXPENDITURE</span>
          <strong>{money(summary.expenses)}</strong>
        </div>
        <div className="stat-card featured">
          <span>SURPLUS / (DEFICIT)</span>
          <strong>{money(summary.surplus)}</strong>
        </div>
      </div>
      <section className="panel report-panel">
        <div className="panel-head">
          <div>
            <h2>Trial Balance</h2>
            <p>Library-generated ledger balances</p>
          </div>
          <span className="pill">DOUBLE-ENTRY</span>
        </div>
        {err ? (
          <div className="error">{err}</div>
        ) : tb ? (
          <pre>{JSON.stringify(tb, null, 2)}</pre>
        ) : (
          <p>Loading report…</p>
        )}
      </section>
      <div className="notice">
        Income statement and balance sheet presentation should be reviewed and signed off by the
        masjid’s treasurer/accountant before relying on year-end statutory reporting.
      </div>
    </>
  );
}
