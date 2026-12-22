import React from 'react';
import {
  LayoutDashboard,
  ArrowDownLeft,
  ArrowUpRight,
  Users,
  BarChart3,
  Settings,
  ReceiptText,
  X,
  LogOut,
} from 'lucide-react';
import { Page, Mode } from '../types';

const ICONS: Record<string, React.ComponentType<{ size?: number }>> = {
  LayoutDashboard,
  ArrowDownLeft,
  ArrowUpRight,
  Users,
  BarChart3,
  Settings,
  ReceiptText,
};

interface SidebarProps {
  page: Page;
  mobile: boolean;
  setMobile: (open: boolean) => void;
  setMode: (mode: Mode) => void;
  nav: (name: Page) => void;
  onSignout: () => void;
}

export default function Sidebar({ page, mobile, setMobile, setMode, nav, onSignout }: SidebarProps) {
  const navs: [string, string][] = [
    ['Dashboard', 'LayoutDashboard'],
    ['Income receipts', 'ArrowDownLeft'],
    ['Expenses receipts', 'ArrowUpRight'],
    ['Vouchers', 'ReceiptText'],
    ['Members', 'Users'],
    ['Reports', 'BarChart3'],
    ['Settings', 'Settings'],
  ];

  const now = new Date();
  const financialYear =
    now.getMonth() < 3
      ? `${now.getFullYear() - 1}–${now.getFullYear()}`
      : `${now.getFullYear()}–${now.getFullYear() + 1}`;

  return (
    <aside className={`sidebar ${mobile ? 'open' : ''}`}>
      <div className="brand">
        <div className="brand-icon">M</div>
        <div>
          <strong>Masjid Finance</strong>
          <small>ADMIN PORTAL</small>
        </div>
        <button className="mobile-close" onClick={() => setMobile(false)}>
          <X size={18} />
        </button>
      </div>
      <div className="nav-label">WORKSPACE</div>
      {navs.map(([name, iconName]) => {
        const Icon = ICONS[iconName];
        const active = page === name;
        return (
          <button
            key={name}
            className={`nav-item ${active ? 'active' : ''}`}
            onClick={() => {
              if (name === 'Income receipts') setMode('INCOME');
              if (name === 'Expenses receipts') setMode('EXPENSE');
              nav(name as Page);
            }}
          >
            <Icon size={18} />
            <span>{name}</span>
            {name === 'Income receipts' && <i className="nav-dot" />}
          </button>
        );
      })}
      <div className="side-bottom">
        <div className="fy-card">
          <span>FINANCIAL YEAR</span>
          <strong>{financialYear}</strong>
          <small>April — March · INR</small>
        </div>
        <button className="nav-item logout" onClick={onSignout}>
          <LogOut size={17} /> Sign out
        </button>
        <div className="version">Ledger powered by python-accounting</div>
      </div>
    </aside>
  );
}
