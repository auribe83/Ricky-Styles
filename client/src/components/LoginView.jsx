import React, { useState } from 'react';
import { Scissors, Lock, User, Bot } from 'lucide-react';
import { apiFetch, setToken } from '../api';

export default function LoginView({ onLogin, onOpenBot }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const data = await apiFetch('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ username, password })
      });
      setToken(data.token);
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  function fillDemo(user) {
    setUsername(user);
    setPassword('ricky123');
    setError('');
  }

  return (
    <div style={{
      minHeight: '100vh',
      display: 'grid',
      placeItems: 'center',
      padding: 24,
      background: 'radial-gradient(circle at top, #ffffff 0%, #f5f5f7 70%)'
    }}>
      <div className="apple-card animate-in" style={{ width: '100%', maxWidth: 420, padding: 36 }}>
        <div style={{ textAlign: 'center', marginBottom: 28 }}>
          <div className="brand-mark" style={{ width: 52, height: 52, borderRadius: 16, margin: '0 auto 14px' }}>
            <Scissors size={26} />
          </div>
          <h1 style={{ margin: 0, fontSize: 28, fontWeight: 700, letterSpacing: '-0.03em' }}>Ricky Styles</h1>
          <p style={{ margin: '6px 0 0', color: 'var(--text-secondary)', fontSize: 14.5 }}>
            Gestión de Peluquería • 09:00 am – 08:00 pm
          </p>
        </div>

        <form onSubmit={handleSubmit} style={{ display: 'grid', gap: 16 }}>
          <div>
            <label className="field-label">Usuario</label>
            <div style={{ position: 'relative' }}>
              <User size={16} style={{ position: 'absolute', left: 13, top: 13, color: 'var(--text-tertiary)' }} />
              <input
                className="apple-input"
                style={{ paddingLeft: 38 }}
                placeholder="Ej. admin, recepcion o carlos"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                autoFocus
              />
            </div>
          </div>

          <div>
            <label className="field-label">Contraseña</label>
            <div style={{ position: 'relative' }}>
              <Lock size={16} style={{ position: 'absolute', left: 13, top: 13, color: 'var(--text-tertiary)' }} />
              <input
                type="password"
                className="apple-input"
                style={{ paddingLeft: 38 }}
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
          </div>

          {error && (
            <div style={{
              background: 'rgba(255,59,48,0.1)',
              color: '#c9251d',
              padding: '10px 14px',
              borderRadius: 12,
              fontSize: 13.5,
              fontWeight: 500
            }}>
              {error}
            </div>
          )}

          <button className="btn btn-primary" type="submit" disabled={loading} style={{ width: '100%', padding: '12px 18px', fontSize: 15 }}>
            {loading ? 'Ingresando...' : 'Iniciar sesión'}
          </button>
        </form>

        <div style={{ marginTop: 24, paddingTop: 18, borderTop: '1px solid var(--border)' }}>
          <div style={{ fontSize: 12, fontWeight: 600, color: 'var(--text-tertiary)', marginBottom: 10, textAlign: 'center' }}>
            ACCESO RÁPIDO DE PRUEBA (clave: ricky123)
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => fillDemo('admin')}>Administrador</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => fillDemo('recepcion')}>Recepción</button>
            <button type="button" className="btn btn-secondary btn-sm" onClick={() => fillDemo('carlos')}>Peluquero (Carlos)</button>
          </div>
          {onOpenBot && (
            <button
              type="button"
              className="btn btn-dark"
              style={{ width: '100%', marginTop: 14 }}
              onClick={onOpenBot}
            >
              <Bot size={17} />
              ¿Eres cliente? Agenda tu cita con el Bot
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
