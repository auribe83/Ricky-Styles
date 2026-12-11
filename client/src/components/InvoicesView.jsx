import React, { useState, useEffect, useCallback } from 'react';
import { Receipt, Plus, Printer, Search, X, Settings, CheckCircle2, Ban } from 'lucide-react';
import { apiFetch, formatUsd, formatVesDirect, formatTime12h } from '../api';
import InvoicePreviewModal, { PAYMENT_METHODS, isForeignCurrency, INVOICE_STATUS_META } from './InvoicePreviewModal';

export default function InvoicesView({ user, bcvRate }) {
  const [invoices, setInvoices] = useState([]);
  const [fiscal, setFiscal] = useState({});
  const [pendingAppointments, setPendingAppointments] = useState([]);
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showNew, setShowNew] = useState(false);
  const [showFiscal, setShowFiscal] = useState(false);
  const [fiscalForm, setFiscalForm] = useState({});
  const [selectedApptId, setSelectedApptId] = useState('');
  const [apptSearch, setApptSearch] = useState('');
  const [apptStylistFilter, setApptStylistFilter] = useState('');
  const [clientDoc, setClientDoc] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Pago Móvil');
  const [paymentCondition, setPaymentCondition] = useState('Contado');
  const [invoiceStatus, setInvoiceStatus] = useState('paid');
  const [previewInvoice, setPreviewInvoice] = useState(null);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    const statusParam = statusFilter !== 'all' ? `&status=${statusFilter}` : '';
    const [invRes, apptRes] = await Promise.all([
      apiFetch(`/api/invoices?q=${encodeURIComponent(query)}${statusParam}`),
      apiFetch('/api/appointments')
    ]);
    setInvoices(invRes.invoices || []);
    setFiscal(invRes.fiscal || {});
    setFiscalForm(invRes.fiscal || {});
    const invoicedIds = new Set(
      (invRes.invoices || [])
        .filter((i) => (i.status || 'paid') !== 'cancelled')
        .map((i) => i.appointment_id)
    );
    const billable = (apptRes.appointments || []).filter(
      (a) => a.status === 'completed' && !invoicedIds.has(a.id)
    );
    setPendingAppointments(billable);
  }, [query, statusFilter]);

  useEffect(() => {
    const t = setTimeout(loadData, 180);
    return () => clearTimeout(t);
  }, [loadData]);

  async function handleCreateInvoice(e) {
    e.preventDefault();
    setError('');
    if (!selectedApptId) {
      setError('Busca y selecciona una cita para facturar.');
      return;
    }
    try {
      const res = await apiFetch('/api/invoices', {
        method: 'POST',
        body: JSON.stringify({
          appointment_id: Number(selectedApptId),
          client_doc: clientDoc,
          payment_method: paymentMethod,
          payment_condition: paymentCondition,
          status: invoiceStatus
        })
      });
      setShowNew(false);
      setSelectedApptId('');
      setApptSearch('');
      setApptStylistFilter('');
      setClientDoc('');
      setPaymentCondition('Contado');
      setInvoiceStatus('paid');
      setPreviewInvoice(res.invoice);
      loadData();
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleChangeStatus(inv, nextStatus) {
    if (nextStatus === 'cancelled') {
      if (!window.confirm(`¿Seguro que deseas anular la factura N° ${inv.invoice_number}? Esta acción la marcará como ANULADA.`)) {
        return;
      }
    }
    try {
      const res = await apiFetch(`/api/invoices/${inv.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus })
      });
      if (previewInvoice?.id === inv.id) {
        setPreviewInvoice({ ...previewInvoice, status: res.invoice.status });
      }
      loadData();
    } catch (err) {
      alert(err.message);
    }
  }

  async function handleSaveFiscal(e) {
    e.preventDefault();
    const res = await apiFetch('/api/invoices/fiscal-settings', {
      method: 'PUT',
      body: JSON.stringify(fiscalForm)
    });
    setFiscal(res.fiscal);
    setShowFiscal(false);
  }

  return (
    <div className="animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Facturación SENIAT</h1>
          <p className="page-subtitle">
            Adaptada a Providencia SNAT/2026/00093 • N° de Control, IVA, Fecha/Hora con segundos y Multimoneda BCV
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {user?.role === 'admin' && (
            <button className="btn btn-secondary" onClick={() => setShowFiscal(true)}>
              <Settings size={16} />
              Datos Fiscales
            </button>
          )}
          <button
            className="btn btn-primary"
            onClick={() => {
              setSelectedApptId('');
              setApptSearch('');
              setApptStylistFilter('');
              setClientDoc('');
              setError('');
              setShowNew(true);
            }}
          >
            <Plus size={16} />
            Emitir Factura
          </button>
        </div>
      </div>

      <div className="apple-card" style={{ marginBottom: 20, padding: 14, display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: '1 1 260px' }}>
          <Search size={16} style={{ position: 'absolute', left: 14, top: 13, color: 'var(--text-tertiary)' }} />
          <input
            className="apple-input"
            style={{ paddingLeft: 40 }}
            placeholder="Buscar por N° Factura, N° Control, cliente o Cédula/RIF..."
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <select
          className="apple-select"
          style={{ width: 'auto', minWidth: 170 }}
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">Todos los estatus</option>
          <option value="paid">Pagadas</option>
          <option value="pending">Pendientes</option>
          <option value="cancelled">Anuladas</option>
        </select>
      </div>

      <div className="apple-card" style={{ padding: 0, overflow: 'hidden' }}>
        <div className="apple-table-wrap">
          <table className="apple-table" style={{ fontSize: 13.5 }}>
            <thead>
              <tr>
                <th>N° Factura / Control</th>
                <th>Emisión</th>
                <th>Cliente</th>
                <th>Cédula / RIF</th>
                <th>Base + Impuestos</th>
                <th>Total $</th>
                <th>Total Bs.</th>
                <th>Estatus</th>
                <th style={{ textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {invoices.length === 0 ? (
                <tr><td colSpan={9} style={{ textAlign: 'center', padding: 28, color: 'var(--text-tertiary)' }}>No hay facturas emitidas con estos filtros.</td></tr>
              ) : (
                invoices.map((inv) => {
                  const st = INVOICE_STATUS_META[inv.status || 'paid'] || INVOICE_STATUS_META.paid;
                  return (
                    <tr key={inv.id} style={{ opacity: inv.status === 'cancelled' ? 0.65 : 1 }}>
                      <td>
                        <strong>{inv.invoice_number}</strong>
                        <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>Ctrl: {inv.control_number || '—'}</div>
                      </td>
                      <td style={{ fontSize: 12.5 }}>
                        <div>{inv.issued_date || '—'}</div>
                        <div style={{ color: 'var(--text-secondary)' }}>{inv.issued_time || ''}</div>
                      </td>
                      <td>
                        <div>{inv.client_name}</div>
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{inv.payment_condition || 'Contado'} • {inv.payment_method}</div>
                      </td>
                      <td>{inv.client_doc || '—'}</td>
                      <td style={{ fontSize: 12.5 }}>
                        {formatUsd(inv.subtotal_usd || inv.total_usd)} + IVA ({inv.iva_rate ?? 16}%)
                        {Number(inv.igtf_usd) > 0 && ` + IGTF (${inv.igtf_rate ?? 3}%)`}
                      </td>
                      <td style={{ fontVariantNumeric: 'tabular-nums' }}><strong>{formatUsd(inv.total_usd)}</strong></td>
                      <td style={{ color: 'var(--accent)', fontWeight: 600, fontVariantNumeric: 'tabular-nums' }}>{formatVesDirect(inv.total_ves)}</td>
                      <td>
                        <span className={`badge ${st.badgeClass}`}>{st.label}</span>
                      </td>
                      <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', gap: 6 }}>
                          {inv.status === 'pending' && (
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleChangeStatus(inv, 'paid')}
                              title="Confirmar pago de esta factura"
                            >
                              <CheckCircle2 size={13} /> Pagada
                            </button>
                          )}
                          <button className="btn btn-secondary btn-sm" onClick={() => setPreviewInvoice(inv)}>
                            <Printer size={14} /> Ver / Imprimir
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Emitir Factura */}
      {showNew && (
        <div className="modal-backdrop" onClick={() => setShowNew(false)}>
          <div className="modal-sheet" style={{ maxWidth: 490 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>Emitir Factura (SNAT/2026/00093)</h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowNew(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleCreateInvoice} style={{ display: 'grid', gap: 14 }}>
              <div>
                <label className="field-label">Buscar cita por Cédula/RIF, cliente o peluquero *</label>
                {(() => {
                  const selectedAppt = pendingAppointments.find((a) => String(a.id) === selectedApptId);
                  if (selectedAppt) {
                    return (
                      <div style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 12,
                        background: 'var(--bg-page)',
                        border: '1px solid var(--accent)'
                      }}>
                        <div style={{ fontSize: 13 }}>
                          <div style={{ fontWeight: 700 }}>
                            {selectedAppt.client_name} {selectedAppt.client_doc ? `(${selectedAppt.client_doc})` : ''}
                          </div>
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                            {selectedAppt.date} {formatTime12h(selectedAppt.start_time)} • Peluquero: {selectedAppt.stylist_name} • Base: {formatUsd(selectedAppt.total_usd)}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => {
                            setSelectedApptId('');
                            setClientDoc('');
                          }}
                        >
                          Cambiar
                        </button>
                      </div>
                    );
                  }

                  const stylistsInPending = Array.from(
                    new Set(pendingAppointments.map((a) => a.stylist_name).filter(Boolean))
                  ).sort((a, b) => a.localeCompare(b));

                  const qNorm = apptSearch.trim().toLowerCase();
                  const qDigits = qNorm.replace(/[^a-z0-9]/g, '');
                  const hasFilter = qNorm.length > 0 || apptStylistFilter !== '';

                  const filtered = hasFilter
                    ? pendingAppointments.filter((a) => {
                        if (apptStylistFilter && apptStylistFilter !== '__all__' && a.stylist_name !== apptStylistFilter) return false;
                        if (!qNorm) return true;
                        const doc = (a.client_doc || '').toLowerCase();
                        const docDigits = doc.replace(/[^a-z0-9]/g, '');
                        const name = (a.client_name || '').toLowerCase();
                        const stylist = (a.stylist_name || '').toLowerCase();
                        return (
                          doc.includes(qNorm) ||
                          (qDigits && docDigits.includes(qDigits)) ||
                          name.includes(qNorm) ||
                          stylist.includes(qNorm)
                        );
                      })
                    : [];
                  const maxResults = apptStylistFilter === '__all__' ? filtered.length : 10;

                  return (
                    <div style={{ display: 'grid', gap: 8 }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1.4fr 1fr', gap: 8 }}>
                        <div style={{ position: 'relative' }}>
                          <Search size={15} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--text-tertiary)' }} />
                          <input
                            className="apple-input"
                            style={{ paddingLeft: 36 }}
                            placeholder="Cédula, RIF o cliente..."
                            value={apptSearch}
                            onChange={(e) => setApptSearch(e.target.value)}
                            autoFocus
                          />
                        </div>
                        <select
                          className="apple-select"
                          value={apptStylistFilter}
                          onChange={(e) => setApptStylistFilter(e.target.value)}
                        >
                          <option value="">Peluquero...</option>
                          <option value="__all__">Todos</option>
                          {stylistsInPending.map((name) => (
                            <option key={name} value={name}>{name}</option>
                          ))}
                        </select>
                      </div>

                      {!hasFilter ? (
                        <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: '6px 2px' }}>
                          Escribe una cédula/cliente o elige un peluquero para buscar ({pendingAppointments.length} citas completadas por facturar).
                        </div>
                      ) : filtered.length === 0 ? (
                        <div style={{ fontSize: 12.5, color: 'var(--text-tertiary)', padding: '10px 12px', background: 'var(--bg-page)', borderRadius: 10 }}>
                          No se encontraron citas completadas por facturar con ese criterio.
                        </div>
                      ) : (
                        <div style={{
                          display: 'grid',
                          gap: 6,
                          maxHeight: 190,
                          overflowY: 'auto',
                          padding: 4,
                          background: 'var(--bg-page)',
                          borderRadius: 12
                        }}>
                          {filtered.slice(0, maxResults).map((a) => (
                            <button
                              key={a.id}
                              type="button"
                              onClick={() => {
                                const searchedDoc = /\d{5,}/.test(apptSearch) ? apptSearch.trim().toUpperCase() : '';
                                setSelectedApptId(String(a.id));
                                setClientDoc(a.client_doc || searchedDoc || '');
                              }}
                              style={{
                                textAlign: 'left',
                                padding: '8px 10px',
                                borderRadius: 10,
                                border: '1px solid var(--border)',
                                background: 'var(--bg-card, #fff)',
                                cursor: 'pointer',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                gap: 8
                              }}
                            >
                              <div>
                                <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text-primary)' }}>
                                  {a.client_name} {a.client_doc ? `(${a.client_doc})` : ''}
                                </div>
                                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                                  {a.date} {formatTime12h(a.start_time)} • {a.stylist_name}
                                </div>
                              </div>
                              <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--accent)', whiteSpace: 'nowrap' }}>
                                {formatUsd(a.total_usd)}
                              </div>
                            </button>
                          ))}
                          {filtered.length > maxResults && (
                            <div style={{ fontSize: 11.5, color: 'var(--text-tertiary)', textAlign: 'center', padding: '4px 0' }}>
                              Mostrando {maxResults} de {filtered.length} resultados. Afina tu búsqueda.
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })()}
              </div>
              <div>
                <label className="field-label">Cédula o RIF del Adquirente * (Obligatorio SENIAT)</label>
                <input className="apple-input" placeholder="Ej. V-12345678 o J-12345678-9" value={clientDoc} onChange={(e) => setClientDoc(e.target.value)} required />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-label">Condición de pago</label>
                  <select
                    className="apple-select"
                    value={paymentCondition}
                    onChange={(e) => {
                      const val = e.target.value;
                      setPaymentCondition(val);
                      setInvoiceStatus(val === 'Crédito' ? 'pending' : 'paid');
                    }}
                  >
                    <option value="Contado">Contado</option>
                    <option value="Crédito">Crédito</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Método de pago</label>
                  <select className="apple-select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                    {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>
              </div>
              <div>
                <label className="field-label">Estatus de la factura</label>
                <select className="apple-select" value={invoiceStatus} onChange={(e) => setInvoiceStatus(e.target.value)}>
                  <option value="paid">Pagada (pago recibido / verificado)</option>
                  <option value="pending">Pendiente (por cobrar / por confirmar)</option>
                </select>
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--accent)', fontWeight: 600 }}>
                Tasa BCV: Bs. {Number(bcvRate || 0).toFixed(2)} • IVA configurado: {fiscal.fiscal_iva_rate ?? 16}%
                {isForeignCurrency(paymentMethod) && ' • IGTF: 3% (Divisas)'}
              </div>
              {(() => {
                const appt = pendingAppointments.find((a) => String(a.id) === selectedApptId);
                if (!appt) return null;
                const base = Number(appt.total_usd || 0);
                const ivaRate = Number(fiscal.fiscal_iva_rate ?? 16);
                const iva = Number(((base * ivaRate) / 100).toFixed(2));
                const preIgtf = base + iva;
                const igtf = isForeignCurrency(paymentMethod) ? Number(((preIgtf * 3) / 100).toFixed(2)) : 0;
                const total = Number((preIgtf + igtf).toFixed(2));
                const totalBs = Number((total * Number(bcvRate || 0)).toFixed(2));
                return (
                  <div style={{ background: 'var(--bg-page)', padding: '10px 12px', borderRadius: 12, fontSize: 12.5, display: 'grid', gap: 4, fontVariantNumeric: 'tabular-nums' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>Base Imponible:</span>
                      <span>{formatUsd(base)}</span>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span>IVA ({ivaRate}%):</span>
                      <span>{formatUsd(iva)}</span>
                    </div>
                    {igtf > 0 && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', color: 'var(--orange)', fontWeight: 600 }}>
                        <span>IGTF (3% pago en divisas):</span>
                        <span>{formatUsd(igtf)}</span>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, paddingTop: 4, borderTop: '1px dashed var(--border)' }}>
                      <span>Total a cobrar:</span>
                      <span>{formatUsd(total)} ({formatVesDirect(totalBs)})</span>
                    </div>
                  </div>
                );
              })()}
              {error && <div style={{ color: 'var(--red)', fontSize: 13 }}>{error}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowNew(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Generar Factura</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Fiscal Settings Modal */}
      {showFiscal && (
        <div className="modal-backdrop" onClick={() => setShowFiscal(false)}>
          <div className="modal-sheet" style={{ maxWidth: 500 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>Datos Fiscales del Emisor</h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowFiscal(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSaveFiscal} style={{ display: 'grid', gap: 12 }}>
              <div>
                <label className="field-label">Razón Social</label>
                <input className="apple-input" value={fiscalForm.fiscal_name || ''} onChange={(e) => setFiscalForm({ ...fiscalForm, fiscal_name: e.target.value })} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-label">RIF del Emisor</label>
                  <input className="apple-input" value={fiscalForm.fiscal_rif || ''} onChange={(e) => setFiscalForm({ ...fiscalForm, fiscal_rif: e.target.value })} />
                </div>
                <div>
                  <label className="field-label">Teléfono Fiscal</label>
                  <input className="apple-input" value={fiscalForm.fiscal_phone || ''} onChange={(e) => setFiscalForm({ ...fiscalForm, fiscal_phone: e.target.value })} />
                </div>
              </div>
              <div>
                <label className="field-label">Domicilio Fiscal completo</label>
                <input className="apple-input" value={fiscalForm.fiscal_address || ''} onChange={(e) => setFiscalForm({ ...fiscalForm, fiscal_address: e.target.value })} />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 2fr', gap: 10 }}>
                <div>
                  <label className="field-label">Alícuota IVA (%)</label>
                  <select className="apple-select" value={fiscalForm.fiscal_iva_rate ?? '16'} onChange={(e) => setFiscalForm({ ...fiscalForm, fiscal_iva_rate: e.target.value })}>
                    <option value="16">16% (General)</option>
                    <option value="0">0% (Exento / Formal)</option>
                  </select>
                </div>
                <div>
                  <label className="field-label">Mención / Leyenda</label>
                  <input className="apple-input" value={fiscalForm.fiscal_legend || ''} onChange={(e) => setFiscalForm({ ...fiscalForm, fiscal_legend: e.target.value })} />
                </div>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 6 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowFiscal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Guardar Datos Fiscales</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* SENIAT SNAT/2026/00093 Invoice Preview */}
      <InvoicePreviewModal
        invoice={previewInvoice}
        fiscal={fiscal}
        user={user}
        onClose={() => setPreviewInvoice(null)}
        onChangeStatus={handleChangeStatus}
      />
    </div>
  );
}
