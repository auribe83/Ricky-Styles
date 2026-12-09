import React, { useState } from 'react';
import { Plus, RefreshCw, DollarSign, Menu } from 'lucide-react';

export default function Navbar({
  user,
  bcvInfo,
  onRefreshBcv,
  onUpdateManualBcv,
  onNewAppointment,
  onOpenMobileMenu
}) {
  const [editingBcv, setEditingBcv] = useState(false);
  const [manualRate, setManualRate] = useState('');

  function handleSaveManual(e) {
    e.preventDefault();
    if (Number(manualRate) > 0) {
      onUpdateManualBcv(Number(manualRate));
      setEditingBcv(false);
    }
  }

  return (
    <header className="apple-topbar">
      <div className="topbar-inner">
        <div className="topbar-left">
          <button
            type="button"
            className="mobile-menu-btn"
            onClick={onOpenMobileMenu}
            aria-label="Abrir menú"
          >
            <Menu size={20} />
          </button>
          <span className="topbar-mobile-title">Ricky Styles</span>
        </div>

        <div className="topbar-actions">
          <div className="bcv-pill" title={bcvInfo?.source || 'Tasa BCV'}>
            <DollarSign size={14} />
            <span>BCV: Bs. {Number(bcvInfo?.rate || 0).toFixed(2)}</span>
            <button
              type="button"
              onClick={onRefreshBcv}
              title="Actualizar tasa desde API del BCV"
              style={{ border: 'none', background: 'transparent', color: 'inherit', cursor: 'pointer', padding: 0, display: 'grid' }}
            >
              <RefreshCw size={13} />
            </button>
            {user.role === 'admin' && (
              <button
                type="button"
                onClick={() => {
                  setManualRate(String(bcvInfo?.rate || ''));
                  setEditingBcv(!editingBcv);
                }}
                style={{
                  border: 'none',
                  background: 'rgba(0,113,227,0.12)',
                  color: 'var(--accent)',
                  borderRadius: 6,
                  padding: '2px 6px',
                  fontSize: 11,
                  fontWeight: 600,
                  cursor: 'pointer'
                }}
              >
                Ajustar
              </button>
            )}
          </div>

          {(user.role === 'admin' || user.role === 'reception') && (
            <button className="btn btn-primary btn-sm" onClick={onNewAppointment}>
              <Plus size={15} />
              Nueva Cita
            </button>
          )}
        </div>
      </div>

      {editingBcv && user.role === 'admin' && (
        <div style={{
          borderTop: '1px solid var(--border)',
          background: 'rgba(255,255,255,0.92)',
          padding: '10px 24px'
        }}>
          <form onSubmit={handleSaveManual} style={{ maxWidth: 1280, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span style={{ fontSize: 13, fontWeight: 600 }}>Ajuste manual de tasa BCV (Bs por $1):</span>
            <input
              type="number"
              step="0.01"
              className="apple-input"
              style={{ width: 140, padding: '6px 10px' }}
              value={manualRate}
              onChange={(e) => setManualRate(e.target.value)}
            />
            <button type="submit" className="btn btn-primary btn-sm">Guardar tasa</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => setEditingBcv(false)}>Cancelar</button>
          </form>
        </div>
      )}
    </header>
  );
}
