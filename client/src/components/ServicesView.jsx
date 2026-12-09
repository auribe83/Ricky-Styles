import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Clock, X } from 'lucide-react';
import { apiFetch, formatUsd, formatVes } from '../api';

export default function ServicesView({ user, bcvRate }) {
  const [services, setServices] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({ name: '', category: 'Cortes', price_usd: '', duration_min: 30, active: 1 });
  const [error, setError] = useState('');

  const loadServices = useCallback(async () => {
    const res = await apiFetch(`/api/services${user.role === 'admin' ? '?all=1' : ''}`);
    setServices(res.services || []);
  }, [user.role]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  function openNew() {
    setEditing(null);
    setForm({ name: '', category: 'Cortes', price_usd: '', duration_min: 30, active: 1 });
    setError('');
    setShowModal(true);
  }

  function openEdit(svc) {
    setEditing(svc);
    setForm({
      name: svc.name,
      category: svc.category,
      price_usd: svc.price_usd,
      duration_min: svc.duration_min,
      active: svc.active
    });
    setError('');
    setShowModal(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await apiFetch(`/api/services/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form)
        });
      } else {
        await apiFetch('/api/services', {
          method: 'POST',
          body: JSON.stringify(form)
        });
      }
      setShowModal(false);
      loadServices();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Servicios y Precios</h1>
          <p className="page-subtitle">
            Precios en dólares con conversión automática a Bolívares (Tasa BCV: Bs. {Number(bcvRate || 0).toFixed(2)})
          </p>
        </div>
        {user.role === 'admin' && (
          <button className="btn btn-primary" onClick={openNew}>
            <Plus size={16} />
            Nuevo Servicio
          </button>
        )}
      </div>

      <div className="grid-cards">
        {services.map((svc) => (
          <div key={svc.id} className="apple-card hoverable" style={{ opacity: svc.active ? 1 : 0.55 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <span className="badge" style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
                {svc.category}
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                <Clock size={13} /> {svc.duration_min} min
              </span>
            </div>

            <div style={{ fontWeight: 600, fontSize: 15, marginBottom: 8 }}>{svc.name}</div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end' }}>
              <div>
                <div style={{ fontSize: 16, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{formatUsd(svc.price_usd)}</div>
                <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>
                  {formatVes(svc.price_usd, bcvRate)}
                </div>
              </div>

              {user.role === 'admin' && (
                <button className="btn btn-secondary btn-sm" onClick={() => openEdit(svc)}>
                  Editar
                </button>
              )}
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal-sheet" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>{editing ? 'Editar Servicio' : 'Nuevo Servicio'}</h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'grid', gap: 14 }}>
              <div>
                <label className="field-label">Nombre del servicio</label>
                <input className="apple-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-label">Categoría</label>
                  <input className="apple-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
                </div>
                <div>
                  <label className="field-label">Duración (min)</label>
                  <input type="number" className="apple-input" value={form.duration_min} onChange={(e) => setForm({ ...form, duration_min: Number(e.target.value) })} />
                </div>
              </div>
              <div>
                <label className="field-label">Precio en Dólares ($ USD)</label>
                <input type="number" step="0.01" className="apple-input" value={form.price_usd} onChange={(e) => setForm({ ...form, price_usd: e.target.value })} required />
                {Number(form.price_usd) > 0 && (
                  <div style={{ fontSize: 12.5, color: 'var(--accent)', marginTop: 4, fontWeight: 600 }}>
                    Equivalente BCV: {formatVes(form.price_usd, bcvRate)}
                  </div>
                )}
              </div>
              {editing && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                  <input type="checkbox" checked={Boolean(form.active)} onChange={(e) => setForm({ ...form, active: e.target.checked ? 1 : 0 })} />
                  Servicio activo
                </label>
              )}
              {error && <div style={{ color: 'var(--red)', fontSize: 13 }}>{error}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
