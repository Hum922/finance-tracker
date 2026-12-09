import bcrypt from 'bcryptjs';
import { pool } from './db.js';

if (process.env.SEED_DEMO !== 'true') {
  console.error('Refusing to seed. Set SEED_DEMO=true to confirm this is a demo database.');
  process.exitCode = 1;
} else {
  const email = (process.env.SEED_EMAIL || 'demo@elyon360.local').toLowerCase();
  const password = process.env.SEED_PASSWORD;
  const name = process.env.SEED_NAME || 'Elyon 360 Demo';

  if (typeof password !== 'string' || password.length < 12 || password.length > 128) {
    console.error('Set SEED_PASSWORD to a value between 12 and 128 characters.');
    process.exitCode = 1;
  } else {
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const passwordHash = await bcrypt.hash(password, 10);
      const { rows } = await client.query(
        `INSERT INTO users (name, email, password_hash, role, is_active, currency)
         VALUES ($1, $2, $3, 'admin', TRUE, 'KES')
         ON CONFLICT (email) DO UPDATE SET
           name = EXCLUDED.name, password_hash = EXCLUDED.password_hash,
           role = 'admin', is_active = TRUE, currency = 'KES'
         RETURNING id`,
        [name, email, passwordHash]
      );
      const userId = rows[0].id;

      // Replace only this demo account's sample records, keeping reruns repeatable.
      for (const table of ['transactions', 'investments', 'savings', 'loans']) {
        await client.query(`DELETE FROM ${table} WHERE user_id = $1`, [userId]);
      }

      await client.query(
        `INSERT INTO transactions (user_id, type, category, amount, description, date) VALUES
          ($1, 'income', 'Salary', 185000, 'Monthly salary', date_trunc('month', CURRENT_DATE)::date + 4),
          ($1, 'income', 'Freelance', 32000, 'Design project', date_trunc('month', CURRENT_DATE)::date + 12),
          ($1, 'expense', 'Housing', 45000, 'Monthly rent', date_trunc('month', CURRENT_DATE)::date + 1),
          ($1, 'expense', 'Food', 18650, 'Groceries and meals', CURRENT_DATE - 2),
          ($1, 'expense', 'Transport', 7200, 'Commute and fuel', CURRENT_DATE - 5),
          ($1, 'expense', 'Utilities', 8400, 'Electricity and internet', CURRENT_DATE - 8),
          ($1, 'expense', 'Health', 3500, 'Pharmacy', CURRENT_DATE - 11),
          ($1, 'income', 'Salary', 178000, 'Previous month salary', date_trunc('month', CURRENT_DATE - interval '1 month')::date + 4),
          ($1, 'expense', 'Housing', 45000, 'Previous month rent', date_trunc('month', CURRENT_DATE - interval '1 month')::date + 1),
          ($1, 'expense', 'Food', 22400, 'Previous month groceries', date_trunc('month', CURRENT_DATE - interval '1 month')::date + 10),
          ($1, 'income', 'Salary', 178000, 'Two months ago salary', date_trunc('month', CURRENT_DATE - interval '2 months')::date + 4),
          ($1, 'expense', 'Housing', 45000, 'Two months ago rent', date_trunc('month', CURRENT_DATE - interval '2 months')::date + 1)`,
        [userId]
      );

      await client.query(
        `INSERT INTO investments (user_id, name, type, amount_invested, current_value, start_date, notes) VALUES
          ($1, 'Kenya Government Bond', 'bonds', 120000, 126400, CURRENT_DATE - 240, 'Demo fixed income holding'),
          ($1, 'Nairobi Securities Exchange Fund', 'stocks', 85000, 92350, CURRENT_DATE - 180, 'Demo diversified equity fund'),
          ($1, 'Global Index Fund', 'funds', 60000, 64800, CURRENT_DATE - 120, 'Demo long-term holding')`, [userId]
      );
      await client.query(
        `INSERT INTO savings (user_id, name, current_amount, target_amount, interest_rate) VALUES
          ($1, 'Emergency fund', 210000, 300000, 7.5),
          ($1, 'Holiday fund', 48000, 90000, 4.0),
          ($1, 'New laptop', 55000, 80000, 0)`, [userId]
      );
      await client.query(
        `INSERT INTO loans (user_id, name, lender, principal, balance, interest_rate, monthly_payment, due_date) VALUES
          ($1, 'Motorbike loan', 'Demo Credit Union', 240000, 138000, 12.5, 18000, CURRENT_DATE + 15),
          ($1, 'Education loan', 'Demo Bank', 500000, 322000, 8.2, 25000, CURRENT_DATE + 22)`, [userId]
      );
      await client.query('COMMIT');
      console.log(`Seeded demo data for ${email}.`);
      console.log(`Demo login password: ${password}`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }
}

await pool.end();
