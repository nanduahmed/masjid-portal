import React, { useEffect, useState } from 'react';
import { Menu } from 'lucide-react';
import { API_BASE, request, UnauthorizedError } from './api';
import { money } from './utils';
import { Voucher, Page, Mode } from './types';
import Login from './components/Login';
import Sidebar from './components/Sidebar';
import Dashboard from './components/Dashboard';
import FinanceForm from './components/FinanceForm';
import VoucherTable from './components/VoucherTable';
import Members from './components/Members';
import Reports from './components/Reports';
import Settings from './components/Settings';
import './style.css';

export default function App() {
  const [token, setToken] = useState(localStorage.getItem('masjid-token') || '');
  const [loginToken, setLoginToken] = useState('');
  const [page, setPage] = useState<Page>('Dashboard');
  const [vouchers, setVouchers] = useState<Voucher[]>([]);
  const [summary, setSummary] = useState({
    income: '0',
    expenses: '0',
    surplus: '0',
    unpaid_bills: '0',
  });
  const [coa, setCoa] = useState<any[]>([]);
  const [mode, setMode] = useState<Mode>('INCOME');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<any>({
    date: new Date().toISOString().slice(0, 10),
    mode: 'Cash',
    deposit_code: '1020',
    paid_from: '1020',
    head_code: '5010',
    amount: '',
    donor: '',
    payee: '',
    narration: '',
    anonymous: false,
    paid: true,
    lines: [{ head_code: '4010', amount: '' }],
    bill_no: '',
    due_date: '',
    tag: '',
  });

  async function refresh() {
    if (!token) return;
    try {
      const [v, s, c] = await Promise.all([
        request('/api/vouchers', {}, token),
        request('/api/reports/summary', {}, token),
        request('/api/coa', {}, token),
      ]);
      setVouchers(v);
      setSummary(s);
      setCoa(c);
      setErr('');
    } catch (e: any) {
      if (e instanceof UnauthorizedError) {
        setToken('');
        setErr('Session expired. Please sign in again.');
      } else {
        setErr(e.message);
      }
    }
  }

  useEffect(() => {
    refresh();
  }, [token]);

  function nav(name: Page) {
    setPage(name);
    setMobile(false);
    setErr('');
  }

  function signout() {
    localStorage.removeItem('masjid-token');
    setToken('');
    setPage('Dashboard');
    setErr('');
  }
  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      if (mode === 'INCOME') {
        const lines = form.lines.filter((l: any) => Number(l.amount) > 0);
        if (!lines.length) throw Error('Enter an amount');
        await request('/api/income', {
          method: 'POST',
          body: JSON.stringify({ ...form, lines }),
        }, token);
      } else {
        await request('/api/expenses', {
          method: 'POST',
          body: JSON.stringify(form),
        }, token);
      }
      setForm({
        ...form,
        amount: '',
        narration: '',
        donor: '',
        payee: '',
        bill_no: '',
        lines: [{ head_code: '4010', amount: '' }],
      });
      await refresh();
      setPage('Vouchers');
    } catch (e: any) {
      if (e instanceof UnauthorizedError) {
        setToken('');
        setErr('Session expired. Please sign in again.');
      } else {
        setErr(e.message);
      }
    } finally {
      setBusy(false);
    }
  }

  async function payBill(v: Voucher) {
    const amount = prompt(`Balance due ${money(v.remaining)}. Payment amount:`);
    if (!amount) return;
    try {
      await request(
        `/api/bills/${v.id}/payments`,
        {
          method: 'POST',
          body: JSON.stringify({
            date: new Date().toISOString().slice(0, 10),
            amount,
            mode: 'Cash',
            paid_from: '1020',
          }),
        },
        token,
      );
      await refresh();
    } catch (e: any) {
      if (e instanceof UnauthorizedError) {
        setToken('');
        setErr('Session expired. Please sign in again.');
      } else {
        setErr(e.message);
      }
    }
  }

  async function voidVoucher(v: Voucher) {
    const reason = prompt('Reason for reversal?');
    if (!reason) return;
    try {
      await request(
        `/api/vouchers/${v.id}/void`,
        { method: 'POST', body: JSON.stringify({ reason }) },
        token,
      );
      await refresh();
    } catch (e: any) {
      if (e instanceof UnauthorizedError) {
        setToken('');
        setErr('Session expired. Please sign in again.');
      } else {
        setErr(e.message);
      }
    }
  }

  async function login(e: React.FormEvent) {
    e.preventDefault();
    setErr('');
    const val = loginToken.trim();
    if (!val) {
      setErr('Enter your access token.');
      return;
    }
    try {
      const r = await fetch(`${API_BASE}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ admin_token: val }),
      });
      if (!r.ok) {
        const data = await r.json().catch(() => ({}));
        throw Error(data.detail || `Sign-in check failed (${r.status}).`);
      }
      const data = await r.json();
      localStorage.setItem('masjid-token', data.access_token);
      setToken(data.access_token);
      setErr('');
    } catch (e: any) {
      setErr(e.message || 'Could not reach the finance service. Please try again.');
    }
  }

  if (!token) {
    return (
      <Login
        loginToken={loginToken}
        setLoginToken={setLoginToken}
        err={err}
        onLogin={login}
      />
    );
  }

  const navs: [string, string][] = [
    ['Dashboard', 'LayoutDashboard'],
    ['Income receipts', 'ArrowDownLeft'],
    ['Expenses receipts', 'ArrowUpRight'],
    ['Vouchers', 'ReceiptText'],
    ['Members', 'Users'],
    ['Reports', 'BarChart3'],
    ['Settings', 'Settings'],
  ];

  const filtered = vouchers.filter((v) =>
    `${v.voucher_no} ${v.party} ${v.code} ${v.narration}`
      .toLowerCase()
      .includes(search.toLowerCase()),
  );

  return (
    <div className="shell">
      <Sidebar
        page={page}
        mobile={mobile}
        setMobile={setMobile}
        setMode={setMode}
        nav={nav}
        onSignout={signout}
      />
      {mobile && <div className="scrim" onClick={() => setMobile(false)} />}
      <main className="main">
        <header className="topbar">
          <button className="hamb" onClick={() => setMobile(true)}>
            <Menu />
          </button>
          <div className="crumb">
            Finance <span>/</span> <b>{page}</b>
          </div>
          <div className="top-actions">
            <span className="date-chip">
              {new Date().toLocaleDateString('en-IN', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
              })}
            </span>
            <div className="avatar">M</div>
          </div>
        </header>
        <div className="content">
          {err && (
            <div className="error">
              {err}<button onClick={() => setErr('')}>×</button>
            </div>
          )}
          {page === 'Dashboard' && (
            <Dashboard
              vouchers={vouchers}
              summary={summary}
              onNewIncome={() => {
                setMode('INCOME');
                setPage('Income receipts');
              }}
              onNewExpense={() => {
                setMode('EXPENSE');
                setPage('Expenses receipts');
              }}
              onAllVouchers={() => setPage('Vouchers')}
              onVoid={voidVoucher}
              onPay={payBill}
            />
          )}
          {(page === 'Income receipts' || page === 'Expenses receipts') && (
            <FinanceForm
              form={form}
              setForm={setForm}
              mode={mode}
              setMode={setMode}
              coa={coa}
              busy={busy}
              onSubmit={submit}
            />
          )}
          {page === 'Vouchers' && (
            <>
              <div className="page-heading">
                <div>
                  <span className="eyebrow">YOUR RECORDS</span>
                  <h1>Vouchers</h1>
                  <p>Search, review, print or reverse a posted record.</p>
                </div>
              </div>
              <section className="panel">
                <div className="table-tools">
                  <div className="search">
                    <input
                      placeholder="Search voucher, name or head"
                      value={search}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                  </div>
                  <button className="secondary" onClick={() => window.print()}>
                    Print list
                  </button>
                </div>
                <VoucherTable rows={filtered} onVoid={voidVoucher} onPay={payBill} />
              </section>
            </>
          )}
          {page === 'Members' && <Members token={token} />}
          {page === 'Reports' && <Reports request={request} token={token} summary={summary} />}
          {page === 'Settings' && <Settings coa={coa} />}
        </div>
      </main>
    </div>
  );
}

