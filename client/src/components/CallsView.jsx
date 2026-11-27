import React, { useState, useEffect, useCallback } from 'react';
import { PhoneIncoming, PhoneOutgoing, Plus, Search, CalendarPlus, X } from 'lucide-react';
import { apiFetch } from '../api';

const OUTCOMES = [
  'Cita agendada',
  'Consulta de precios',
  'Volver a llamar',
  'Reprogramación',
  'Cancelación',
  'Otro'
];

export default function CallsView({ onBookFromCall }) {
  const [calls, setCalls] = useState([]);
  const [query, setQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [form, setForm] = useState({
    caller_name: '',
    phone: '',
    direction: 'entrante',
    outcome: 'Consulta de precios',
    notes: ''
  });
  const [error, setError] = useState('');

  const loadCalls = useCallback(async () => {
    const res = await apiFetch(`/api/calls?q=${encodeURIComponent(query)}`);
    setCalls(res.calls || []);
  }, [query]);

  useEffect(() => {
    const t = setTimeout(loadCalls, 180);
    return () => clearTimeout(t);
  }, [loadCalls]);

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    try {
      await apiFetch('/api/calls', {
        method: 'POST',
        body: JSON.stringify(form)
      });
      setForm({ caller_name: '', phone: '', direction: 'entrante', outcome: 'Consulta de precios', notes: '' });
      setShowModal(false);
      loadCalls();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Gestión de Llamadas</h1>
          <p className="page-subtitle">Control de llamadas entrantes, seguimiento y paso rápido a citas</p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowModal(true)}>
          <Plus size={16} />
          Registrar Llamada
        </button>
      </div>

      <div className="apple-card" style={{ marginBottom: 20, padding: 14 }}>
        <div style={{ position: 'relative' }}>
          <Search size={16} style={{ position: 'absolute', left: 14, top: 13, color: 'var(--text-tertiary)' }} />
          <input
            className="apple-input"
            style={{ paddingLeft: 40 }}
            placeholder="Buscar por nombre, teléfono o nota..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      <div className="apple-card">
        <div className="apple-table-wrap">
          <table className="apple-table">
            <thead>
              <tr>
                <th>Tipo</th>
                <th>Persona</th>
                <th>Teléfono</th>
                <th>Resultado</th>
                <th>Notas</th>
                <th>Atendido por</th>
                <th>Acción</th>
              </tr>
            </thead>
            <tbody>
              {calls.length === 0 ? (
                <tr><td colSpan={7} style={{ textAlign: 'center', padding: 28, color: 'var(--text-tertiary)' }}>No hay llamadas registradas.</td></tr>
              ) : (
                calls.map((c) => (
                  <tr key={c.id}>
                    <td>
                      <span className="badge" style={{
                        background: c.direction === 'entrante' ? 'rgba(0,113,227,0.1)' : 'rgba(52,199,89,0.14)',
                        color: c.direction === 'entrante' ? 'var(--accent)' : '#1b8a39'
                      }}>
                        {c.direction === 'entrante' ? <PhoneIncoming size={12} /> : <PhoneOutgoing size={12} />}
                        {c.direction === 'entrante' ? 'Entrante' : 'Saliente'}
                      </span>
                    </td>
                    <td><strong>{c.caller_name}</strong></td>
                    <td>{c.phone}</td>
                    <td>
                      <span className="badge" style={{ background: 'var(--bg-subtle)', color: 'var(--text-primary)' }}>
                        {c.outcome}
                      </span>
                    </td>
                    <td style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{c.notes || '—'}</td>
                    <td style={{ fontSize: 13 }}>{c.attended_by_name || '—'}</td>
                    <td>
                      <button
                        className="btn btn-secondary btn-sm"
                        onClick={() => onBookFromCall({ name: c.caller_name, phone: c.phone })}
                      >
                        <CalendarPlus size={14} /> Agendar cita
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal-sheet" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>Registrar Llamada</h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'grid', gap: 14 }}>
              <div>
                <label className="field-label">Nombre *</label>
                <input className="apple-input" value={form.caller_name} onChange={(e) => setForm({ ...form, caller_name: e.target.value })} required />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-label">Teléfono *</label>
                  <input className="apple-input" placeholder="0414-0000000" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
                </div>
                <div>
                  <label className="field-label">Tipo</label>
                  <select className="apple-select" value={form.direction} onChange={(e) => setForm({ ...form, direction: e.target.value })}>
                    <option value="entrante">Entrante</option>
                    <option value="saliente">Saliente</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="field-label">Resultado</label>
                <select className="apple-select" value={form.outcome} onChange={(e) => setForm({ ...form, outcome: e.target.value })}>
                  {OUTCOMES.map((o) => <option key={o} value={o}>{o}</option>)}
                </select>
              </div>
              <div>
                <label className="field-label">Notas</label>
                <textarea rows={3} className="apple-textarea" placeholder="Motivo de la llamada..." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              {error && <div style={{ color: 'var(--red)', fontSize: 13 }}>{error}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Guardar Llamada</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
