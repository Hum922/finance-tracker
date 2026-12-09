import ResourcePage from '../components/ResourcePage.jsx';
import { money } from '../api.js';
import { useAuth } from '../auth.jsx';

const today = () => new Date().toISOString().slice(0, 10);
const CATS = ['Housing', 'Food', 'Transport', 'Utilities', 'Health', 'Education', 'Entertainment', 'Loan payment', 'Other'];

export default function Expenses() {
  const { user } = useAuth();
  return (
    <ResourcePage
      title="Expenses"
      titleIcon="expenses"
      endpoint="/transactions"
      query="?type=expense"
      addLabel="Add expense"
      repeatEntry
      duplicateFields={['date', 'category', 'amount', 'description']}
      defaults={{ type: 'expense', date: today(), category: 'Food' }}
      fields={[
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'category', label: 'Category', type: 'select', options: CATS },
        { name: 'amount', label: 'Amount', type: 'number', required: true },
        { name: 'description', label: 'Note' },
      ]}
      columns={[
        { key: 'date', label: 'Date' },
        { key: 'category', label: 'Category' },
        { key: 'description', label: 'Note' },
        { key: 'amount', label: 'Amount', num: true, render: (r) => money(r.amount, user.currency) },
      ]}
      summary={(rows) => (
        <div className="stat"><span>Total expenses listed</span><strong>{money(rows.reduce((s, r) => s + r.amount, 0), user.currency)}</strong></div>
      )}
    />
  );
}
