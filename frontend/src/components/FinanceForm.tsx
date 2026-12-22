import React from 'react';
import { Plus } from 'lucide-react';
import { Mode } from '../types';

interface FinanceFormProps {
  form: any;
  setForm: (v: any) => void;
  mode: Mode;
  setMode: (m: Mode) => void;
  coa: any[];
  busy: boolean;
  onSubmit: (e: React.FormEvent) => Promise<void>;
}

export default function FinanceForm({
  form,
  setForm,
  mode,
  setMode,
  coa,
  busy,
  onSubmit,
}: FinanceFormProps) {
  const isIncome = mode === 'INCOME';

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">{isIncome ? 'MONEY RECEIVED' : 'MONEY SPENT'}</span>
          <h1>{isIncome ? 'Income receipts' : 'Expenses receipts'}</h1>
          <p>
            {isIncome
              ? 'Record a donation or collection. Every receipt gets a unique FY number.'
              : 'Record a payment or track a supplier bill, including partial payments.'}
          </p>
        </div>
      </div>
      <div className="form-layout">
        <form className="panel form-panel" onSubmit={onSubmit}>
          <h2>{isIncome ? 'New income receipt' : 'New expense voucher'}</h2>
          <p className="muted">Fields marked * are required.</p>
          <div className="form-grid">
            <label>
              Date *<input
                type="date"
                value={form.date}
                onChange={(e) => setForm({ ...form, date: e.target.value })}
                required
              />
            </label>
            {isIncome ? (
              <label>
                Payment mode *
                <select
                  value={form.mode}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      mode: e.target.value,
                      deposit_code:
                        e.target.value === 'Cash'
                          ? '1020'
                          : e.target.value === 'UPI'
                          ? '1010.1'
                          : '1010',
                    })
                  }
                >
                  <option>Cash</option>
                  <option>UPI</option>
                  <option>Bank</option>
                </select>
              </label>
            ) : (
              <label>
                Expense head *
                <select
                  value={form.head_code}
                  onChange={(e) => setForm({ ...form, head_code: e.target.value })}
                >
                  {coa.filter((c: any) => c.group === 'Expense').map((c: any) => (
                    <option value={c.code} key={c.code}>
                      {c.code} · {c.label}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>
          {isIncome ? (
            <>
              <div className="form-grid donor-row">
                <label>
                  Donor name
                  <input
                    value={form.donor}
                    disabled={form.anonymous}
                    onChange={(e) => setForm({ ...form, donor: e.target.value })}
                    placeholder="Name (optional)"
                  />
                </label>
                <label className="checkline">
                  <input
                    type="checkbox"
                    checked={form.anonymous}
                    onChange={(e) =>
                      setForm({ ...form, anonymous: e.target.checked, donor: '' })
                    }
                  />
                  Anonymous donor
                </label>
              </div>
              <label>
                Received into *
                <select
                  value={form.deposit_code}
                  onChange={(e) => setForm({ ...form, deposit_code: e.target.value })}
                >
                  {coa
                    .filter((c: any) => ['Bank', 'Cash'].includes(c.group))
                    .map((c: any) => (
                      <option key={c.code} value={c.code}>
                        {c.code} · {c.label}
                      </option>
                    ))}
                </select>
              </label>
              <div className="line-head">
                <b>Income allocation</b>
                <button
                  type="button"
                  className="text-btn"
                  onClick={() =>
                    setForm({
                      ...form,
                      lines: [...form.lines, { head_code: '4030', amount: '' }],
                    })
                  }
                >
                  <Plus size={14} /> Add split
                </button>
              </div>
              {form.lines.map((l: any, i: number) => (
                <div className="split-line" key={i}>
                  <select
                    value={l.head_code}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        lines: form.lines.map((x: any, j: number) =>
                          i === j ? { ...x, head_code: e.target.value } : x
                        ),
                      })
                    }
                  >
                    {coa.filter((c: any) => c.group === 'Income').map((c: any) => (
                      <option key={c.code} value={c.code}>
                        {c.code} · {c.label}
                      </option>
                    ))}
                  </select>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="₹ Amount"
                    value={l.amount}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        lines: form.lines.map((x: any, j: number) =>
                          i === j ? { ...x, amount: e.target.value } : x
                        ),
                      })
                    }
                  />
                  {form.lines.length > 1 && (
                    <button
                      type="button"
                      className="remove"
                      onClick={() =>
                        setForm({
                          ...form,
                          lines: form.lines.filter((_: any, j: number) => i !== j),
                        })
                      }
                    >
                      ×
                    </button>
                  )}
                </div>
              ))}
              <label>
                Narration / notes
                <input
                  value={form.narration}
                  onChange={(e) => setForm({ ...form, narration: e.target.value })}
                  placeholder="Optional note"
                />
              </label>
            </>
          ) : (<>

          <div className="form-grid">
            <label>
              Payee / vendor
              <input
                value={form.payee}
                onChange={(e) => setForm({ ...form, payee: e.target.value })}
                placeholder="Vendor name"
              />
            </label>
            <label>
              Amount *
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
                placeholder="₹ 0.00"
              />
            </label>
          </div>
          <div className="form-grid">
            <label>
              Bill number
              <input
                value={form.bill_no}
                onChange={(e) => setForm({ ...form, bill_no: e.target.value })}
                placeholder="Optional"
              />
            </label>
            <label>
              Due date
              <input
                type="date"
                value={form.due_date}
                onChange={(e) => setForm({ ...form, due_date: e.target.value || null })}
              />
            </label>
          </div>
          <label>
            Bill category
            <select value={form.tag} onChange={(e) => setForm({ ...form, tag: e.target.value })}>
              <option value="">Choose (optional)</option>
              <option>Electricity</option>
              <option>Water</option>
            </select>
          </label>
          <div className="check-card">
            <label className="checkline">
              <input
                type="checkbox"
                checked={form.paid}
                onChange={(e) => setForm({ ...form, paid: e.target.checked })}
              />
              Paid now
            </label>
            {form.paid && (
              <>
                <select
                  value={form.mode}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      mode: e.target.value,
                      paid_from:
                        e.target.value === 'Cash'
                          ? '1020'
                          : e.target.value === 'UPI'
                          ? '1010.1'
                          : '1010',
                    })
                  }
                >
                  <option>Cash</option>
                  <option>UPI</option>
                  <option>Bank</option>
                </select>
                <select
                  value={form.paid_from}
                  onChange={(e) => setForm({ ...form, paid_from: e.target.value })}
                >
                  {coa
                    .filter((c: any) => ['Bank', 'Cash'].includes(c.group))
                    .map((c: any) => (
                      <option key={c.code} value={c.code}>
                        {c.code} · {c.label}
                      </option>
                    ))}
                </select>
              </>
            )}
          </div>
          <label>
            Narration
            <input
              value={form.narration}
              onChange={(e) => setForm({ ...form, narration: e.target.value })}
              placeholder="Brief reason / details"
            />
          </label>
          <div className="notice">
            Bill photos can be enabled with Cloudinary credentials. You can record this voucher
            without a photo.
          </div>
          </>)}
          <div className="form-actions">
            <button className="primary" disabled={busy}>
              {busy ? 'Saving…' : isIncome ? 'Save receipt' : 'Save expense voucher'}
            </button>
            <small>Posting is recorded in the double-entry ledger.</small>
          </div>
        </form>
        <aside className="form-aside">
          <div className="hint-card">
            <div className="hint-icon">✦</div>
            <h3>{isIncome ? 'A receipt worth keeping.' : 'Good records, less guesswork.'}</h3>
            <p>
              {isIncome
                ? 'Use split allocation if a single collection belongs to more than one income head.'
                : 'Choose “Paid now” for direct payment, or leave unticked to track a bill in Accounts Payable.'}
            </p>
          </div>
          <div className="hint-card quiet">
            <span className="eyebrow">FY NUMBERING</span>
            <h3>Sequential, every year</h3>
            <p>Receipts and vouchers use separate counters per April–March financial year.</p>
          </div>
        </aside>
      </div>
    </>
  );
}

