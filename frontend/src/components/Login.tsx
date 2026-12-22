import React from 'react';

interface LoginProps {
  loginToken: string;
  setLoginToken: (v: string) => void;
  err: string;
  onLogin: (e: React.FormEvent) => Promise<void>;
}

export default function Login({ loginToken, setLoginToken, err, onLogin }: LoginProps) {
  return (
    <div className="login">
      <div className="login-card">
        <div className="mark">M</div>
        <span className="eyebrow">MASJID ADMINISTRATION</span>
        <h1>Finance, clearly.</h1>
        <p>Secure access to income receipts, expense vouchers and reports.</p>
        {err && <div className="error">{err}</div>}
        <form onSubmit={onLogin}>
          <label>
            Admin access token
            <input
              name="token"
              type="password"
              required
              value={loginToken}
              onChange={(e) => setLoginToken(e.target.value)}
              placeholder="Enter your admin token"
              autoComplete="current-password"
            />
          </label>
          <button className="primary wide">
            Sign in <span>→</span>
          </button>
        </form>
        <small>Set ADMIN_TOKEN in your deployment environment.</small>
      </div>
      <div className="login-art">
        <div className="sun"></div>
        <div className="quote">
          Trust is built<br />
          one clear record<br />
          at a time.
        </div>
        <div className="art-note">MASJID FINANCE · INDIA</div>
      </div>
    </div>
  );
}
