import React, { useState, useEffect } from 'react';
import { X, PhoneCall, UserPlus, Check } from 'lucide-react';
import { apiFetch, formatUsd, formatVes, formatTime12h, getVenezuelaToday } from '../api';

const TIME_SLOTS = [];
for (let h = 9; h < 20; h++) {
  TIME_SLOTS.push(`${String(h).padStart(2, '0')}:00`);
  TIME_SLOTS.push(`${String(h).padStart(2, '0')}:30`);
}

const BOOKING_SOURCES = [
  'Llamada telefónica',
  'WhatsApp',
  'Presencial (en el local)',
  'Instagram / Redes',
  'Correo electrónico',
  'Otro'
];

export default function NewAppointmentModal({ isOpen, onClose, onCreated, bcvRate, defaultDate, prefillClient, editingAppointment }) {
  const [clients, setClients] = useState([]);
  const [stylists, setStylists] = useState([]);
  const [services, setServices] = useState([]);

  const [clientQuery, setClientQuery] = useState('');
  const [selectedClientId, setSelectedClientId] = useState('');
  const [creatingClient, setCreatingClient] = useState(false);
  const [newClientName, setNewClientName] = useState('');
  const [newClientPhone, setNewClientPhone] = useState('');
  const [newClientDoc, setNewClientDoc] = useState('');
  const [newClientNotes, setNewClientNotes] = useState('');

  const [stylistId, setStylistId] = useState('');
  const [date, setDate] = useState(defaultDate || getVenezuelaToday());
  const [startTime, setStartTime] = useState('09:00');
  const [selectedServiceIds, setSelectedServiceIds] = useState([]);
  const [bookingSource, setBookingSource] = useState('Llamada telefónica');
  const [notes, setNotes] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDate(defaultDate || getVenezuelaToday());
    setError('');
    Promise.all([
      apiFetch('/api/clients'),
      apiFetch('/api/users/stylists'),
      apiFetch('/api/services')
    ]).then(([cData, stData, svData]) => {
      const loadedClients = cData.clients || [];
      setClients(loadedClients);
      setStylists(stData.stylists || []);
      setServices(svData.services || []);
      if (editingAppointment) {
        setClientQuery('');
        setSelectedClientId(String(editingAppointment.client_id));
        setCreatingClient(false);
        setStylistId(String(editingAppointment.stylist_id));
        setDate(editingAppointment.date);
        setStartTime(editingAppointment.start_time);
        setSelectedServiceIds((editingAppointment.services || []).map((s) => s.service_id));
        setBookingSource(editingAppointment.booking_source || 'Llamada telefónica');
        setNotes(editingAppointment.notes || '');
      } else {
        setClientQuery('');
        setSelectedClientId('');
        setCreatingClient(false);
        setNewClientName('');
        setNewClientPhone('');
        setNewClientDoc('');
        setNewClientNotes('');
        setStartTime('09:00');
        setSelectedServiceIds([]);
        setBookingSource('Llamada telefónica');
        setNotes('');
        if (stData.stylists?.length > 0) {
          setStylistId(String(stData.stylists[0].id));
        }
        if (prefillClient) {
          const match = loadedClients.find((c) => c.phone === prefillClient.phone);
          if (match) {
            setSelectedClientId(String(match.id));
            setCreatingClient(false);
          } else {
            setCreatingClient(true);
            setNewClientName(prefillClient.name || '');
            setNewClientPhone(prefillClient.phone || '');
          }
        }
      }
    }).catch((err) => setError(err.message));
  }, [isOpen, defaultDate, prefillClient, editingAppointment]);

  if (!isOpen) return null;

  const filteredClients = clients.filter((c) => {
    const q = clientQuery.trim().toLowerCase();
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
  });

  const selectedServices = services.filter((s) => selectedServiceIds.includes(s.id));
  const totalUsd = selectedServices.reduce((sum, s) => sum + Number(s.price_usd), 0);
  const totalDuration = selectedServices.reduce((sum, s) => sum + Number(s.duration_min), 0);

  function toggleService(id) {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleQuickCreateClient() {
    if (!newClientName.trim() || !newClientPhone.trim()) {
      setError('Nombre y teléfono son obligatorios para crear el cliente.');
      return;
    }
    setError('');
    try {
      const res = await apiFetch('/api/clients', {
        method: 'POST',
        body: JSON.stringify({
          name: newClientName,
          phone: newClientPhone,
          doc_id: newClientDoc,
          notes: newClientNotes
        })
      });
      setClients((prev) => [res.client, ...prev]);
      setSelectedClientId(String(res.client.id));
      setCreatingClient(false);
      setNewClientName('');
      setNewClientPhone('');
      setNewClientDoc('');
      setNewClientNotes('');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    if (!selectedClientId) {
      setError('Selecciona o crea un cliente.');
      return;
    }
    if (selectedServiceIds.length === 0) {
      setError('Selecciona al menos un servicio.');
      return;
    }
    setSaving(true);
    try {
      const url = editingAppointment ? `/api/appointments/${editingAppointment.id}` : '/api/appointments';
      const method = editingAppointment ? 'PUT' : 'POST';
      const res = await apiFetch(url, {
        method,
        body: JSON.stringify({
          client_id: Number(selectedClientId),
          stylist_id: Number(stylistId),
          date,
          start_time: startTime,
          service_ids: selectedServiceIds,
          booking_source: bookingSource,
          notes
        })
      });
      onCreated(res.appointment);
      setSelectedServiceIds([]);
      setBookingSource('Llamada telefónica');
      setNotes('');
      onClose();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" onClick={(e) => e.stopPropagation()}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 38, height: 38, borderRadius: 12,
              background: 'rgba(0,113,227,0.1)', color: 'var(--accent)',
              display: 'grid', placeItems: 'center'
            }}>
              <PhoneCall size={19} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: 20, fontWeight: 700 }}>
                {editingAppointment ? `Reprogramar / Editar Cita #${editingAppointment.id}` : 'Agendar Nueva Cita'}
              </h2>
              <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)' }}>
                Registro rápido de llamada • Horario 09:00 am – 08:00 pm
              </p>
            </div>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={onClose}><X size={16} /></button>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 18 }}>
          {/* Client section */}
          <div style={{ background: 'var(--bg-page)', padding: 14, borderRadius: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
              <label className="field-label" style={{ margin: 0 }}>1. Cliente</label>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setCreatingClient(!creatingClient)}
              >
                <UserPlus size={14} />
                {creatingClient ? 'Elegir existente' : 'Nuevo cliente'}
              </button>
            </div>

            {!creatingClient ? (
              <div style={{ display: 'grid', gap: 8 }}>
                <input
                  className="apple-input"
                  placeholder="Buscar por nombre o teléfono..."
                  value={clientQuery}
                  onChange={(e) => setClientQuery(e.target.value)}
                />
                <select
                  className="apple-select"
                  value={selectedClientId}
                  onChange={(e) => setSelectedClientId(e.target.value)}
                >
                  <option value="">-- Selecciona un cliente --</option>
                  {filteredClients.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.phone})
                    </option>
                  ))}
                </select>
              </div>
            ) : (
              <div style={{ display: 'grid', gap: 8 }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                  <input
                    className="apple-input"
                    placeholder="Nombre completo *"
                    value={newClientName}
                    onChange={(e) => setNewClientName(e.target.value)}
                  />
                  <input
                    className="apple-input"
                    placeholder="Teléfono *"
                    value={newClientPhone}
                    onChange={(e) => setNewClientPhone(e.target.value)}
                  />
                  <input
                    className="apple-input"
                    placeholder="Cédula / RIF (opcional)"
                    value={newClientDoc}
                    onChange={(e) => setNewClientDoc(e.target.value)}
                  />
                </div>
                <input
                  className="apple-input"
                  placeholder="Notas (alergias, estilo preferido...)"
                  value={newClientNotes}
                  onChange={(e) => setNewClientNotes(e.target.value)}
                />
                <button type="button" className="btn btn-dark btn-sm" onClick={handleQuickCreateClient}>
                  Guardar cliente y seleccionar
                </button>
              </div>
            )}
          </div>

          {/* Services */}
          <div>
            <label className="field-label">2. Servicios (puedes elegir varios)</label>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(175px, 1fr))', gap: 8, maxHeight: 190, overflowY: 'auto', padding: 2 }}>
              {services.map((svc) => {
                const selected = selectedServiceIds.includes(svc.id);
                return (
                  <button
                    key={svc.id}
                    type="button"
                    onClick={() => toggleService(svc.id)}
                    style={{
                      textAlign: 'left',
                      padding: '10px 12px',
                      borderRadius: 12,
                      border: selected ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                      background: selected ? 'rgba(0,113,227,0.06)' : '#fff',
                      cursor: 'pointer',
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      gap: 6
                    }}
                  >
                    <div>
                      <div style={{ fontSize: 13, fontWeight: 600, color: 'var(--text-primary)' }}>{svc.name}</div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        {formatUsd(svc.price_usd)} • {svc.duration_min} min
                      </div>
                    </div>
                    {selected && <Check size={15} color="var(--accent)" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Stylist, date, time */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12 }}>
            <div>
              <label className="field-label">3. Peluquero/a</label>
              <select className="apple-select" value={stylistId} onChange={(e) => setStylistId(e.target.value)}>
                {stylists.map((st) => (
                  <option key={st.id} value={st.id}>{st.name}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">4. Fecha</label>
              <input type="date" className="apple-input" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>
            <div>
              <label className="field-label">5. Hora (Venezuela)</label>
              <select className="apple-select" value={startTime} onChange={(e) => setStartTime(e.target.value)}>
                {TIME_SLOTS.map((slot) => (
                  <option key={slot} value={slot}>{formatTime12h(slot)}</option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 12 }}>
            <div>
              <label className="field-label">6. Origen de la reserva</label>
              <select className="apple-select" value={bookingSource} onChange={(e) => setBookingSource(e.target.value)}>
                {BOOKING_SOURCES.map((src) => (
                  <option key={src} value={src}>{src}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="field-label">Nota de la cita (opcional)</label>
              <input
                className="apple-input"
                placeholder="Ej. Cliente llega 10 min antes..."
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </div>

          {totalUsd > 0 && (
            <div style={{
              background: 'rgba(0,113,227,0.06)',
              padding: '12px 16px',
              borderRadius: 14,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 8
            }}>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                Duración estimada: <strong>{totalDuration} min</strong>
              </div>
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontSize: 17, fontWeight: 700, color: 'var(--text-primary)' }}>
                  Total: {formatUsd(totalUsd)}
                </div>
                <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--accent)' }}>
                  {formatVes(totalUsd, bcvRate)} (BCV)
                </div>
              </div>
            </div>
          )}

          {error && (
            <div style={{ background: 'rgba(255,59,48,0.1)', color: '#c9251d', padding: '10px 14px', borderRadius: 12, fontSize: 13.5 }}>
              {error}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>Cancelar</button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? 'Guardando...' : editingAppointment ? 'Guardar Cambios' : 'Confirmar Cita'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
