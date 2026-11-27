import React, { useState, useEffect, useCallback } from 'react';
import { Search, UserPlus, Phone, Mail, History, X, Pencil, Trash2 } from 'lucide-react';
import { apiFetch, formatUsd, formatTime12h, STATUS_LABELS } from '../api';

export default function ClientsView() {
  const [clients, setClients] = useState([]);
  const [query, setQuery] = useState('');
  const [showModal, setShowModal] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [selectedClient, setSelectedClient] = useState(null);
  const [history, setHistory] = useState([]);

  const [form, setForm] = useState({ name: '', phone: '', doc_id: '', email: '', notes: '' });
  const [error, setError] = useState('');
  const [listError, setListError] = useState('');

  const loadClients = useCallback(async () => {
    const res = await apiFetch(`/api/clients?q=${encodeURIComponent(query)}`);
    setClients(res.clients || []);
  }, [query]);

  useEffect(() => {
    const t = setTimeout(loadClients, 180);
    return () => clearTimeout(t);
  }, [loadClients]);

  async function openClientDetail(id) {
    const res = await apiFetch(`/api/clients/${id}`);
    setSelectedClient(res.client);
    setHistory(res.history || []);
  }

  function openNew() {
    setEditingClient(null);
    setForm({ name: '', phone: '', doc_id: '', email: '', notes: '' });
    setError('');
    setShowModal(true);
  }

  function openEdit(client, e) {
    if (e) e.stopPropagation();
    setEditingClient(client);
    setForm({
      name: client.name || '',
      phone: client.phone || '',
      doc_id: client.doc_id || '',
      email: client.email || '',
      notes: client.notes || ''
    });
    setError('');
    setShowModal(true);
  }

  async function handleSaveClient(e) {
    e.preventDefault();
    setError('');
    try {
      if (editingClient) {
        await apiFetch(`/api/clients/${editingClient.id}`, {
          method: 'PUT',
          body: JSON.stringify(form)
        });
      } else {
        await apiFetch('/api/clients', {
          method: 'POST',
          body: JSON.stringify(form)
        });
      }
      setForm({ name: '', phone: '', doc_id: '', email: '', notes: '' });
      setShowModal(false);
      setEditingClient(null);
      loadClients();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleDeleteClient(client, e) {
    if (e) e.stopPropagation();
    setListError('');
    if (!window.confirm(`¿Seguro que deseas eliminar a "${client.name}"?`)) return;
    try {
      await apiFetch(`/api/clients/${client.id}`, { method: 'DELETE' });
      loadClients();
    } catch (err) {
      setListError(err.message);
    }
  }

  return (
    <div className="animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Clientes</h1>
          <p className="page-subtitle">Directorio, preferencias e historial de visitas en Ricky Styles</p>
        </div>
        <button className="btn btn-primary" onClick={openNew}>
          <UserPlus size={16} />
          Nuevo Cliente
        </button>
      </div>

      <div className="apple-card" style={{ marginBottom: 20, padding: 14 }}>
        <div style={{ position: 'relative' }}>
          <Search size={17} style={{ position: 'absolute', left: 14, top: 13, color: 'var(--text-tertiary)' }} />
          <input
            className="apple-input"
            style={{ paddingLeft: 42 }}
            placeholder="Buscar cliente por nombre, cédula/RIF, teléfono o correo..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
      </div>

      {listError && (
        <div className="apple-card" style={{ marginBottom: 16, background: 'rgba(255,59,48,0.1)', color: '#c9251d', padding: '12px 16px' }}>
          {listError}
        </div>
      )}

      <div className="grid-cards">
        {clients.map((c) => (
          <div key={c.id} className="apple-card hoverable" style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }} onClick={() => openClientDetail(c.id)}>
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 10 }}>
                <div style={{ fontWeight: 700, fontSize: 17 }}>{c.name}</div>
                <span className="badge" style={{ background: 'rgba(0,113,227,0.08)', color: 'var(--accent)' }}>
                  {c.total_visits || 0} visitas
                </span>
              </div>
              <div style={{ display: 'grid', gap: 5, fontSize: 13.5, color: 'var(--text-secondary)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                  <Phone size={14} /> {c.phone} {c.doc_id ? `• ${c.doc_id}` : ''}
                </div>
                {c.email && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Mail size={14} /> {c.email}
                  </div>
                )}
                {c.notes && (
                  <div style={{ marginTop: 6, padding: '8px 10px', borderRadius: 10, background: 'var(--bg-page)', fontSize: 12.5 }}>
                    {c.notes}
                  </div>
                )}
              </div>
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <button type="button" className="btn btn-secondary btn-sm" onClick={(e) => openEdit(c, e)}>
                <Pencil size={13} /> Editar
              </button>
              <button type="button" className="btn btn-danger btn-sm" onClick={(e) => handleDeleteClient(c, e)}>
                <Trash2 size={13} /> Eliminar
              </button>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal-sheet" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>{editingClient ? 'Editar Cliente' : 'Registrar Cliente'}</h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveClient} style={{ display: 'grid', gap: 14 }}>
              <div>
                <label className="field-label">Nombre completo *</label>
                <input className="apple-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-label">Teléfono *</label>
                  <input className="apple-input" placeholder="0414-0000000" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required />
                </div>
                <div>
                  <label className="field-label">Cédula / RIF</label>
                  <input className="apple-input" placeholder="Ej. V-12345678" value={form.doc_id} onChange={(e) => setForm({ ...form, doc_id: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="field-label">Correo (opcional)</label>
                <input type="email" className="apple-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <label className="field-label">Notas / Preferencias</label>
                <textarea rows={3} className="apple-textarea" placeholder="Alergias, tono de tinte, estilo preferido..." value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
              </div>
              {error && <div style={{ color: 'var(--red)', fontSize: 13 }}>{error}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">{editingClient ? 'Guardar Cambios' : 'Guardar Cliente'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {selectedClient && (
        <div className="modal-backdrop" onClick={() => setSelectedClient(null)}>
          <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <div>
                <h2 style={{ margin: 0, fontSize: 22 }}>{selectedClient.name}</h2>
                <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>
                  {selectedClient.phone} {selectedClient.doc_id ? `• ${selectedClient.doc_id}` : ''} {selectedClient.email ? `• ${selectedClient.email}` : ''}
                </div>
              </div>
              <button className="btn btn-secondary btn-sm" onClick={() => setSelectedClient(null)}><X size={16} /></button>
            </div>

            {selectedClient.notes && (
              <div style={{ background: 'var(--bg-page)', padding: 12, borderRadius: 12, marginBottom: 18, fontSize: 13.5 }}>
                <strong>Notas:</strong> {selectedClient.notes}
              </div>
            )}

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12, fontWeight: 700 }}>
              <History size={16} color="var(--accent)" /> Historial de Citas y Trabajos
            </div>

            {history.length === 0 ? (
              <p style={{ color: 'var(--text-tertiary)', fontSize: 14 }}>Aún no tiene visitas registradas.</p>
            ) : (
              <div style={{ display: 'grid', gap: 10 }}>
                {history.map((h) => (
                  <div key={h.id} style={{ padding: 12, borderRadius: 14, border: '1px solid var(--border)', background: '#fbfbfd' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                      <strong>{h.date} • {formatTime12h(h.start_time)}</strong>
                      <span className={`badge badge-${h.status}`}>{STATUS_LABELS[h.status]}</span>
                    </div>
                    <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                      Peluquero: {h.stylist_name} • {h.services?.map((s) => s.service_name).join(', ')}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, marginTop: 4 }}>
                      {formatUsd(h.total_usd)} {h.paid ? `• Pagado (${h.payment_method})` : ''}
                    </div>
                    {h.stylist_notes && (
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                        Trabajo: {h.stylist_notes}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
