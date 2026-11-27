import React, { useState, useEffect, useCallback } from 'react';
import { Plus, Search, CheckCircle2, XCircle, Play, Pencil } from 'lucide-react';
import { apiFetch, formatUsd, formatVes, formatTime12h, getVenezuelaToday, STATUS_LABELS } from '../api';

export default function AppointmentsView({ user, bcvRate, onOpenNewModal, onEditAppointment, refreshTrigger }) {
  const [appointments, setAppointments] = useState([]);
  const [query, setQuery] = useState('');
  const [dateFilter, setDateFilter] = useState(getVenezuelaToday());
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);

  const loadAppointments = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (dateFilter) params.set('date', dateFilter);
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiFetch(`/api/appointments?${params.toString()}`);
      setAppointments(res.appointments || []);
    } finally {
      setLoading(false);
    }
  }, [dateFilter, statusFilter]);

  useEffect(() => {
    loadAppointments();
  }, [loadAppointments, refreshTrigger]);

  async function updateStatus(id, status) {
    await apiFetch(`/api/appointments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
    loadAppointments();
  }

  const filtered = appointments.filter((a) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      a.client_name.toLowerCase().includes(q) ||
      a.client_phone.toLowerCase().includes(q) ||
      a.stylist_name.toLowerCase().includes(q) ||
      (a.booking_source || '').toLowerCase().includes(q)
    );
  });

  return (
    <div className="animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Citas</h1>
          <p className="page-subtitle">Listado completo de reservas, estados y origen de cada cita</p>
        </div>
        {(user.role === 'admin' || user.role === 'reception') && (
          <button className="btn btn-primary" onClick={onOpenNewModal}>
            <Plus size={16} />
            Nueva Cita
          </button>
        )}
      </div>

      <div className="apple-card" style={{ marginBottom: 20, padding: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
          <div style={{ position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: 13, top: 13, color: 'var(--text-tertiary)' }} />
            <input
              className="apple-input"
              style={{ paddingLeft: 38 }}
              placeholder="Buscar cliente, teléfono, origen..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <input
            type="date"
            className="apple-input"
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value)}
          />
          <select className="apple-select" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
            <option value="">Todos los estados</option>
            <option value="pending">Pendiente</option>
            <option value="confirmed">Confirmada</option>
            <option value="in_progress">En atención</option>
            <option value="completed">Completada</option>
            <option value="cancelled">Cancelada</option>
          </select>
          <button type="button" className="btn btn-secondary" onClick={() => setDateFilter('')}>
            Ver todas las fechas
          </button>
        </div>
      </div>

      <div className="apple-card">
        <div className="apple-table-wrap">
          <table className="apple-table">
            <thead>
              <tr>
                <th>Fecha / Hora</th>
                <th>Cliente</th>
                <th>Peluquero</th>
                <th>Servicios</th>
                <th>Origen</th>
                <th>Estado</th>
                <th>Total</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: 28 }}>Cargando citas...</td></tr>
              ) : filtered.length === 0 ? (
                <tr><td colSpan={8} style={{ textAlign: 'center', padding: 28, color: 'var(--text-tertiary)' }}>No hay citas con estos filtros.</td></tr>
              ) : (
                filtered.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.date}</strong>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                        {formatTime12h(a.start_time)} – {formatTime12h(a.end_time)}
                      </div>
                    </td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{a.client_name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{a.client_phone}</div>
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 9, height: 9, borderRadius: '50%', background: a.stylist_color }} />
                        {a.stylist_name}
                      </span>
                    </td>
                    <td style={{ fontSize: 13 }}>{a.services?.map((s) => s.service_name).join(', ')}</td>
                    <td style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{a.booking_source || 'Llamada telefónica'}</td>
                    <td><span className={`badge badge-${a.status}`}>{STATUS_LABELS[a.status]}</span></td>
                    <td>
                      <strong>{formatUsd(a.total_usd)}</strong>
                      <div style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>
                        {formatVes(a.total_usd, bcvRate)}
                      </div>
                    </td>
                    <td>
                      <div style={{ display: 'flex', gap: 6 }}>
                        {a.status !== 'completed' && a.status !== 'cancelled' && (
                          <>
                            {a.status !== 'in_progress' && (
                              <button className="btn btn-secondary btn-sm" title="Iniciar" onClick={() => updateStatus(a.id, 'in_progress')}>
                                <Play size={13} />
                              </button>
                            )}
                            <button className="btn btn-primary btn-sm" title="Completar" onClick={() => updateStatus(a.id, 'completed')}>
                              <CheckCircle2 size={13} />
                            </button>
                            {user.role !== 'stylist' && (
                              <>
                                <button className="btn btn-secondary btn-sm" title="Reprogramar / Editar" onClick={() => onEditAppointment(a)}>
                                  <Pencil size={13} />
                                </button>
                                <button className="btn btn-danger btn-sm" title="Cancelar" onClick={() => updateStatus(a.id, 'cancelled')}>
                                  <XCircle size={13} />
                                </button>
                              </>
                            )}
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
