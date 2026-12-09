import { useCallback, useEffect, useState } from 'react';
import { api } from '../api.js';
import SectionIcon from './SectionIcon.jsx';

/**
 * Generic list + add/edit/delete page.
 * fields:  [{ name, label, type: 'text'|'number'|'date'|'select'|'password', options, required }]
 * columns: [{ key, label, render?(row, rows), num? }]
 */
export default function ResourcePage({
  title, titleIcon, endpoint, query = '', fields, columns, summary, defaults = {}, addLabel = 'Add', embedded = false, rowActions, allowDelete = true, onCreated, repeatEntry = false, duplicateFields = [],
}) {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  const [duplicateMatch, setDuplicateMatch] = useState(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(() => api.get(`${endpoint}${query}`).then(setRows).catch((e) => setError(e.message)), [endpoint, query]);
  useEffect(() => { load(); }, [load]);

  const open = (row) => { setError(''); setDuplicateMatch(null); setForm(row ? { ...row } : { ...defaults }); };
  const repeat = (row) => {
    const copied = { ...defaults, ...row, date: new Date().toISOString().slice(0, 10) };
    delete copied.id;
    setError('');
    setDuplicateMatch(null);
    setForm(copied);
  };
  const set = (name, value) => setForm((f) => ({ ...f, [name]: value }));

  const commitSave = async (body) => {
    setSaving(true);
    setError('');
    try {
      if (form.id) await api.put(`${endpoint}/${form.id}`, body);
      else {
        const created = await api.post(endpoint, { ...defaults, ...body });
        onCreated?.(created);
      }
      setForm(null);
      setDuplicateMatch(null);
      load();
    } catch (err) { setError(err.message); }
    finally { setSaving(false); }
  };

  const save = async (e) => {
    e.preventDefault();
    setError('');
    const mismatch = fields.find((field) => field.matches && (form[field.name] || form[field.matches]) && form[field.name] !== form[field.matches]);
    if (mismatch) { setError('Passwords do not match.'); return; }
    const body = Object.fromEntries(fields
      .map((field) => [field.name, field.nullable && form[field.name] === '' ? null : form[field.name]])
      .filter(([, value]) => value !== undefined && (value !== '' || value === null)));
    if (!form.id && duplicateFields.length) {
      const match = rows.find((row) => duplicateFields.every((key) => String(row[key] ?? '').slice(0, 10) === String(body[key] ?? '').slice(0, 10)));
      if (match) { setDuplicateMatch(match); return; }
    }
    await commitSave(body);
  };

  const remove = async (row) => {
    if (!confirm('Delete this entry? This cannot be undone.')) return;
    await api.del(`${endpoint}/${row.id}`);
    load();
  };

  const renderActions = (row) => (
    <>
      {repeatEntry && <button className="link" onClick={() => repeat(row)}>Repeat</button>}
      {rowActions?.(row, { reload: load, setError, repeat: () => repeat(row) })}
      <button className="link" onClick={() => open(row)}>Edit</button>
      {allowDelete && <button className="link danger" onClick={() => remove(row)}>Delete</button>}
    </>
  );

  return (
    <section>
      <header className="page-head">
        {embedded ? <h2 className={titleIcon ? 'page-title' : undefined}>{titleIcon && <SectionIcon name={titleIcon} />}{title}</h2> : <h1 className={titleIcon ? 'page-title' : undefined}>{titleIcon && <SectionIcon name={titleIcon} />}{title}</h1>}
        <button className="primary" onClick={() => open()}>{addLabel}</button>
      </header>

      {summary && <div className="summary">{summary(rows)}</div>}
      {error && !form && <p className="error">{error}</p>}

      <div className="table-wrap resource-table-wrap">
        <table>
          <thead>
            <tr>
              {columns.map((c) => <th key={c.key} className={c.num ? 'num' : ''}>{c.label}</th>)}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                {columns.map((c) => (
                  <td key={c.key} className={c.num ? 'num' : ''}>{c.render ? c.render(row, rows) : row[c.key]}</td>
                ))}
                <td className="actions">{renderActions(row)}</td>
              </tr>
            ))}
            {!rows.length && (
              <tr><td colSpan={columns.length + 1} className="empty">Nothing here yet. Use “{addLabel}” to create your first entry.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="resource-mobile-list" aria-label={`${title} entries`}>
        {rows.length ? rows.map((row) => (
          <article className="resource-mobile-card" key={`mobile-${row.id}`}>
            <dl>
              {columns.map((column, index) => (
                <div className={index === 0 ? 'resource-mobile-primary' : undefined} key={column.key}>
                  <dt>{column.label}</dt>
                  <dd>{column.render ? column.render(row, rows) : row[column.key]}</dd>
                </div>
              ))}
            </dl>
            <div className="resource-mobile-actions">{renderActions(row)}</div>
          </article>
        )) : <p className="resource-mobile-empty">Nothing here yet. Use “{addLabel}” to create your first entry.</p>}
      </div>

      {form && (
        <div className="overlay" onClick={() => setForm(null)}>
          <form className="modal" role="dialog" aria-modal="true" aria-labelledby="resource-modal-title" onClick={(e) => e.stopPropagation()} onSubmit={save}>
            <div className="modal-heading">
              <h2 id="resource-modal-title">{form.id ? 'Edit entry' : addLabel}</h2>
              <button type="button" className="modal-close" aria-label="Close dialog" onClick={() => setForm(null)}>×</button>
            </div>
            {fields.filter((f) => !f.show || f.show(form)).map((f) => (
              <label key={f.name}>
                {f.label}
                {f.type === 'select' ? (
                  <select value={form[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)}>
                    {f.options.map((o) => {
                      const [v, l] = Array.isArray(o) ? o : [o, o];
                      return <option key={v} value={v}>{l}</option>;
                    })}
                  </select>
                ) : (
                  <input
                    type={f.type || 'text'}
                    step={f.type === 'number' ? '0.01' : undefined}
                    min={f.type === 'number' ? '0' : undefined}
                    required={typeof f.required === 'function' ? f.required(form) : f.required}
                    minLength={f.minLength}
                    maxLength={f.maxLength}
                    autoComplete={f.autoComplete}
                    value={f.type === 'time' ? String(form[f.name] ?? '').slice(0, 5) : form[f.name] ?? ''}
                    onChange={(e) => set(f.name, e.target.value)}
                  />
                )}
              </label>
            ))}
            {duplicateMatch && (
              <div className="duplicate-warning" role="alert">
                <strong>Possible duplicate</strong>
                <span>An entry with the same date, category, amount, and note already exists. Review it before saving.</span>
                <div className="modal-actions">
                  <button type="button" onClick={() => setDuplicateMatch(null)}>Review entry</button>
                  <button className="primary" type="button" disabled={saving} onClick={() => {
                    const body = Object.fromEntries(fields
                      .map((field) => [field.name, field.nullable && form[field.name] === '' ? null : form[field.name]])
                      .filter(([, value]) => value !== undefined && (value !== '' || value === null)));
                    commitSave(body);
                  }}>{saving ? 'Saving…' : 'Save anyway'}</button>
                </div>
              </div>
            )}
            {error && <p className="error">{error}</p>}
            <div className="modal-actions">
              <button type="button" onClick={() => setForm(null)}>Cancel</button>
              <button className="primary" type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save'}</button>
            </div>
          </form>
        </div>
      )}
    </section>
  );
}
