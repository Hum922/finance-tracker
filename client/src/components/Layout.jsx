import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../auth.jsx';
import ReminderNotifications from './ReminderNotifications.jsx';

const links = [
  { to: '/', label: 'Dashboard', end: true, icon: 'grid' },
  { to: '/income', label: 'Income', icon: 'wallet' },
  { to: '/expenses', label: 'Expenses', icon: 'receipt' },
  { to: '/investments', label: 'Investments & Savings', icon: 'chart-pie' },
  { to: '/loans', label: 'Loans', icon: 'banknote' },
  { to: '/settings', label: 'Settings', icon: 'settings' },
  { to: '/users', label: 'User Management', icon: 'users', admin: true },
];

function Icon({ name, size = 20 }) {
  const paths = {
    grid: <><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><rect x="14" y="14" width="7" height="7" rx="1.5" /></>,
    wallet: <><path d="M20 8V5a2 2 0 0 0-2-2H5a3 3 0 0 0 0 6h15v11H5a3 3 0 0 1-3-3V6" /><path d="M20 12h-4a2 2 0 0 0 0 4h4" /><path d="M16 14h.01" /></>,
    receipt: <><path d="M4 2v20l2-1 2 1 2-1 2 1 2-1 2 1 2-1 2 1V2l-2 1-2-1-2 1-2-1-2 1-2-1-2 1z" /><path d="M8 8h8M8 12h8M8 16h4" /></>,
    'chart-pie': <><path d="M21.2 15.9A10 10 0 1 1 8 2.8" /><path d="M22 12A10 10 0 0 0 12 2v10z" /></>,
    banknote: <><rect x="2" y="6" width="20" height="12" rx="2" /><circle cx="12" cy="12" r="2" /><path d="M6 12h.01M18 12h.01" /></>,
    settings: <><circle cx="12" cy="12" r="3" /><path d="m19.4 15 .1.1 1.2.9-1.2 2.1-1.4-.6a8 8 0 0 1-1.7 1l-.2 1.5h-2.4l-.3-1.5a8 8 0 0 1-1.8-1l-1.4.6-1.2-2.1 1.2-.9a7 7 0 0 1 0-2l-1.2-.9 1.2-2.1 1.4.6a8 8 0 0 1 1.8-1l.3-1.5h2.4l.2 1.5a8 8 0 0 1 1.7 1l1.4-.6 1.2 2.1-1.2.9a7 7 0 0 1 0 2Z" transform="translate(-1 -1)" /></>,
    users: <><path d="M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" /><circle cx="10" cy="7" r="4" /><path d="M20 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8" /></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16" /></>,
    close: <><path d="m18 6-12 12M6 6l12 12" /></>,
    collapse: <path d="m15 18-6-6 6-6" />,
    expand: <path d="m9 18 6-6-6-6" />,
    logout: <><path d="M10 17l5-5-5-5M15 12H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" /></>,
    chevron: <path d="m9 18 6-6-6-6" />,
  };
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">{paths[name]}</svg>;
}

export default function Layout() {
  const { user, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const visibleLinks = links.filter((link) => !link.admin || user.role === 'admin');

  const closeMobile = () => setMobileOpen(false);

  return (
    <div className={`shell${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' mobile-open' : ''}`}>
      <ReminderNotifications userId={user.id} />
      {mobileOpen && <button className="nav-scrim" aria-label="Close navigation" onClick={closeMobile} />}
      <aside className="sidebar" id="primary-navigation" aria-label="Main navigation">
        <div className="sidebar-top">
          <Link className="brand" to="/" aria-label="Elyon 360 home"><span className="brand-mark">E</span><span className="brand-name">Elyon 360</span></Link>
          <button className="icon-button mobile-close" aria-label="Close navigation" onClick={closeMobile}><Icon name="close" /></button>
          <button className="icon-button collapse-toggle" aria-label={collapsed ? 'Expand navigation' : 'Collapse navigation'} aria-pressed={collapsed} onClick={() => setCollapsed(!collapsed)}><Icon name={collapsed ? 'expand' : 'collapse'} /></button>
        </div>
        <div className="nav-caption">WORKSPACE</div>
        <nav className="nav-links">
          {visibleLinks.map((link) => (
            <NavLink key={link.to} to={link.to} end={link.end} title={collapsed ? link.label : undefined} onClick={closeMobile} className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}>
              <span className="nav-icon"><Icon name={link.icon} /></span>
              <span className="nav-label">{link.label}</span>
              <span className="nav-chevron"><Icon name="chevron" size={16} /></span>
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="profile-row">
            <span className="avatar" aria-hidden="true">{user.name?.trim()?.charAt(0)?.toUpperCase() || 'U'}</span>
            <span className="profile-copy"><strong>{user.name}</strong><span>{user.email}</span></span>
          </div>
          <button className="signout-button" onClick={logout} title={collapsed ? 'Sign out' : undefined}><Icon name="logout" /><span className="nav-label">Sign out</span></button>
        </div>
      </aside>
      <main className="main-area">
        <header className="mobile-bar">
          <button className="icon-button" aria-label="Open navigation" aria-expanded={mobileOpen} aria-controls="primary-navigation" onClick={() => setMobileOpen(true)}><Icon name="menu" /></button>
          <Link className="mobile-brand" to="/">Elyon 360</Link>
          <span className="mobile-avatar" aria-label={user.name}>{user.name?.trim()?.charAt(0)?.toUpperCase() || 'U'}</span>
        </header>
        <div className="content"><Outlet /></div>
      </main>
    </div>
  );
}
