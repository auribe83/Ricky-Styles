import React, { useState, useEffect, useCallback } from 'react';
import { Receipt, Plus, Printer, Search, X, Settings, CheckCircle2, Ban } from 'lucide-react';
import { apiFetch, formatUsd, formatVesDirect, formatTime12h } from '../api';

const PAYMENT_METHODS = ['Efectivo $', 'Efectivo Bs.', 'Pago Móvil', 'Punto de Venta', 'Zelle / Transferencia'];
const isForeignCurrency = (method) => method === 'Efectivo $' || method === 'Zelle / Transferencia';

const INVOICE_STATUS_META = {
  paid: { label: 'Pagada', badgeClass: 'badge-completed' },
  pending: { label: 'Pendiente', badgeClass: 'badge-pending' },
  cancelled: { label: 'Anulada', badgeClass: 'badge-cancelled' }
};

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
      (a) => a.status !== 'cancelled' && !invoicedIds.has(a.id)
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
          <button className="btn btn-primary" onClick={() => setShowNew(true)}>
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
                <label className="field-label">Selecciona la cita *</label>
                <select
                  className="apple-select"
                  value={selectedApptId}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedApptId(val);
                    const found = pendingAppointments.find((a) => String(a.id) === val);
                    setClientDoc(found?.client_doc || '');
                  }}
                  required
                >
                  <option value="">-- Citas por facturar ({pendingAppointments.length}) --</option>
                  {pendingAppointments.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.date} {formatTime12h(a.start_time)} • {a.client_name} {a.client_doc ? `(${a.client_doc})` : ''} — Base: {formatUsd(a.total_usd)}
                    </option>
                  ))}
                </select>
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
      {previewInvoice && (
        <div className="modal-backdrop" onClick={() => setPreviewInvoice(null)}>
          <div className="modal-sheet" style={{ maxWidth: 520 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1.5px solid var(--text-primary)', paddingBottom: 12, marginBottom: 12 }}>
              <div>
                <div style={{ fontWeight: 800, fontSize: 18 }}>{fiscal.fiscal_name || 'Ricky Styles C.A.'}</div>
                <div style={{ fontSize: 12.5 }}><strong>RIF:</strong> {fiscal.fiscal_rif || 'J-00000000-0'}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{fiscal.fiscal_address}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Tel: {fiscal.fiscal_phone}</div>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontWeight: 800, fontSize: 18, color: 'var(--accent)', letterSpacing: '0.04em' }}>FACTURA</div>
                <div style={{ fontSize: 13 }}><strong>N°:</strong> {previewInvoice.invoice_number}</div>
                <div style={{ fontSize: 12.5 }}><strong>N° Control:</strong> {previewInvoice.control_number}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Fecha: {previewInvoice.issued_date}
                </div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  Hora: {previewInvoice.issued_time}
                </div>
                <div style={{ marginTop: 4 }}>
                  <span className={`badge ${(INVOICE_STATUS_META[previewInvoice.status || 'paid'] || INVOICE_STATUS_META.paid).badgeClass}`}>
                    {(INVOICE_STATUS_META[previewInvoice.status || 'paid'] || INVOICE_STATUS_META.paid).label}
                  </span>
                </div>
              </div>
            </div>

            {previewInvoice.status === 'cancelled' && (
              <div style={{
                marginBottom: 12,
                padding: '8px 12px',
                borderRadius: 10,
                background: 'rgba(255,59,48,0.1)',
                color: 'var(--red)',
                fontWeight: 700,
                fontSize: 13,
                textAlign: 'center',
                letterSpacing: '0.04em'
              }}>
                DOCUMENTO ANULADO
              </div>
            )}

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 13, marginBottom: 14, background: 'var(--bg-page)', padding: 10, borderRadius: 10 }}>
              <div><strong>Adquirente:</strong> {previewInvoice.client_name}</div>
              <div><strong>Cédula / RIF:</strong> {previewInvoice.client_doc}</div>
              <div><strong>Teléfono:</strong> {previewInvoice.client_phone}</div>
              <div><strong>Condición:</strong> {previewInvoice.payment_condition || 'Contado'} ({previewInvoice.payment_method})</div>
            </div>

            <table className="apple-table" style={{ fontSize: 12.5, marginBottom: 12 }}>
              <thead>
                <tr>
                  <th>Cód.</th>
                  <th>Descripción</th>
                  <th>Cant.</th>
                  <th style={{ textAlign: 'right' }}>Monto $</th>
                  <th style={{ textAlign: 'right' }}>Monto Bs.</th>
                </tr>
              </thead>
              <tbody>
                {previewInvoice.services?.map((s, idx) => (
                  <tr key={idx}>
                    <td>SRV-{String(s.service_id || idx + 1).padStart(3, '0')}</td>
                    <td>
                      {s.service_name} {Number(previewInvoice.iva_rate) === 0 ? '(E)' : ''}
                    </td>
                    <td>1</td>
                    <td style={{ textAlign: 'right' }}>{formatUsd(s.price_usd)}</td>
                    <td style={{ textAlign: 'right' }}>{formatVesDirect(Number(s.price_usd) * Number(previewInvoice.bcv_rate))}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'grid', gap: 5, fontSize: 13 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>Base Imponible:</span>
                <span>{formatUsd(previewInvoice.subtotal_usd)} / {formatVesDirect(previewInvoice.subtotal_ves)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span>IVA ({previewInvoice.iva_rate ?? 16}%):</span>
                <span>{formatUsd(previewInvoice.iva_usd)} / {formatVesDirect(previewInvoice.iva_ves)}</span>
              </div>
              {Number(previewInvoice.igtf_usd) > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span>IGTF ({previewInvoice.igtf_rate ?? 3}%):</span>
                  <span>{formatUsd(previewInvoice.igtf_usd)} / {formatVesDirect(previewInvoice.igtf_ves)}</span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 15, paddingTop: 4, borderTop: '1px dashed var(--border)' }}>
                <span>TOTAL A PAGAR:</span>
                <span>{formatUsd(previewInvoice.total_usd)}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 15, color: 'var(--accent)' }}>
                <span>Equivalente en Bolívares (Tasa BCV: Bs. {Number(previewInvoice.bcv_rate).toFixed(4)}):</span>
                <span>{formatVesDirect(previewInvoice.total_ves)}</span>
              </div>
            </div>

            <div style={{ marginTop: 12, fontSize: 11, color: 'var(--text-tertiary)', textAlign: 'center' }}>
              {fiscal.fiscal_legend || 'Documento digital emitido conforme a la Providencia SNAT/2026/00093 (SENIAT)'}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', gap: 8 }}>
                {previewInvoice.status === 'pending' && (
                  <button className="btn btn-primary btn-sm" onClick={() => handleChangeStatus(previewInvoice, 'paid')}>
                    <CheckCircle2 size={14} /> Marcar Pagada
                  </button>
                )}
                {user?.role === 'admin' && previewInvoice.status !== 'cancelled' && (
                  <button className="btn btn-danger btn-sm" onClick={() => handleChangeStatus(previewInvoice, 'cancelled')}>
                    <Ban size={14} /> Anular Factura
                  </button>
                )}
              </div>
              <div style={{ display: 'flex', gap: 10, marginLeft: 'auto' }}>
                <button className="btn btn-secondary" onClick={() => setPreviewInvoice(null)}>Cerrar</button>
                <button className="btn btn-primary" onClick={() => window.print()}>
                  <Printer size={15} /> Imprimir / PDF
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
