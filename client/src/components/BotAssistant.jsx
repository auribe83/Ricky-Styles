import React, { useState, useEffect } from 'react';
import { Bot, X, Send, CheckCircle2, RotateCcw } from 'lucide-react';
import { apiFetch, formatUsd, formatVes, formatTime12h, getVenezuelaToday } from '../api';

export default function BotAssistant({ isOpen, onClose, onBooked }) {
  const [step, setStep] = useState('phone'); // phone | register_name | services | stylist | date_slot | done
  const [messages, setMessages] = useState([
    { from: 'bot', text: '¡Hola! Soy el asistente de Ricky Styles. Para agendar tu cita, dime tu número de teléfono (ej. 0414-1234567).' }
  ]);
  const [input, setInput] = useState('');

  const [initData, setInitData] = useState({ stylists: [], services: [], bcv: { rate: 0 } });
  const [phone, setPhone] = useState('');
  const [client, setClient] = useState(null);
  const [clientName, setClientName] = useState('');
  const [selectedServiceIds, setSelectedServiceIds] = useState([]);
  const [stylistId, setStylistId] = useState('');
  const [date, setDate] = useState(getVenezuelaToday());
  const [slots, setSlots] = useState([]);
  const [confirmation, setConfirmation] = useState(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isOpen) {
      apiFetch('/api/bot/init').then(setInitData).catch(() => {});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  function addMessage(from, text) {
    setMessages((prev) => [...prev, { from, text }]);
  }

  function resetBot() {
    setStep('phone');
    setMessages([
      { from: 'bot', text: '¡Hola! Soy el asistente de Ricky Styles. Para agendar tu cita, dime tu número de teléfono (ej. 0414-1234567).' }
    ]);
    setInput('');
    setPhone('');
    setClient(null);
    setClientName('');
    setSelectedServiceIds([]);
    setStylistId('');
    setDate(getVenezuelaToday());
    setSlots([]);
    setConfirmation(null);
  }

  async function handleTextSubmit(e) {
    e.preventDefault();
    const val = input.trim();
    if (!val || loading) return;
    setInput('');
    addMessage('user', val);

    if (step === 'phone') {
      setPhone(val);
      setLoading(true);
      try {
        const res = await apiFetch('/api/bot/check-client', {
          method: 'POST',
          body: JSON.stringify({ phone: val })
        });
        if (res.found) {
          setClient(res.client);
          addMessage('bot', `¡Qué gusto verte de nuevo, ${res.client.name}! Selecciona los servicios que deseas hoy:`);
          setStep('services');
        } else {
          addMessage('bot', 'No te tengo registrado aún. ¿Cuál es tu nombre completo para crearte tu ficha de cliente?');
          setStep('register_name');
        }
      } catch (err) {
        addMessage('bot', err.message);
      } finally {
        setLoading(false);
      }
    } else if (step === 'register_name') {
      setClientName(val);
      addMessage('bot', `¡Perfecto, ${val}! Te registraré automáticamente al confirmar tu cita. Ahora elige los servicios que deseas:`);
      setStep('services');
    }
  }

  function toggleService(id) {
    setSelectedServiceIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function confirmServices() {
    if (selectedServiceIds.length === 0) return;
    const names = initData.services.filter((s) => selectedServiceIds.includes(s.id)).map((s) => s.name).join(', ');
    addMessage('user', `Servicios: ${names}`);
    addMessage('bot', '¿Con cuál de nuestros peluqueros te gustaría atenderte?');
    setStep('stylist');
  }

  async function pickStylist(st) {
    setStylistId(String(st.id));
    addMessage('user', `Peluquero: ${st.name}`);
    addMessage('bot', 'Elige la fecha y luego selecciona una hora disponible (09:00 AM – 08:00 PM):');
    setStep('date_slot');
    await loadSlots(st.id, date);
  }

  async function loadSlots(stId, targetDate) {
    const duration = initData.services
      .filter((s) => selectedServiceIds.includes(s.id))
      .reduce((sum, s) => sum + Number(s.duration_min), 0) || 30;
    const res = await apiFetch('/api/bot/available-slots', {
      method: 'POST',
      body: JSON.stringify({ stylist_id: Number(stId), date: targetDate, duration_min: duration })
    });
    setSlots(res.slots || []);
  }

  async function pickSlot(slot) {
    setLoading(true);
    addMessage('user', `${date} a las ${formatTime12h(slot)}`);
    try {
      const res = await apiFetch('/api/bot/book', {
        method: 'POST',
        body: JSON.stringify({
          client_id: client?.id || null,
          client_name: clientName,
          client_phone: phone,
          stylist_id: Number(stylistId),
          date,
          start_time: slot,
          service_ids: selectedServiceIds
        })
      });
      setConfirmation(res);
      addMessage(
        'bot',
        res.registeredNewClient
          ? `¡Listo, ${res.client.name}! Te registramos como nuevo cliente y tu cita quedó confirmada.`
          : `¡Listo, ${res.client.name}! Tu cita quedó confirmada.`
      );
      setStep('done');
      if (onBooked) onBooked();
    } catch (err) {
      addMessage('bot', err.message);
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-sheet" style={{ maxWidth: 520, padding: 0, overflow: 'hidden', display: 'flex', flexDirection: 'column', maxHeight: '88vh' }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{
          padding: '16px 20px',
          borderBottom: '1px solid var(--border)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          background: '#fbfbfd'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div style={{
              width: 36, height: 36, borderRadius: 12,
              background: 'linear-gradient(135deg, #0071e3, #5856d6)',
              color: '#fff', display: 'grid', placeItems: 'center'
            }}>
              <Bot size={20} />
            </div>
            <div>
              <div style={{ fontWeight: 700, fontSize: 16 }}>Asistente de Citas — Ricky Styles</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>Reserva rápida para clientes</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button className="btn btn-secondary btn-sm" onClick={resetBot} title="Reiniciar"><RotateCcw size={14} /></button>
            <button className="btn btn-secondary btn-sm" onClick={onClose}><X size={15} /></button>
          </div>
        </div>

        {/* Chat Area */}
        <div style={{ padding: 18, overflowY: 'auto', display: 'grid', gap: 10, flex: 1, background: '#f5f5f7' }}>
          {messages.map((m, idx) => (
            <div
              key={idx}
              style={{
                justifySelf: m.from === 'user' ? 'end' : 'start',
                maxWidth: '85%',
                padding: '10px 14px',
                borderRadius: 16,
                fontSize: 14,
                background: m.from === 'user' ? 'var(--accent)' : '#ffffff',
                color: m.from === 'user' ? '#ffffff' : 'var(--text-primary)',
                boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
              }}
            >
              {m.text}
            </div>
          ))}

          {step === 'services' && (
            <div className="apple-card" style={{ padding: 14 }}>
              <div style={{ display: 'grid', gap: 8, maxHeight: 200, overflowY: 'auto', marginBottom: 10 }}>
                {initData.services.map((s) => {
                  const sel = selectedServiceIds.includes(s.id);
                  return (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => toggleService(s.id)}
                      style={{
                        textAlign: 'left',
                        padding: '9px 12px',
                        borderRadius: 12,
                        border: sel ? '1.5px solid var(--accent)' : '1px solid var(--border)',
                        background: sel ? 'rgba(0,113,227,0.06)' : '#fff',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between'
                      }}
                    >
                      <span style={{ fontWeight: 600, fontSize: 13.5 }}>{s.name}</span>
                      <span style={{ fontSize: 12.5, color: 'var(--accent)', fontWeight: 600 }}>
                        {formatUsd(s.price_usd)} • {formatVes(s.price_usd, initData.bcv?.rate)}
                      </span>
                    </button>
                  );
                })}
              </div>
              <button
                className="btn btn-primary btn-sm"
                style={{ width: '100%' }}
                disabled={selectedServiceIds.length === 0}
                onClick={confirmServices}
              >
                Continuar ({selectedServiceIds.length} seleccionados)
              </button>
            </div>
          )}

          {step === 'stylist' && (
            <div style={{ display: 'grid', gap: 8 }}>
              {initData.stylists.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  className="apple-card hoverable"
                  style={{ padding: 12, textAlign: 'left', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 10 }}
                  onClick={() => pickStylist(st)}
                >
                  <span style={{ width: 12, height: 12, borderRadius: '50%', background: st.color }} />
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 14.5 }}>{st.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{st.specialty}</div>
                  </div>
                </button>
              ))}
            </div>
          )}

          {step === 'date_slot' && (
            <div className="apple-card" style={{ padding: 14 }}>
              <label className="field-label">Fecha de la cita</label>
              <input
                type="date"
                className="apple-input"
                style={{ marginBottom: 12 }}
                value={date}
                onChange={(e) => {
                  setDate(e.target.value);
                  loadSlots(stylistId, e.target.value);
                }}
              />
              <div style={{ fontSize: 12.5, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 8 }}>
                Horarios disponibles:
              </div>
              {slots.length === 0 ? (
                <div style={{ fontSize: 13, color: 'var(--text-tertiary)' }}>No hay horarios disponibles ese día. Prueba otra fecha.</div>
              ) : (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  {slots.map((slot) => (
                    <button key={slot} className="btn btn-secondary btn-sm" disabled={loading} onClick={() => pickSlot(slot)}>
                      {formatTime12h(slot)}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {step === 'done' && confirmation && (
            <div className="apple-card" style={{ padding: 16, border: '1.5px solid var(--green)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#1b8a39', fontWeight: 700, marginBottom: 8 }}>
                <CheckCircle2 size={18} /> Cita Confirmada #{confirmation.appointment.id}
              </div>
              <div style={{ fontSize: 13.5, display: 'grid', gap: 4 }}>
                <div><strong>Cliente:</strong> {confirmation.client.name}</div>
                <div><strong>Fecha:</strong> {confirmation.appointment.date} • {formatTime12h(confirmation.appointment.start_time)}</div>
                <div><strong>Peluquero:</strong> {confirmation.appointment.stylist_name}</div>
                <div><strong>Servicios:</strong> {confirmation.appointment.services.join(', ')}</div>
                <div style={{ marginTop: 4, fontWeight: 700 }}>
                  Total: {formatUsd(confirmation.appointment.total_usd)} ({formatVes(confirmation.appointment.total_usd, initData.bcv?.rate)})
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Input */}
        {(step === 'phone' || step === 'register_name') && (
          <form onSubmit={handleTextSubmit} style={{ padding: 12, borderTop: '1px solid var(--border)', display: 'flex', gap: 8, background: '#fff' }}>
            <input
              className="apple-input"
              placeholder={step === 'phone' ? 'Escribe tu teléfono...' : 'Escribe tu nombre completo...'}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              autoFocus
            />
            <button type="submit" className="btn btn-primary" disabled={loading}>
              <Send size={16} />
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
