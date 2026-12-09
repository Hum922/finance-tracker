import ResourcePage from '../components/ResourcePage.jsx';
import { money } from '../api.js';
import { useAuth } from '../auth.jsx';

const today = () => new Date().toISOString().slice(0, 10);
const CATS = ['Salary', 'Freelance', 'Business', 'Dividends', 'Rental', 'Gift', 'Other'];

export default function Income() {
  const { user } = useAuth();
  return (
    <ResourcePage
      title="Income"
      titleIcon="income"
      endpoint="/transactions"
      query="?type=income"
      addLabel="Add income"
      repeatEntry
      duplicateFields={['date', 'category', 'amount', 'description']}
      defaults={{ type: 'income', date: today(), category: 'Salary' }}
      fields={[
        { name: 'date', label: 'Date', type: 'date', required: true },
        { name: 'category', label: 'Source', type: 'select', options: CATS },
        { name: 'amount', label: 'Amount', type: 'number', required: true },
        { name: 'description', label: 'Note' },
      ]}
      columns={[
        { key: 'date', label: 'Date' },
        { key: 'category', label: 'Source' },
        { key: 'description', label: 'Note' },
        { key: 'amount', label: 'Amount', num: true, render: (r) => money(r.amount, user.currency) },
      ]}
      summary={(rows) => (
        <div className="stat"><span>Total income listed</span><strong>{money(rows.reduce((s, r) => s + r.amount, 0), user.currency)}</strong></div>
      )}
    />
  );
}
