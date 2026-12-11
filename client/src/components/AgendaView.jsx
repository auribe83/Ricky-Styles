import React, { useState, useEffect, useCallback } from 'react';
import { Clock, CheckCircle2, Play, XCircle, Receipt, Zap, Plus, MessageSquare, Pencil } from 'lucide-react';
import { apiFetch, formatUsd, formatVes, formatVesDirect, formatTime12h, STATUS_LABELS } from '../api';
import InvoicePreviewModal, { PAYMENT_METHODS, isForeignCurrency } from './InvoicePreviewModal';

export default function AgendaView({ user, bcvRate, selectedDate, setSelectedDate, onOpenNewModal, onEditAppointment, refreshTrigger }) {
  const [appointments, setAppointments] = useState([]);
  const [stylists, setStylists] = useState([]);
  const [fiscal, setFiscal] = useState({});
  const [loading, setLoading] = useState(true);
  const [checkoutAppt, setCheckoutAppt] = useState(null);
  const [checkoutMode, setCheckoutMode] = useState('invoice');
  const [clientDoc, setClientDoc] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('Pago Móvil');
  const [paymentCondition, setPaymentCondition] = useState('Contado');
  const [invoiceStatus, setInvoiceStatus] = useState('paid');
  const [checkoutError, setCheckoutError] = useState('');
  const [submittingCheckout, setSubmittingCheckout] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState(null);
  const [stylistNoteDraft, setStylistNoteDraft] = useState('');
  const [noteAppt, setNoteAppt] = useState(null);

  const loadAgenda = useCallback(async () => {
    setLoading(true);
    try {
      const [apptRes, stRes, fiscalRes] = await Promise.all([
        apiFetch(`/api/appointments?date=${selectedDate}`),
        apiFetch('/api/users/stylists'),
        apiFetch('/api/invoices/fiscal-settings').catch(() => ({ fiscal: {} }))
      ]);
      setAppointments(apptRes.appointments || []);
      setStylists(stRes.stylists || []);
      setFiscal(fiscalRes.fiscal || {});
    } finally {
      setLoading(false);
    }
  }, [selectedDate]);

  useEffect(() => {
    loadAgenda();
  }, [loadAgenda, refreshTrigger]);

  async function updateStatus(id, status) {
    await apiFetch(`/api/appointments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
    loadAgenda();
  }

  function openCheckout(appt) {
    setCheckoutAppt(appt);
    setCheckoutMode('invoice');
    setClientDoc(appt.client_doc || '');
    setPaymentMethod('Pago Móvil');
    setPaymentCondition('Contado');
    setInvoiceStatus('paid');
    setCheckoutError('');
  }

  async function handleCheckout(e) {
    e.preventDefault();
    if (!checkoutAppt || submittingCheckout) return;
    setCheckoutError('');
    setSubmittingCheckout(true);
    try {
      if (checkoutMode === 'quick') {
        await apiFetch(`/api/appointments/${checkoutAppt.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            status: 'completed',
            paid: 1,
            payment_method: paymentMethod
          })
        });
        setCheckoutAppt(null);
        loadAgenda();
      } else {
        const res = await apiFetch('/api/invoices', {
          method: 'POST',
          body: JSON.stringify({
            appointment_id: checkoutAppt.id,
            client_doc: clientDoc,
            payment_method: paymentMethod,
            payment_condition: paymentCondition,
            status: invoiceStatus
          })
        });
        setCheckoutAppt(null);
        setPreviewInvoice(res.invoice);
        loadAgenda();
      }
    } catch (err) {
      setCheckoutError(err.message || 'No se pudo procesar el cobro.');
    } finally {
      setSubmittingCheckout(false);
    }
  }

  async function handleSaveStylistNote(e) {
    e.preventDefault();
    if (!noteAppt) return;
    await apiFetch(`/api/appointments/${noteAppt.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ stylist_notes: stylistNoteDraft })
    });
    setNoteAppt(null);
    loadAgenda();
  }

  const visibleStylists = user.role === 'stylist'
    ? stylists.filter((s) => s.id === user.id)
    : stylists;

  return (
    <div className="animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">
            {user.role === 'stylist' ? 'Mi Agenda' : 'Agenda del Día'}
          </h1>
          <p className="page-subtitle">
            Horario de atención: 09:00 am – 08:00 pm (Venezuela) • {appointments.filter((a) => a.status !== 'cancelled').length} citas activas
          </p>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <input
            type="date"
            className="apple-input"
            style={{ width: 'auto' }}
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
          />
        </div>
      </div>

      {loading ? (
        <div className="apple-card" style={{ textAlign: 'center', padding: 48, color: 'var(--text-secondary)' }}>
          Cargando agenda...
        </div>
      ) : visibleStylists.length === 0 ? (
        <div className="apple-card" style={{ textAlign: 'center', padding: 48, color: 'var(--text-secondary)' }}>
          No hay peluqueros activos configurados.
        </div>
      ) : (
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))',
          gap: 18,
          alignItems: 'start'
        }}>
          {visibleStylists.map((stylist) => {
            const list = appointments.filter((a) => a.stylist_id === stylist.id);
            return (
              <div key={stylist.id} className="apple-card" style={{ padding: 18 }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingBottom: 14,
                  marginBottom: 14,
                  borderBottom: '1px solid var(--border)'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <span style={{
                      width: 12, height: 12, borderRadius: '50%',
                      background: stylist.color || 'var(--accent)'
                    }} />
                    <div>
                      <div style={{ fontWeight: 700, fontSize: 16 }}>{stylist.name}</div>
                      <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{stylist.specialty || 'Estilista'}</div>
                    </div>
                  </div>
                  <span className="badge" style={{ background: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}>
                    {list.filter((a) => a.status !== 'cancelled').length} citas
                  </span>
                </div>

                {list.length === 0 ? (
                  <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--text-tertiary)', fontSize: 13.5 }}>
                    Sin citas para esta fecha
                  </div>
                ) : (
                  <div style={{ display: 'grid', gap: 12 }}>
                    {list.map((appt) => (
                      <div
                        key={appt.id}
                        style={{
                          padding: 14,
                          borderRadius: 16,
                          background: '#fbfbfd',
                          border: '1px solid var(--border)',
                          borderLeft: `4px solid ${stylist.color || 'var(--accent)'}`,
                          opacity: appt.status === 'cancelled' ? 0.55 : 1
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 13, fontWeight: 700 }}>
                            <Clock size={14} color="var(--accent)" />
                            {formatTime12h(appt.start_time)} – {formatTime12h(appt.end_time)}
                          </span>
                          <span className={`badge badge-${appt.status}`}>
                            {STATUS_LABELS[appt.status]}
                          </span>
                        </div>

                        <div style={{ fontWeight: 600, fontSize: 15 }}>{appt.client_name}</div>
                        <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginBottom: 8 }}>
                          Tel: {appt.client_phone} • {appt.booking_source || 'Llamada telefónica'}
                        </div>

                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginBottom: 8 }}>
                          {appt.services?.map((s, idx) => (
                            <span key={idx} style={{
                              fontSize: 11.5,
                              padding: '3px 8px',
                              borderRadius: 8,
                              background: '#fff',
                              border: '1px solid var(--border)'
                            }}>
                              {s.service_name}
                            </span>
                          ))}
                        </div>

                        {(appt.notes || appt.stylist_notes) && (
                          <div style={{ fontSize: 12, color: 'var(--text-secondary)', background: '#fff', padding: '6px 10px', borderRadius: 10, marginBottom: 8 }}>
                            {appt.notes && <div><strong>Nota:</strong> {appt.notes}</div>}
                            {appt.stylist_notes && <div><strong>Trabajo:</strong> {appt.stylist_notes}</div>}
                          </div>
                        )}

                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 6, borderTop: '1px solid rgba(0,0,0,0.05)' }}>
                          <div>
                            <div style={{ fontWeight: 700, fontSize: 14 }}>{formatUsd(appt.total_usd)}</div>
                            <div style={{ fontSize: 11.5, color: 'var(--accent)', fontWeight: 600 }}>
                              {formatVes(appt.total_usd, bcvRate)}
                            </div>
                          </div>

                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {appt.status !== 'cancelled' && appt.status !== 'completed' && (
                              <>
                                {appt.status !== 'in_progress' && (
                                  <button className="btn btn-secondary btn-sm" title="Iniciar atención" onClick={() => updateStatus(appt.id, 'in_progress')}>
                                    <Play size={13} />
                                  </button>
                                )}
                                {user.role === 'stylist' ? (
                                  <button className="btn btn-primary btn-sm" title="Marcar completada" onClick={() => updateStatus(appt.id, 'completed')}>
                                    <CheckCircle2 size={13} /> Listo
                                  </button>
                                ) : (
                                  <button className="btn btn-primary btn-sm" title="Facturar o cobrar cita" onClick={() => openCheckout(appt)}>
                                    <Receipt size={13} /> Facturar
                                  </button>
                                )}
                              </>
                            )}

                            {appt.status === 'completed' && appt.paid === 0 && user.role !== 'stylist' && (
                              <button className="btn btn-primary btn-sm" title="Facturar o registrar pago" onClick={() => openCheckout(appt)}>
                                <Receipt size={13} /> Facturar
                              </button>
                            )}

                            {appt.paid === 1 && (
                              <>
                                <span className="badge badge-completed">Pagado ({appt.payment_method})</span>
                                {appt.invoice_number && (
                                  <span
                                    className="badge"
                                    style={{
                                      background: 'rgba(10, 132, 255, 0.12)',
                                      color: 'var(--accent)',
                                      fontWeight: 600
                                    }}
                                  >
                                    Facturado N° {appt.invoice_number}
                                  </span>
                                )}
                              </>
                            )}

                            <button
                              className="btn btn-secondary btn-sm"
                              title="Agregar nota técnica"
                              onClick={() => {
                                setNoteAppt(appt);
                                setStylistNoteDraft(appt.stylist_notes || '');
                              }}
                            >
                              <MessageSquare size={13} />
                            </button>

                            {user.role !== 'stylist' && appt.status !== 'cancelled' && appt.status !== 'completed' && (
                              <>
                                <button className="btn btn-secondary btn-sm" title="Reprogramar / Editar cita" onClick={() => onEditAppointment(appt)}>
                                  <Pencil size={13} />
                                </button>
                                <button className="btn btn-danger btn-sm" title="Cancelar cita" onClick={() => updateStatus(appt.id, 'cancelled')}>
                                  <XCircle size={13} />
                                </button>
                              </>
                            )}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Unified Checkout / Invoice Modal */}
      {checkoutAppt && (
        <div className="modal-backdrop" onClick={() => setCheckoutAppt(null)}>
          <div className="modal-sheet" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: '0 0 4px', fontSize: 20 }}>Procesar Cobro</h2>
            <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)', fontSize: 14 }}>
              Cliente: <strong>{checkoutAppt.client_name}</strong>
            </p>

            {/* Mode switcher */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: '1fr 1fr',
              gap: 6,
              padding: 4,
              background: 'var(--bg-page)',
              borderRadius: 12,
              marginBottom: 16
            }}>
              <button
                type="button"
                className={`btn btn-sm ${checkoutMode === 'invoice' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ justifyContent: 'center', border: 'none' }}
                onClick={() => { setCheckoutMode('invoice'); setCheckoutError(''); }}
              >
                <Receipt size={14} /> Emitir Factura
              </button>
              <button
                type="button"
                className={`btn btn-sm ${checkoutMode === 'quick' ? 'btn-primary' : 'btn-secondary'}`}
                style={{ justifyContent: 'center', border: 'none' }}
                onClick={() => { setCheckoutMode('quick'); setCheckoutError(''); }}
              >
                <Zap size={14} /> Cobro Rápido
              </button>
            </div>

            {checkoutError && (
              <div style={{
                marginBottom: 14,
                padding: '10px 12px',
                borderRadius: 10,
                background: 'rgba(255,59,48,0.1)',
                color: 'var(--red)',
                fontSize: 13,
                fontWeight: 500
              }}>
                {checkoutError}
              </div>
            )}

            <form onSubmit={handleCheckout} style={{ display: 'grid', gap: 14 }}>
              {checkoutMode === 'invoice' ? (
                <>
                  <div>
                    <label className="field-label">Cédula o RIF del Adquirente * (Obligatorio SENIAT)</label>
                    <input
                      className="apple-input"
                      placeholder="Ej. V-12345678 o J-12345678-9"
                      value={clientDoc}
                      onChange={(e) => setClientDoc(e.target.value)}
                      required
                    />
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

                  {(() => {
                    const base = Number(checkoutAppt.total_usd || 0);
                    const ivaRate = Number(fiscal.fiscal_iva_rate ?? 16);
                    const iva = Number(((base * ivaRate) / 100).toFixed(2));
                    const preIgtf = base + iva;
                    const igtf = isForeignCurrency(paymentMethod) ? Number(((preIgtf * 3) / 100).toFixed(2)) : 0;
                    const total = Number((preIgtf + igtf).toFixed(2));
                    const totalBs = Number((total * Number(bcvRate || 0)).toFixed(2));
                    return (
                      <div style={{ background: 'var(--bg-page)', padding: '12px 14px', borderRadius: 14, fontSize: 13, display: 'grid', gap: 4, fontVariantNumeric: 'tabular-nums' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>Base Imponible:</span>
                          <span>{formatUsd(base)}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                          <span>IVA ({ivaRate}%):</span>
                          <span>{formatUsd(iva)}</span>
                        </div>
                        {igtf > 0 && (
                          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                            <span>IGTF (3% Divisas):</span>
                            <span>{formatUsd(igtf)}</span>
                          </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 15, paddingTop: 4, borderTop: '1px dashed var(--border)' }}>
                          <span>Total a Facturar:</span>
                          <span>{formatUsd(total)}</span>
                        </div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 600, color: 'var(--accent)' }}>
                          <span>En Bolívares (Tasa BCV: Bs. {Number(bcvRate || 0).toFixed(2)}):</span>
                          <span>{formatVesDirect(totalBs)}</span>
                        </div>
                      </div>
                    );
                  })()}
                </>
              ) : (
                <>
                  <div style={{ background: 'var(--bg-page)', padding: 14, borderRadius: 14 }}>
                    <div style={{ fontSize: 22, fontWeight: 700 }}>{formatUsd(checkoutAppt.total_usd)}</div>
                    <div style={{ fontSize: 14, fontWeight: 600, color: 'var(--accent)' }}>
                      {formatVes(checkoutAppt.total_usd, bcvRate)} (Tasa BCV: Bs. {Number(bcvRate).toFixed(2)})
                    </div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                      Marca la cita como pagada sin emitir factura fiscal (podrás facturarla luego si es necesario).
                    </div>
                  </div>
                  <div>
                    <label className="field-label">Método de pago</label>
                    <select className="apple-select" value={paymentMethod} onChange={(e) => setPaymentMethod(e.target.value)}>
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                  </div>
                </>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setCheckoutAppt(null)}>Cancelar</button>
                <button type="submit" className="btn btn-primary" disabled={submittingCheckout}>
                  {submittingCheckout
                    ? 'Procesando...'
                    : checkoutMode === 'invoice'
                      ? 'Emitir Factura y Cobrar'
                      : 'Confirmar Cobro Rápido'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Invoice Preview after issuing from Agenda */}
      <InvoicePreviewModal
        invoice={previewInvoice}
        fiscal={fiscal}
        user={user}
        onClose={() => setPreviewInvoice(null)}
      />

      {/* Stylist Note Modal */}
      {noteAppt && (
        <div className="modal-backdrop" onClick={() => setNoteAppt(null)}>
          <div className="modal-sheet" style={{ maxWidth: 440 }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ margin: '0 0 8px', fontSize: 20 }}>Nota del Trabajo</h2>
            <p style={{ margin: '0 0 14px', color: 'var(--text-secondary)', fontSize: 13.5 }}>
              Cliente: <strong>{noteAppt.client_name}</strong>
            </p>
            <form onSubmit={handleSaveStylistNote} style={{ display: 'grid', gap: 14 }}>
              <textarea
                rows={3}
                className="apple-textarea"
                placeholder="Ej. Fórmula de tinte 7.1 + peróxido 20 vol..."
                value={stylistNoteDraft}
                onChange={(e) => setStylistNoteDraft(e.target.value)}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setNoteAppt(null)}>Cerrar</button>
                <button type="submit" className="btn btn-primary">Guardar nota</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
