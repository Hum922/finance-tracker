import { pool } from "./db.js";

export async function createAccountWithBootstrapRole({ name, email, passwordHash, googleSub = null }) {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtext('elyon360-first-admin-bootstrap'))");
    const { rows: count } = await client.query("SELECT COUNT(*)::int AS n FROM users");
    const role = count[0].n === 0 ? "admin" : "user";
    const { rows } = await client.query(
      "INSERT INTO users (name,email,password_hash,role,google_sub) VALUES ($1,lower($2),$3,$4,$5) RETURNING *",
      [name, email, passwordHash, role, googleSub],
    );
    await client.query("COMMIT");
    return rows[0];
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
