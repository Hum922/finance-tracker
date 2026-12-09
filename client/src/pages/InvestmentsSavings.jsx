import { useEffect, useState } from 'react';
import ResourcePage from '../components/ResourcePage.jsx';
import SectionIcon from '../components/SectionIcon.jsx';
import { api, money, pct } from '../api.js';
import { useAuth } from '../auth.jsx';

const TYPES = ['stocks', 'bonds', 'mutual fund', 'ETF', 'crypto', 'real estate', 'business', 'other'];
const today = () => new Date().toISOString().slice(0, 10);

export default function InvestmentsSavings() {
  const { user } = useAuth();
  const [tab, setTab] = useState('investments');
  const [defaultReminderTime, setDefaultReminderTime] = useState('09:00');
  useEffect(() => { api.get('/settings/reminders').then((settings) => setDefaultReminderTime(settings.reminderTime || '09:00')).catch(() => {}); }, []);
  const m = (n) => money(n, user.currency);

  return (
    <>
      <h1 className="page-title"><SectionIcon name="investments" size={22} />Investments &amp; Savings</h1>
      <div className="tabs">
        <button className={tab === 'investments' ? 'on' : ''} onClick={() => setTab('investments')}><SectionIcon name="investments" />Investments</button>
        <button className={tab === 'savings' ? 'on' : ''} onClick={() => setTab('savings')}><SectionIcon name="savings" />Savings</button>
      </div>

      {tab === 'investments' ? (
        <ResourcePage
          embedded
          key="inv"
          title="Portfolio"
          titleIcon="investments"
          endpoint="/investments"
          addLabel="Add investment"
          defaults={{ type: 'stocks', start_date: today() }}
          fields={[
            { name: 'name', label: 'Name', required: true },
            { name: 'type', label: 'Type', type: 'select', options: TYPES },
            { name: 'amount_invested', label: 'Amount invested', type: 'number', required: true },
            { name: 'current_value', label: 'Current value', type: 'number', required: true },
            { name: 'start_date', label: 'Start date', type: 'date' },
            { name: 'notes', label: 'Notes' },
          ]}
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'type', label: 'Type' },
            { key: 'amount_invested', label: 'Invested', num: true, render: (r) => m(r.amount_invested) },
            { key: 'current_value', label: 'Value now', num: true, render: (r) => m(r.current_value) },
            {
              key: 'ret', label: 'Return', num: true,
              render: (r) => {
                const p = r.amount_invested ? ((r.current_value - r.amount_invested) / r.amount_invested) * 100 : 0;
                return <span className={p >= 0 ? 'pos' : 'neg'}>{p >= 0 ? '+' : ''}{pct(p)}</span>;
              },
            },
            {
              key: 'alloc', label: 'Share of portfolio', num: true,
              render: (r, rows) => {
                const total = rows.reduce((s, x) => s + x.current_value, 0);
                return pct(total ? (r.current_value / total) * 100 : 0);
              },
            },
          ]}
          summary={(rows) => {
            const inv = rows.reduce((s, r) => s + r.amount_invested, 0);
            const val = rows.reduce((s, r) => s + r.current_value, 0);
            const p = inv ? ((val - inv) / inv) * 100 : 0;
            return (
              <>
                <div className="stat"><span>Invested</span><strong>{m(inv)}</strong></div>
                <div className="stat"><span>Current value</span><strong>{m(val)}</strong></div>
                <div className="stat"><span>Overall return</span><strong className={p >= 0 ? 'pos' : 'neg'}>{p >= 0 ? '+' : ''}{pct(p)}</strong></div>
              </>
            );
          }}
        />
      ) : (
        <ResourcePage
          embedded
          key="sav"
          title="Savings goals"
          titleIcon="savings"
          endpoint="/savings"
          addLabel="Add savings account"
          defaults={{ reminder_time: defaultReminderTime }}
          fields={[
            { name: 'name', label: 'Name', required: true },
            { name: 'current_amount', label: 'Saved so far', type: 'number', required: true },
            { name: 'target_amount', label: 'Target', type: 'number' },
            { name: 'target_date', label: 'Savings goal date (reminder)', type: 'date', nullable: true },
            { name: 'reminder_time', label: 'Reminder time (Nairobi)', type: 'time', required: true },
            { name: 'interest_rate', label: 'Interest rate (%)', type: 'number' },
          ]}
          columns={[
            { key: 'name', label: 'Name' },
            { key: 'target_date', label: 'Goal date' },
            { key: 'reminder_time', label: 'Reminder time', render: (row) => String(row.reminder_time || '').slice(0, 5) },
            { key: 'current_amount', label: 'Saved', num: true, render: (r) => m(r.current_amount) },
            { key: 'target_amount', label: 'Target', num: true, render: (r) => (r.target_amount ? m(r.target_amount) : '—') },
            { key: 'progress', label: 'Progress', num: true, render: (r) => (r.target_amount ? pct((r.current_amount / r.target_amount) * 100) : '—') },
            { key: 'interest_rate', label: 'Interest', num: true, render: (r) => pct(r.interest_rate) },
          ]}
          summary={(rows) => (
            <div className="stat"><span>Total savings</span><strong>{m(rows.reduce((s, r) => s + r.current_amount, 0))}</strong></div>
          )}
        />
      )}
    </>
  );
}
