import { useEffect, useState } from 'react';
import ResourcePage from '../components/ResourcePage.jsx';
import { api, money, pct } from '../api.js';
import { useAuth } from '../auth.jsx';

export default function Loans() {
  const { user } = useAuth();
  const [defaultReminderTime, setDefaultReminderTime] = useState('09:00');
  useEffect(() => { api.get('/settings/reminders').then((settings) => setDefaultReminderTime(settings.reminderTime || '09:00')).catch(() => {}); }, []);
  const m = (n) => money(n, user.currency);
  return (
    <ResourcePage
      title="Loans"
      endpoint="/loans"
      addLabel="Add loan"
      defaults={{ reminder_time: defaultReminderTime }}
      fields={[
        { name: 'name', label: 'Loan name', required: true },
        { name: 'lender', label: 'Lender' },
        { name: 'principal', label: 'Original amount', type: 'number', required: true },
        { name: 'balance', label: 'Balance remaining', type: 'number', required: true },
        { name: 'interest_rate', label: 'Interest rate (%)', type: 'number' },
        { name: 'monthly_payment', label: 'Monthly payment', type: 'number' },
        { name: 'due_date', label: 'Next due date', type: 'date', nullable: true },
        { name: 'reminder_time', label: 'Reminder time (Nairobi)', type: 'time', required: true },
      ]}
      columns={[
        { key: 'name', label: 'Loan' },
        { key: 'lender', label: 'Lender' },
        { key: 'balance', label: 'Balance', num: true, render: (r) => m(r.balance) },
        { key: 'paid', label: 'Repaid', num: true, render: (r) => pct(r.principal ? ((r.principal - r.balance) / r.principal) * 100 : 0) },
        { key: 'interest_rate', label: 'Interest', num: true, render: (r) => pct(r.interest_rate) },
        { key: 'monthly_payment', label: 'Monthly', num: true, render: (r) => m(r.monthly_payment) },
        { key: 'due_date', label: 'Due' },
        { key: 'reminder_time', label: 'Reminder time', render: (row) => String(row.reminder_time || '').slice(0, 5) },
      ]}
      summary={(rows) => (
        <>
          <div className="stat"><span>Total owed</span><strong>{m(rows.reduce((s, r) => s + r.balance, 0))}</strong></div>
          <div className="stat"><span>Monthly payments</span><strong>{m(rows.reduce((s, r) => s + r.monthly_payment, 0))}</strong></div>
        </>
      )}
    />
  );
}
