import React, { useState, useEffect, useCallback } from 'react';
import { UserPlus, X } from 'lucide-react';
import { apiFetch, ROLE_LABELS } from '../api';

const COLORS = ['#0071E3', '#AF52DE', '#FF9500', '#34C759', '#FF2D55', '#5856D6', '#1D1D1F'];

export default function UsersView() {
  const [users, setUsers] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '',
    username: '',
    password: '',
    role: 'stylist',
    specialty: '',
    color: '#0071E3',
    active: 1
  });
  const [error, setError] = useState('');

  const loadUsers = useCallback(async () => {
    const res = await apiFetch('/api/users');
    setUsers(res.users || []);
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  function openNew() {
    setEditing(null);
    setForm({
      name: '',
      username: '',
      password: '',
      role: 'stylist',
      specialty: '',
      color: '#0071E3',
      active: 1
    });
    setError('');
    setShowModal(true);
  }

  function openEdit(u) {
    setEditing(u);
    setForm({
      name: u.name,
      username: u.username,
      password: '',
      role: u.role,
      specialty: u.specialty || '',
      color: u.color || '#0071E3',
      active: u.active
    });
    setError('');
    setShowModal(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await apiFetch(`/api/users/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form)
        });
      } else {
        await apiFetch('/api/users', {
          method: 'POST',
          body: JSON.stringify(form)
        });
      }
      setShowModal(false);
      loadUsers();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Equipo y Usuarios</h1>
          <p className="page-subtitle">Gestiona los perfiles de Administrador, Recepción y Peluqueros de Ricky Styles</p>
        </div>
        <button className="btn btn-primary" onClick={openNew}>
          <UserPlus size={16} />
          Nuevo Usuario
        </button>
      </div>

      <div className="grid-cards">
        {users.map((u) => (
          <div key={u.id} className="apple-card hoverable" style={{ opacity: u.active ? 1 : 0.55 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
              <span className="badge" style={{
                background: u.role === 'admin' ? 'rgba(29,29,31,0.1)' : u.role === 'reception' ? 'rgba(52,199,89,0.14)' : 'rgba(0,113,227,0.12)',
                color: u.role === 'admin' ? '#1d1d1f' : u.role === 'reception' ? '#1b8a39' : '#005bb5'
              }}>
                {ROLE_LABELS[u.role]}
              </span>
              <span style={{ width: 14, height: 14, borderRadius: '50%', background: u.color || '#0071E3' }} />
            </div>

            <div style={{ fontWeight: 700, fontSize: 18 }}>{u.name}</div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 6 }}>Usuario: @{u.username}</div>
            {u.specialty && (
              <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>{u.specialty}</div>
            )}

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border)' }}>
              <span style={{ fontSize: 12.5, fontWeight: 600, color: u.active ? 'var(--green)' : 'var(--red)' }}>
                {u.active ? 'Activo' : 'Inactivo'}
              </span>
              <button className="btn btn-secondary btn-sm" onClick={() => openEdit(u)}>
                Editar
              </button>
            </div>
          </div>
        ))}
      </div>

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal-sheet" style={{ maxWidth: 480 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>{editing ? 'Editar Usuario' : 'Nuevo Usuario'}</h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'grid', gap: 14 }}>
              <div>
                <label className="field-label">Nombre completo *</label>
                <input className="apple-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>

              {!editing && (
                <div>
                  <label className="field-label">Nombre de usuario (para iniciar sesión) *</label>
                  <input className="apple-input" value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} required />
                </div>
              )}

              <div>
                <label className="field-label">{editing ? 'Nueva contraseña (dejar vacío para mantener)' : 'Contraseña *'}</label>
                <input
                  type="password"
                  className="apple-input"
                  value={form.password}
                  onChange={(e) => setForm({ ...form, password: e.target.value })}
                  required={!editing}
                />
              </div>

              <div>
                <label className="field-label">Perfil</label>
                <select className="apple-select" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                  <option value="stylist">Peluquero/a</option>
                  <option value="reception">Recepción</option>
                  <option value="admin">Administrador</option>
                </select>
              </div>

              <div>
                <label className="field-label">Especialidad / Cargo</label>
                <input className="apple-input" placeholder="Ej. Colorimetría y Balayage" value={form.specialty} onChange={(e) => setForm({ ...form, specialty: e.target.value })} />
              </div>

              <div>
                <label className="field-label">Color en la agenda</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setForm({ ...form, color: c })}
                      style={{
                        width: 28, height: 28, borderRadius: '50%', background: c, border: form.color === c ? '3px solid #1d1d1f' : '2px solid #fff',
                        boxShadow: '0 2px 6px rgba(0,0,0,0.18)', cursor: 'pointer'
                      }}
                    />
                  ))}
                </div>
              </div>

              {editing && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                  <input type="checkbox" checked={Boolean(form.active)} onChange={(e) => setForm({ ...form, active: e.target.checked ? 1 : 0 })} />
                  Usuario activo
                </label>
              )}

              {error && <div style={{ color: 'var(--red)', fontSize: 13 }}>{error}</div>}
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowModal(false)}>Cancelar</button>
                <button type="submit" className="btn btn-primary">Guardar</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
