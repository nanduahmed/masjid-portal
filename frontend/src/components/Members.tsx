import React, { useEffect, useState } from 'react';
import { request } from '../api';

interface MembersProps {
  token: string;
}

export default function Members({ token }: MembersProps) {
  const [list, setList] = useState<any[]>([]);
  const [name, setName] = useState('');
  const [num, setNum] = useState('');
  const [err, setErr] = useState('');

  async function load() {
    try {
      setList(await request('/api/members', {}, token));
    } catch (e: any) {
      setErr(e.message);
    }
  }

  useEffect(() => {
    load();
  }, [token]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    try {
      setErr('');
      await request(
        '/api/members',
        { method: 'POST', body: JSON.stringify({ name, member_no: num }) },
        token,
      );
      setName('');
      setNum('');
      load();
    } catch (e: any) {
      setErr(e.message);
    }
  }

  return (
    <>
      <div className="page-heading">
        <div>
          <span className="eyebrow">SUBSCRIPTION TRACKING</span>
          <h1>Members</h1>
          <p>Maintain the member register for monthly subscription donation receipts.</p>
        </div>
      </div>
      {err && <div className="error">{err}</div>}
      <div className="form-layout">
        <form className="panel form-panel" onSubmit={add}>
          <h2>Add a member</h2>
          <label>
            Member number *<input value={num} required onChange={(e) => setNum(e.target.value)} />
          </label>
          <label>
            Full name *<input value={name} required onChange={(e) => setName(e.target.value)} />
          </label>
          <button className="primary">Add member</button>
        </form>
        <section className="panel">
          <div className="panel-head">
            <div>
              <h2>Member register</h2>
              <p>{list.length} members</p>
            </div>
          </div>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>MEMBER NO.</th>
                  <th>NAME</th>
                  <th>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {list.map((m) => (
                  <tr key={m.id}>
                    <td>{m.member_no}</td>
                    <td>
                      <b>{m.name}</b>
                    </td>
                    <td>
                      <span className="pill">{m.active ? 'ACTIVE' : 'INACTIVE'}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </div>
    </>
  );
}
