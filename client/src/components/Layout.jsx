import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  LayoutDashboard,
  BookOpen,
  Sparkles,
  RotateCcw,
  BarChart3,
  Settings,
  PenTool,
  Menu,
  X,
} from 'lucide-react';
import PwaInstallPrompt from './PwaInstallPrompt';

const NAV_ITEMS = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, end: true },
  { to: '/lessons', label: 'My Lessons', icon: BookOpen },
  { to: '/kanji', label: 'Kanji Studio', icon: PenTool },
  { to: '/daily-practice', label: 'Daily Practice', icon: Sparkles },
  { to: '/revision', label: 'Revision', icon: RotateCcw },
  { to: '/progress', label: 'Progress', icon: BarChart3 },
  { to: '/settings', label: 'Settings', icon: Settings },
];

function SakuraEmblem({ size = 24 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <g fill="currentColor" opacity="0.9">
        <path d="M16 15C14 9 11 5.5 13.5 3.6C15 2.5 15.6 3.8 16 4.8C16.4 3.8 17 2.5 18.5 3.6C21 5.5 18 9 16 15Z" />
        <path
          d="M16 15C14 9 11 5.5 13.5 3.6C15 2.5 15.6 3.8 16 4.8C16.4 3.8 17 2.5 18.5 3.6C21 5.5 18 9 16 15Z"
          transform="rotate(72 16 16)"
        />
        <path
          d="M16 15C14 9 11 5.5 13.5 3.6C15 2.5 15.6 3.8 16 4.8C16.4 3.8 17 2.5 18.5 3.6C21 5.5 18 9 16 15Z"
          transform="rotate(144 16 16)"
        />
        <path
          d="M16 15C14 9 11 5.5 13.5 3.6C15 2.5 15.6 3.8 16 4.8C16.4 3.8 17 2.5 18.5 3.6C21 5.5 18 9 16 15Z"
          transform="rotate(216 16 16)"
        />
        <path
          d="M16 15C14 9 11 5.5 13.5 3.6C15 2.5 15.6 3.8 16 4.8C16.4 3.8 17 2.5 18.5 3.6C21 5.5 18 9 16 15Z"
          transform="rotate(288 16 16)"
        />
      </g>
      <circle cx="16" cy="16" r="2.6" fill="#fff7f8" />
    </svg>
  );
}

export default function Layout({ children }) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="app-shell">
      {/* Mobile Header */}
      <header className="mobile-topbar">
        <div className="flex items-center gap-3">
          <div className="brand-mark" style={{ width: 36, height: 36, borderRadius: 11 }}>
            <SakuraEmblem size={20} />
          </div>
          <div>
            <div className="brand-title" style={{ fontSize: '1.05rem' }}>
              N4 Kotoba
            </div>
            <div className="brand-sub" style={{ fontSize: '0.64rem' }}>
              JLPT N4 Hub
            </div>
          </div>
        </div>
        <button
          type="button"
          className="icon-btn"
          onClick={() => setDrawerOpen((v) => !v)}
          aria-label="Toggle navigation menu"
        >
          {drawerOpen ? <X size={21} /> : <Menu size={21} />}
        </button>
      </header>

      <div
        className={`mobile-overlay ${drawerOpen ? 'open' : ''}`}
        onClick={() => setDrawerOpen(false)}
      />

      {/* Sidebar */}
      <aside className={`sidebar ${drawerOpen ? 'open' : ''}`}>
        <div className="brand">
          <div className="brand-mark">
            <SakuraEmblem size={24} />
          </div>
          <div>
            <div className="brand-title">N4 Kotoba</div>
            <div className="brand-sub">Japanese Study Hub</div>
          </div>
        </div>

        <nav className="nav-list" aria-label="Main navigation">
          {NAV_ITEMS.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) => `nav-link ${isActive ? 'active' : ''}`}
              onClick={() => setDrawerOpen(false)}
            >
              <Icon size={18} strokeWidth={1.9} />
              <span>{label}</span>
            </NavLink>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className="sidebar-quote">けいぞくは ちからなり</div>
          <div className="sidebar-quote-en">Consistency is strength.</div>
        </div>
      </aside>

      {/* Main Content */}
      <div className="main-area">
        <main className="main-content">
          <PwaInstallPrompt />
          {children}
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav className="mobile-bottom-nav" aria-label="Quick navigation">
        {NAV_ITEMS.slice(0, 5).map(({ to, label, icon: Icon, end }) => (
          <NavLink
            key={to}
            to={to}
            end={end}
            className={({ isActive }) => `mobile-bottom-link ${isActive ? 'active' : ''}`}
          >
            <Icon size={18} />
            <span>{label === 'Daily Practice' ? 'Practice' : label === 'My Lessons' ? 'Lessons' : label === 'Kanji Studio' ? 'Kanji' : label}</span>
          </NavLink>
        ))}
      </nav>
    </div>
  );
}
