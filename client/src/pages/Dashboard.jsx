import { useEffect, useState } from 'react';
import { Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Link } from 'react-router-dom';
import { api, money, pct } from '../api.js';
import { useAuth } from '../auth.jsx';

const COLORS = ['#2B59C3', '#1E8E5A', '#D9902F', '#8A4FBF', '#C8412F', '#2A9DA8', '#7A8794', '#B5527A'];
const reminderKey = (item) => `${item.kind}:${item.id}:${item.date}`;

export default function Dashboard() {
  const { user } = useAuth();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [reminders, setReminders] = useState([]);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [readReminderKeys, setReadReminderKeys] = useState(() => {
    try { return JSON.parse(localStorage.getItem(`elyon-dashboard-read:${user.id}`) || '[]'); }
    catch { return []; }
  });
  const m = (n) => money(n, user.currency);

  const markRead = (item) => {
    const key = reminderKey(item);
    setReadReminderKeys((current) => {
      if (current.includes(key)) return current;
      const next = [...current, key];
      localStorage.setItem(`elyon-dashboard-read:${user.id}`, JSON.stringify(next));
      return next;
    });
  };

  useEffect(() => {
    api.get('/dashboard').then(setD).catch((e) => setError(e.message));
    Promise.all([api.get('/loans'), api.get('/savings')]).then(([loans, savings]) => {
      const parts = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Africa/Nairobi', year: 'numeric', month: '2-digit', day: '2-digit',
      }).formatToParts(new Date()).map(({ type, value }) => [type, value]));
      const today = `${parts.year}-${parts.month}-${parts.day}`;
      const end = new Date(`${today}T00:00:00Z`);
      end.setUTCDate(end.getUTCDate() + 30);
      const cutoff = end.toISOString().slice(0, 10);
      const upcoming = [
        ...loans.filter((item) => item.due_date && Number(item.balance) > 0)
          .map((item) => ({ kind: 'Loan payment', id: item.id, name: item.name, date: String(item.due_date).slice(0, 10), time: item.reminder_time, to: '/loans' })),
        ...savings.filter((item) => item.target_date)
          .map((item) => ({ kind: 'Savings goal', id: item.id, name: item.name, date: String(item.target_date).slice(0, 10), time: item.reminder_time, to: '/investments' })),
      ].filter((item) => item.date >= today && item.date <= cutoff)
        .sort((a, b) => `${a.date}${a.time}`.localeCompare(`${b.date}${b.time}`));
      setReminders(upcoming);
      const validKeys = new Set(upcoming.map(reminderKey));
      setReadReminderKeys((current) => {
        const next = current.filter((key) => validKeys.has(key));
        localStorage.setItem(`elyon-dashboard-read:${user.id}`, JSON.stringify(next));
        return next;
      });
    }).catch(() => setReminders([]));
  }, [user.id]);
  if (error) return <p className="error">{error}</p>;
  if (!d) return <p className="muted">Loading your numbers…</p>;

  const ret = d.investments.returnPct;
  const unreadCount = reminders.filter((item) => !readReminderKeys.includes(reminderKey(item))).length;

  return (
    <>
      <div className="dashboard-header">
        <div className="dashboard-welcome">
          <div className="dashboard-welcome-icon" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="3.5" /><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" /></svg>
          </div>
          <div>
            <p className="dashboard-welcome-kicker"><svg aria-hidden="true" viewBox="0 0 20 20" width="15" height="15" fill="currentColor"><path d="m10 1 1.5 5.5L17 8l-5.5 1.5L10 15l-1.5-5.5L3 8l5.5-1.5L10 1Zm6 11 .75 2.25L19 15l-2.25.75L16 18l-.75-2.25L13 15l2.25-.75L16 12Z" /></svg> Good morning</p>
            <h1>{user.name ? `Welcome, ${user.name.split(' ')[0]}` : 'Welcome back'}</h1>
            <p className="dashboard-welcome-copy">Here’s your financial overview for today.</p>
          </div>
        </div>
        <div className="dashboard-notifications">
          <button
            type="button"
            className="notification-bell"
            aria-label={`Reminders${unreadCount ? `, ${unreadCount} unread` : ''}`}
            aria-expanded={notificationsOpen}
            aria-controls="dashboard-notifications-panel"
            onClick={() => setNotificationsOpen((open) => !open)}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" width="21" height="21" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
              <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
              <path d="M10 21h4" />
            </svg>
            {unreadCount > 0 && <span className="notification-count">{unreadCount > 9 ? '9+' : unreadCount}</span>}
          </button>
          {notificationsOpen && (
            <section className="notification-panel" id="dashboard-notifications-panel" aria-label="Upcoming reminders">
              <h2>Upcoming reminders</h2>
              <p className="notification-caption">{unreadCount} unread · Next 30 days</p>
              {reminders.length ? (
                <ul>
                  {reminders.map((item) => (
                    <li key={reminderKey(item)}>
                      <button type="button" className={`notification-item${readReminderKeys.includes(reminderKey(item)) ? ' is-read' : ''}`} aria-pressed={readReminderKeys.includes(reminderKey(item))} onClick={() => markRead(item)}>
                        <span className="notification-kind">{item.kind}</span>
                        <strong>{item.name}</strong>
                        <span className="notification-date">{new Intl.DateTimeFormat(undefined, { timeZone: 'Africa/Nairobi', month: 'short', day: 'numeric' }).format(new Date(`${item.date}T12:00:00+03:00`))} · {String(item.time || '09:00').slice(0, 5)} EAT</span>
                        {readReminderKeys.includes(reminderKey(item)) && <span className="notification-read-state">Read</span>}
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="notification-empty">No reminders due in the next 30 days.</p>}
            </section>
          )}
        </div>
      </div>
      <div className="summary dashboard-summary">
        <Link className="stat dashboard-card-link stat-income" to="/income"><span>Income this month</span><strong className="pos">{m(d.month.income)}</strong></Link>
        <Link className="stat dashboard-card-link stat-expenses" to="/expenses"><span>Expenses this month</span><strong className="neg">{m(d.month.expenses)}</strong></Link>
        <Link className="stat dashboard-card-link stat-leftover" to="/expenses"><span>Left over ({pct(d.month.savingsRate)} of income)</span><strong>{m(d.month.net)}</strong></Link>
        <Link className="stat dashboard-card-link stat-investments" to="/investments"><span>Investments ({ret >= 0 ? '+' : ''}{pct(ret)})</span><strong>{m(d.investments.value)}</strong></Link>
        <Link className="stat dashboard-card-link stat-savings" to="/investments"><span>Savings</span><strong>{m(d.savings)}</strong></Link>
        <Link className="stat dashboard-card-link stat-loans" to="/loans"><span>Loans owed</span><strong>{m(d.loans.balance)}</strong></Link>
      </div>

      <div className="grid-2">
        <div className="panel">
          <h2>Income vs expenses, last 6 months</h2>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={d.monthly}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip formatter={(v) => m(v)} />
              <Legend />
              <Bar dataKey="income" fill="#1E8E5A" name="Income" />
              <Bar dataKey="expense" fill="#C8412F" name="Expenses" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="panel">
          <h2>Investment allocation</h2>
          {d.investments.allocation.length ? (
            <>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={d.investments.allocation} dataKey="value" nameKey="name" innerRadius={50} outerRadius={85}>
                    {d.investments.allocation.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip formatter={(v) => m(v)} />
                </PieChart>
              </ResponsiveContainer>
              <ul className="legend">
                {d.investments.allocation.map((a, i) => (
                  <li key={a.name}>
                    <i style={{ background: COLORS[i % COLORS.length] }} />
                    <span>{a.name}</span>
                    <b>{pct(a.allocationPct)}</b>
                    <em className={a.returnPct >= 0 ? 'pos' : 'neg'}>{a.returnPct >= 0 ? '+' : ''}{pct(a.returnPct)}</em>
                  </li>
                ))}
              </ul>
            </>
          ) : <p className="muted">Add an investment to see how your portfolio is split.</p>}
        </div>
      </div>

      <div className="panel">
        <h2>Where this month’s money went</h2>
        {d.expenseByCategory.length ? (
          <ul className="bars">
            {d.expenseByCategory.map((c) => (
              <li key={c.category}>
                <span>{c.category}</span>
                <div><i style={{ width: `${c.pct}%` }} /></div>
                <b>{m(c.total)} · {pct(c.pct)}</b>
              </li>
            ))}
          </ul>
        ) : <p className="muted">No expenses recorded this month.</p>}
      </div>
    </>
  );
}
