import React, { useState, useEffect, useCallback } from 'react';
import { Calendar, CheckCircle2, DollarSign, Scissors } from 'lucide-react';
import { apiFetch, formatUsd, formatVesDirect, formatTime12h, getVenezuelaToday, STATUS_LABELS } from '../api';

export default function ConsolidationView() {
  const today = getVenezuelaToday();
  const [from, setFrom] = useState(today);
  const [to, setTo] = useState(today);
  const [stylistId, setStylistId] = useState('');
  const [status, setStatus] = useState('');
  const [stylists, setStylists] = useState([]);
  const [data, setData] = useState({ summary: {}, byStylist: [], appointments: [] });

  useEffect(() => {
    apiFetch('/api/users/stylists').then((res) => setStylists(res.stylists || []));
  }, []);

  const loadConsolidation = useCallback(async () => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    if (stylistId) params.set('stylist_id', stylistId);
    if (status) params.set('status', status);
    const res = await apiFetch(`/api/appointments/consolidation?${params.toString()}`);
    setData(res);
  }, [from, to, stylistId, status]);

  useEffect(() => {
    loadConsolidation();
  }, [loadConsolidation]);

  function setQuickRange(daysBack) {
    const end = new Date();
    const start = new Date();
    start.setDate(end.getDate() - daysBack);
    const fmt = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Caracas' }).format(d);
    setFrom(fmt(start));
    setTo(fmt(end));
  }

  const { summary, byStylist, appointments } = data;

  return (
    <div className="animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Consolidación</h1>
          <p className="page-subtitle">Control total de citas, trabajos realizados e ingresos de Ricky Styles</p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setQuickRange(0)}>Hoy</button>
          <button className="btn btn-secondary btn-sm" onClick={() => setQuickRange(6)}>Últimos 7 días</button>
          <button className="btn btn-secondary btn-sm" onClick={() => setQuickRange(29)}>Últimos 30 días</button>
        </div>
      </div>

      {/* Filters */}
      <div className="apple-card" style={{ marginBottom: 20, padding: 16 }}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 12 }}>
          <div>
            <label className="field-label">Desde</label>
            <input type="date" className="apple-input" value={from} onChange={(e) => setFrom(e.target.value)} />
          </div>
          <div>
            <label className="field-label">Hasta</label>
            <input type="date" className="apple-input" value={to} onChange={(e) => setTo(e.target.value)} />
          </div>
          <div>
            <label className="field-label">Peluquero/a</label>
            <select className="apple-select" value={stylistId} onChange={(e) => setStylistId(e.target.value)}>
              <option value="">Todos</option>
              {stylists.map((s) => (
                <option key={s.id} value={s.id}>{s.name}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="field-label">Estado</label>
            <select className="apple-select" value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="">Todos</option>
              <option value="pending">Pendiente</option>
              <option value="confirmed">Confirmada</option>
              <option value="in_progress">En atención</option>
              <option value="completed">Completada</option>
              <option value="cancelled">Cancelada</option>
            </select>
          </div>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid-kpi" style={{ marginBottom: 20 }}>
        <div className="apple-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 600 }}>
            <span>Ingresos Cobrados</span>
            <DollarSign size={17} color="var(--green)" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 8 }}>{formatUsd(summary.revenue_usd)}</div>
          <div style={{ fontSize: 13.5, fontWeight: 600, color: 'var(--accent)' }}>
            {formatVesDirect(summary.revenue_ves)}
          </div>
        </div>

        <div className="apple-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 600 }}>
            <span>Proyección Activa</span>
            <Calendar size={17} color="var(--accent)" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 8 }}>{formatUsd(summary.estimated_usd)}</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {summary.active_appointments || 0} citas no canceladas
          </div>
        </div>

        <div className="apple-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 600 }}>
            <span>Trabajos Completados</span>
            <CheckCircle2 size={17} color="var(--purple)" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 8 }}>{summary.completed_appointments || 0}</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {summary.paid_count || 0} cobrados en caja
          </div>
        </div>

        <div className="apple-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--text-secondary)', fontSize: 13, fontWeight: 600 }}>
            <span>Total Citas</span>
            <Scissors size={17} color="var(--orange)" />
          </div>
          <div style={{ fontSize: 28, fontWeight: 700, marginTop: 8 }}>{summary.total_appointments || 0}</div>
          <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
            {summary.cancelled_appointments || 0} canceladas
          </div>
        </div>
      </div>

      {/* Breakdown by Stylist */}
      {byStylist.length > 0 && (
        <div className="apple-card" style={{ marginBottom: 20 }}>
          <h3 style={{ margin: '0 0 14px', fontSize: 17 }}>Resumen por Peluquero</h3>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
            {byStylist.map((st) => (
              <div key={st.stylist_id} style={{ padding: 14, borderRadius: 14, background: 'var(--bg-page)', borderLeft: `4px solid ${st.stylist_color}` }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{st.stylist_name}</div>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)', margin: '4px 0' }}>
                  {st.completed_appointments} completados de {st.total_appointments} citas
                </div>
                <div style={{ fontWeight: 700, fontSize: 16 }}>{formatUsd(st.paid_usd)}</div>
                <div style={{ fontSize: 12, color: 'var(--accent)', fontWeight: 600 }}>{formatVesDirect(st.paid_ves)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Full Consolidated Table */}
      <div className="apple-card">
        <h3 style={{ margin: '0 0 14px', fontSize: 17 }}>Detalle de Todas las Citas y Trabajos</h3>
        <div className="apple-table-wrap">
          <table className="apple-table">
            <thead>
              <tr>
                <th>Fecha / Hora</th>
                <th>Cliente</th>
                <th>Origen</th>
                <th>Peluquero</th>
                <th>Servicios</th>
                <th>Estado</th>
                <th>Total $</th>
                <th>Total Bs.</th>
                <th>Pago</th>
              </tr>
            </thead>
            <tbody>
              {appointments.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ textAlign: 'center', color: 'var(--text-tertiary)', padding: 28 }}>
                    No hay registros en este rango de fechas.
                  </td>
                </tr>
              ) : (
                appointments.map((a) => (
                  <tr key={a.id}>
                    <td>
                      <strong>{a.date}</strong>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{formatTime12h(a.start_time)} – {formatTime12h(a.end_time)}</div>
                    </td>
                    <td>
                      <div>{a.client_name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{a.client_phone}</div>
                    </td>
                    <td style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>
                      {a.booking_source || 'Llamada telefónica'}
                    </td>
                    <td>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 9, height: 9, borderRadius: '50%', background: a.stylist_color }} />
                        {a.stylist_name}
                      </span>
                    </td>
                    <td style={{ fontSize: 13 }}>
                      {a.services?.map((s) => s.service_name).join(', ')}
                    </td>
                    <td>
                      <span className={`badge badge-${a.status}`}>{STATUS_LABELS[a.status]}</span>
                    </td>
                    <td><strong>{formatUsd(a.total_usd)}</strong></td>
                    <td style={{ color: 'var(--accent)', fontWeight: 600 }}>{formatVesDirect(a.total_ves)}</td>
                    <td style={{ fontSize: 12.5 }}>
                      {a.paid ? (
                        <span className="badge badge-completed">{a.payment_method}</span>
                      ) : (
                        <span style={{ color: 'var(--text-tertiary)' }}>Pendiente</span>
                      )}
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
