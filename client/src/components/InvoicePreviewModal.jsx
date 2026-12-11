import React from 'react';
import { Printer, CheckCircle2, Ban } from 'lucide-react';
import { formatUsd, formatVesDirect } from '../api';

export const PAYMENT_METHODS = ['Efectivo $', 'Efectivo Bs.', 'Pago Móvil', 'Punto de Venta', 'Zelle / Transferencia'];
export const isForeignCurrency = (method) => method === 'Efectivo $' || method === 'Zelle / Transferencia';

export const INVOICE_STATUS_META = {
  paid: { label: 'Pagada', badgeClass: 'badge-completed' },
  pending: { label: 'Pendiente', badgeClass: 'badge-pending' },
  cancelled: { label: 'Anulada', badgeClass: 'badge-cancelled' }
};

export default function InvoicePreviewModal({ invoice, fiscal = {}, user, onClose, onChangeStatus }) {
  if (!invoice) return null;

  const statusMeta = INVOICE_STATUS_META[invoice.status || 'paid'] || INVOICE_STATUS_META.paid;

  return (
    <div className="modal-backdrop" onClick={onClose}>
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
            <div style={{ fontSize: 13 }}><strong>N°:</strong> {invoice.invoice_number}</div>
            <div style={{ fontSize: 12.5 }}><strong>N° Control:</strong> {invoice.control_number}</div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Fecha: {invoice.issued_date}
            </div>
            <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
              Hora: {invoice.issued_time}
            </div>
            <div style={{ marginTop: 4 }}>
              <span className={`badge ${statusMeta.badgeClass}`}>
                {statusMeta.label}
              </span>
            </div>
          </div>
        </div>

        {invoice.status === 'cancelled' && (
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
          <div><strong>Adquirente:</strong> {invoice.client_name}</div>
          <div><strong>Cédula / RIF:</strong> {invoice.client_doc}</div>
          <div><strong>Teléfono:</strong> {invoice.client_phone}</div>
          <div><strong>Condición:</strong> {invoice.payment_condition || 'Contado'} ({invoice.payment_method})</div>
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
            {invoice.services?.map((s, idx) => (
              <tr key={idx}>
                <td>SRV-{String(s.service_id || idx + 1).padStart(3, '0')}</td>
                <td>
                  {s.service_name} {Number(invoice.iva_rate) === 0 ? '(E)' : ''}
                </td>
                <td>1</td>
                <td style={{ textAlign: 'right' }}>{formatUsd(s.price_usd)}</td>
                <td style={{ textAlign: 'right' }}>{formatVesDirect(Number(s.price_usd) * Number(invoice.bcv_rate))}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10, display: 'grid', gap: 5, fontSize: 13 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>Base Imponible:</span>
            <span>{formatUsd(invoice.subtotal_usd)} / {formatVesDirect(invoice.subtotal_ves)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span>IVA ({invoice.iva_rate ?? 16}%):</span>
            <span>{formatUsd(invoice.iva_usd)} / {formatVesDirect(invoice.iva_ves)}</span>
          </div>
          {Number(invoice.igtf_usd) > 0 && (
            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
              <span>IGTF ({invoice.igtf_rate ?? 3}%):</span>
              <span>{formatUsd(invoice.igtf_usd)} / {formatVesDirect(invoice.igtf_ves)}</span>
            </div>
          )}
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 15, paddingTop: 4, borderTop: '1px dashed var(--border)' }}>
            <span>TOTAL A PAGAR:</span>
            <span>{formatUsd(invoice.total_usd)}</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, fontSize: 15, color: 'var(--accent)' }}>
            <span>Equivalente en Bolívares (Tasa BCV: Bs. {Number(invoice.bcv_rate).toFixed(4)}):</span>
            <span>{formatVesDirect(invoice.total_ves)}</span>
          </div>
        </div>

        <div style={{ marginTop: 12, fontSize: 11, color: 'var(--text-tertiary)', textAlign: 'center' }}>
          {fiscal.fiscal_legend || 'Documento digital emitido conforme a la Providencia SNAT/2026/00093 (SENIAT)'}
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
          <div style={{ display: 'flex', gap: 8 }}>
            {onChangeStatus && invoice.status === 'pending' && (
              <button className="btn btn-primary btn-sm" onClick={() => onChangeStatus(invoice, 'paid')}>
                <CheckCircle2 size={14} /> Marcar Pagada
              </button>
            )}
            {onChangeStatus && user?.role === 'admin' && invoice.status !== 'cancelled' && (
              <button className="btn btn-danger btn-sm" onClick={() => onChangeStatus(invoice, 'cancelled')}>
                <Ban size={14} /> Anular Factura
              </button>
            )}
          </div>
          <div style={{ display: 'flex', gap: 10, marginLeft: 'auto' }}>
            <button className="btn btn-secondary" onClick={onClose}>Cerrar</button>
            <button className="btn btn-primary" onClick={() => window.print()}>
              <Printer size={15} /> Imprimir / PDF
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
