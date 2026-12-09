import { Router } from 'express';
import { q } from '../db.js';

const r = Router();
const pct = (part, whole) => (whole > 0 ? Math.round((part / whole) * 10000) / 100 : 0);

r.get('/', async (req, res) => {
  const uid = [req.user.id];
  const [month, monthly, cats, inv, sav, loan] = await Promise.all([
    q(`SELECT type, COALESCE(SUM(amount),0) AS total FROM transactions
       WHERE user_id=$1 AND date >= date_trunc('month', now())
       AND date < date_trunc('month', now()) + interval '1 month' GROUP BY type`, uid),
    q(`SELECT to_char(date_trunc('month', date), 'YYYY-MM') AS month, type, SUM(amount) AS total
       FROM transactions WHERE user_id=$1 AND date >= date_trunc('month', now()) - interval '5 months'
       AND date < date_trunc('month', now()) + interval '1 month'
       GROUP BY 1,2 ORDER BY 1`, uid),
    q(`SELECT category, SUM(amount) AS total FROM transactions
       WHERE user_id=$1 AND type='expense' AND date >= date_trunc('month', now())
       AND date < date_trunc('month', now()) + interval '1 month'
       GROUP BY category ORDER BY total DESC`, uid),
    q('SELECT name, type, amount_invested, current_value FROM investments WHERE user_id=$1', uid),
    q('SELECT COALESCE(SUM(current_amount),0) AS total FROM savings WHERE user_id=$1', uid),
    q('SELECT COALESCE(SUM(balance),0) AS balance, COALESCE(SUM(monthly_payment),0) AS monthly FROM loans WHERE user_id=$1', uid),
  ]);

  const get = (t) => month.rows.find((x) => x.type === t)?.total ?? 0;
  const income = get('income');
  const expenses = get('expense');

  const invested = inv.rows.reduce((s, i) => s + i.amount_invested, 0);
  const value = inv.rows.reduce((s, i) => s + i.current_value, 0);

  const months = {};
  for (const m of monthly.rows) {
    months[m.month] ??= { month: m.month, income: 0, expense: 0 };
    months[m.month][m.type] = m.total;
  }

  res.json({
    month: { income, expenses, net: income - expenses, savingsRate: pct(income - expenses, income) },
    investments: {
      invested, value, returnPct: pct(value - invested, invested),
      allocation: inv.rows.map((i) => ({
        name: i.name, type: i.type, value: i.current_value,
        allocationPct: pct(i.current_value, value),
        returnPct: pct(i.current_value - i.amount_invested, i.amount_invested),
      })),
    },
    savings: sav.rows[0].total,
    loans: loan.rows[0],
    monthly: Object.values(months),
    expenseByCategory: cats.rows.map((c) => ({ ...c, pct: pct(c.total, expenses) })),
  });
});

export default r;
