import React from 'react';
import {
  Scissors, Calendar, CalendarCheck, Users, Sparkles, BarChart3, UserCog,
  Receipt, PhoneCall, HardDriveDownload, LogOut, X
} from 'lucide-react';
import { ROLE_LABELS } from '../api';

export default function Sidebar({
  user,
  activeTab,
  setActiveTab,
  onLogout,
  mobileOpen,
  onCloseMobile
}) {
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

  function handleSelect(tabId) {
    setActiveTab(tabId);
    onCloseMobile?.();
  }

  return (
    <>
      {mobileOpen && (
        <div
          className="sidebar-backdrop"
          onClick={onCloseMobile}
          aria-hidden="true"
        />
      )}

      <aside className={`apple-sidebar ${mobileOpen ? 'open' : ''}`} aria-label="Menú principal">
        <div className="sidebar-header">
          <div className="brand">
            <div className="brand-mark">
              <Scissors size={18} />
            </div>
            <div>
              <div>Ricky Styles</div>
              <div style={{ fontSize: 11.5, fontWeight: 500, color: 'var(--text-secondary)', marginTop: -2 }}>
                {user.name} • {ROLE_LABELS[user.role]}
              </div>
            </div>
          </div>

          <button
            type="button"
            className="sidebar-close-btn"
            onClick={onCloseMobile}
            aria-label="Cerrar menú"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="sidebar-nav" aria-label="Secciones">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={`sidebar-item ${isActive ? 'active' : ''}`}
                onClick={() => handleSelect(tab.id)}
              >
                <Icon size={17} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="sidebar-footer">
          <button
            type="button"
            className="sidebar-item sidebar-logout"
            onClick={onLogout}
          >
            <LogOut size={17} />
            <span>Cerrar sesión</span>
          </button>
        </div>
      </aside>
    </>
  );
}
