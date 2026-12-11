import React, { useState, useEffect, useCallback } from 'react';
import { Bot } from 'lucide-react';
import { apiFetch, getToken, setToken, getVenezuelaToday } from './api';
import LoginView from './components/LoginView';
import Navbar from './components/Navbar';
import Sidebar from './components/Sidebar';
import AgendaView from './components/AgendaView';
import AppointmentsView from './components/AppointmentsView';
import CallsView from './components/CallsView';
import ClientsView from './components/ClientsView';
import InvoicesView from './components/InvoicesView';
import ServicesView from './components/ServicesView';
import UsersView from './components/UsersView';
import ConsolidationView from './components/ConsolidationView';
import BackupView from './components/BackupView';
import NewAppointmentModal from './components/NewAppointmentModal';
import BotAssistant from './components/BotAssistant';

export default function App() {
  const [user, setUser] = useState(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [activeTab, setActiveTab] = useState('agenda');
  const [bcvInfo, setBcvInfo] = useState({ rate: 0, source: '' });
  const [selectedDate, setSelectedDate] = useState(getVenezuelaToday());
  const [showNewAppt, setShowNewAppt] = useState(false);
  const [prefillClient, setPrefillClient] = useState(null);
  const [editingAppointment, setEditingAppointment] = useState(null);
  const [invoicePrefillAppt, setInvoicePrefillAppt] = useState(null);
  const [showBot, setShowBot] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [refreshTrigger, setRefreshTrigger] = useState(0);

  const loadBcv = useCallback(async (force = false) => {
    try {
      const info = await apiFetch(`/api/bcv/rate${force ? '?refresh=1' : ''}`);
      setBcvInfo(info);
    } catch {
      // Ignore if not logged in yet
    }
  }, []);

  useEffect(() => {
    const token = getToken();
    if (!token) {
      setCheckingAuth(false);
      return;
    }
    apiFetch('/api/auth/me')
      .then((res) => {
        setUser(res.user);
        loadBcv();
      })
      .catch(() => {
        setToken(null);
      })
      .finally(() => setCheckingAuth(false));
  }, [loadBcv]);

  function handleLogin(loggedUser) {
    setUser(loggedUser);
    setActiveTab('agenda');
    loadBcv();
  }

  function handleLogout() {
    setToken(null);
    setUser(null);
    setMobileMenuOpen(false);
  }

  async function handleUpdateManualBcv(rate) {
    const updated = await apiFetch('/api/bcv/rate', {
      method: 'PUT',
      body: JSON.stringify({ rate })
    });
    setBcvInfo(updated);
  }

  function openNewAppt(callerPrefill = null) {
    setEditingAppointment(null);
    setPrefillClient(callerPrefill);
    setShowNewAppt(true);
  }

  function openEditAppt(appt) {
    setPrefillClient(null);
    setEditingAppointment(appt);
    setShowNewAppt(true);
  }

  if (checkingAuth) {
    return (
      <div style={{ minHeight: '100vh', display: 'grid', placeItems: 'center', color: 'var(--text-secondary)' }}>
        Cargando Ricky Styles...
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LoginView onLogin={handleLogin} onOpenBot={() => setShowBot(true)} />
        <BotAssistant isOpen={showBot} onClose={() => setShowBot(false)} onBooked={() => setRefreshTrigger((n) => n + 1)} />
      </>
    );
  }

  return (
    <div className="app-shell">
      <Sidebar
        user={user}
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        onLogout={handleLogout}
        mobileOpen={mobileMenuOpen}
        onCloseMobile={() => setMobileMenuOpen(false)}
      />

      <div className="app-main">
        <Navbar
          user={user}
          bcvInfo={bcvInfo}
          onRefreshBcv={() => loadBcv(true)}
          onUpdateManualBcv={handleUpdateManualBcv}
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
        />

        <main className="page-container">
        {activeTab === 'agenda' && (
          <AgendaView
            user={user}
            bcvRate={bcvInfo.rate}
            selectedDate={selectedDate}
            setSelectedDate={setSelectedDate}
            onOpenNewModal={() => openNewAppt(null)}
            onEditAppointment={openEditAppt}
            onGoToInvoice={(appt) => {
              setInvoicePrefillAppt(appt);
              setActiveTab('invoices');
            }}
            refreshTrigger={refreshTrigger}
          />
        )}

        {activeTab === 'appointments' && (
          <AppointmentsView
            user={user}
            bcvRate={bcvInfo.rate}
            onOpenNewModal={() => openNewAppt(null)}
            onEditAppointment={openEditAppt}
            onGoToInvoice={(appt) => {
              setInvoicePrefillAppt(appt);
              setActiveTab('invoices');
            }}
            refreshTrigger={refreshTrigger}
          />
        )}

        {activeTab === 'calls' && (user.role === 'admin' || user.role === 'reception') && (
          <CallsView onBookFromCall={(caller) => openNewAppt(caller)} />
        )}

        {activeTab === 'clients' && (user.role === 'admin' || user.role === 'reception') && (
          <ClientsView />
        )}

        {activeTab === 'invoices' && (user.role === 'admin' || user.role === 'reception') && (
          <InvoicesView
            user={user}
            bcvRate={bcvInfo.rate}
            prefillAppointment={invoicePrefillAppt}
            onClearPrefill={() => setInvoicePrefillAppt(null)}
          />
        )}

        {activeTab === 'services' && (
          <ServicesView user={user} bcvRate={bcvInfo.rate} />
        )}

        {activeTab === 'consolidation' && user.role === 'admin' && (
          <ConsolidationView />
        )}

        {activeTab === 'users' && user.role === 'admin' && (
          <UsersView />
        )}

        {activeTab === 'backup' && user.role === 'admin' && (
          <BackupView />
        )}
        </main>
      </div>

      {/* Floating Bot Assistant button */}
      <button
        type="button"
        onClick={() => setShowBot(true)}
        style={{
          position: 'fixed',
          right: 22,
          bottom: 22,
          zIndex: 50,
          borderRadius: 980,
          border: 'none',
          padding: '12px 18px',
          background: 'linear-gradient(135deg, #0071e3, #5856d6)',
          color: '#fff',
          fontWeight: 600,
          fontSize: 14,
          display: 'inline-flex',
          alignItems: 'center',
          gap: 8,
          boxShadow: '0 10px 28px rgba(0, 113, 227, 0.35)',
          cursor: 'pointer'
        }}
      >
        <Bot size={18} />
        Bot Citas
      </button>

      <NewAppointmentModal
        isOpen={showNewAppt}
        onClose={() => {
          setShowNewAppt(false);
          setEditingAppointment(null);
        }}
        bcvRate={bcvInfo.rate}
        defaultDate={selectedDate}
        prefillClient={prefillClient}
        editingAppointment={editingAppointment}
        onCreated={() => setRefreshTrigger((n) => n + 1)}
      />

      <BotAssistant
        isOpen={showBot}
        onClose={() => setShowBot(false)}
        onBooked={() => setRefreshTrigger((n) => n + 1)}
      />
    </div>
  );
}
