import React from 'react';

interface SettingsProps {
  coa: any[];
}

export default function Settings({ coa }: SettingsProps) {
  return (
    <section className="panel settings">
      <span className="eyebrow">SYSTEM CONFIGURATION</span>
      <h1>Settings</h1>
      <div className="setting-row">
        <div>
          <b>Financial year</b>
          <p>April – March (Indian financial year)</p>
        </div>
        <span>Apr–Mar</span>
      </div>
      <div className="setting-row">
        <div>
          <b>Currency</b>
          <p>Indian Rupee</p>
        </div>
        <span>₹ INR</span>
      </div>
      <div className="setting-row">
        <div>
          <b>80G acknowledgement wording</b>
          <p>Not enabled. Receipts use a plain donation acknowledgement.</p>
        </div>
        <span className="pill">OFF</span>
      </div>
      <div className="setting-row">
        <div>
          <b>Bill photo storage</b>
          <p>Private signed uploads; configure Cloudinary environment variables.</p>
        </div>
        <span className="pill">{coa.length ? 'OPTIONAL' : ''}</span>
      </div>
      <div className="setting-row">
        <div>
          <b>Accounting library</b>
          <p>python-accounting, pinned upstream commit 4c698eab</p>
        </div>
        <span className="pill">ACTIVE</span>
      </div>
    </section>
  );
}
