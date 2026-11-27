import React, { useState } from 'react';
import {
  Scissors, Calendar, CalendarCheck, Users, Sparkles, BarChart3, UserCog,
  Receipt, PhoneCall, HardDriveDownload, Plus, RefreshCw, LogOut, DollarSign
} from 'lucide-react';
import { ROLE_LABELS } from '../api';

export default function Navbar({
  user,
  activeTab,
  setActiveTab,
  bcvInfo,
  onRefreshBcv,
  onUpdateManualBcv,
  onNewAppointment,
  onLogout
}) {
  const [editingBcv, setEditingBcv] = useState(false);
  const [manualRate, setManualRate] = useState('');

  const tabs = [
    { id: 'agenda', label: 'Agenda', icon: Calendar, roles: ['admin', 'reception', 'stylist'] },
    { id: 'appointments', label: 'Citas', icon: CalendarCheck, roles: ['admin', 'reception', 'stylist'] },
    { id: 'calls', label: 'Llamadas', icon: PhoneCall, roles: ['admin', 'reception'] },
    { id: 'clients', label: 'Clientes', icon: Users, roles: ['admin', 'reception'] },
    { id: 'invoices', label: 'Facturación', icon: Receipt, roles: ['admin', 'reception'] },
    { id: 'services', label: 'Servicios', icon: Sparkles, roles: ['admin', 'reception', 'stylist'] },
    { id: 'consolidation', label: 'Consolidación', icon: BarChart3, roles: ['admin'] },
    { id: 'users', label: 'Equipo', icon: UserCog, roles: ['admin'] },
    { id: 'backup', label: 'Respaldo', icon: HardDriveDownload, roles: ['admin'] }
  ].filter((t) => t.roles.includes(user.role));

  function handleSaveManual(e) {
    e.preventDefault();
    if (Number(manualRate) > 0) {
      onUpdateManualBcv(Number(manualRate));
      setEditingBcv(false);
    }
  }

  return (
    <header className="apple-nav">
      <div className="nav-inner">
        <div className="brand">
          <div className="brand-mark">
            <Scissors size={18} />
          </div>
          <div>
            <div>Ricky Styles</div>
            <div style={{ fontSize: 11, fontWeight: 500, color: 'var(--text-secondary)', marginTop: -2 }}>
              {user.name} • {ROLE_LABELS[user.role]}
            </div>
          </div>
        </div>

        <nav className="segmented" aria-label="Secciones">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                className={`segmented-btn ${activeTab === tab.id ? 'active' : ''}`}
                onClick={() => setActiveTab(tab.id)}
              >
                <Icon size={15} />
                {tab.label}
              </button>
            );
          })}
        </nav>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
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

          <button className="btn btn-secondary btn-sm" onClick={onLogout} title="Cerrar sesión">
            <LogOut size={15} />
          </button>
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
