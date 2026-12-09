import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { Plus, Clock, X, Search, Sparkles } from 'lucide-react';
import { apiFetch, formatUsd, formatVes } from '../api';

function getServiceImage(svc) {
  if (svc.image_url && svc.image_url.trim()) return svc.image_url.trim();
  const name = (svc.name || '').toLowerCase();
  const cat = (svc.category || '').toLowerCase();

  if (name.includes('barba') || cat.includes('barber')) return '/images/services/barberia.jpg';
  if (name.includes('caballero') || name.includes('hombre')) return '/images/services/corte-caballero.jpg';
  if (name.includes('dama') || name.includes('mujer')) return '/images/services/corte-dama.jpg';
  if (cat.includes('color') || name.includes('balayage') || name.includes('tinte') || name.includes('mecha')) return '/images/services/color.jpg';
  if (cat.includes('peinado') || name.includes('lavado') || name.includes('secado') || name.includes('planchado') || name.includes('onda')) return '/images/services/peinado.jpg';
  if (cat.includes('tratamiento') || name.includes('keratina') || name.includes('hidrataci')) return '/images/services/tratamientos.jpg';
  if (cat.includes('corte')) return '/images/services/corte-dama.jpg';

  return '/images/services/corte-dama.jpg';
}

export default function ServicesView({ user, bcvRate }) {
  const [services, setServices] = useState([]);
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('Todas');
  const [statusFilter, setStatusFilter] = useState('all');
  const [showModal, setShowModal] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({
    name: '',
    category: 'Cortes',
    price_usd: '',
    duration_min: 30,
    image_url: '',
    active: 1
  });
  const [error, setError] = useState('');

  const loadServices = useCallback(async () => {
    const res = await apiFetch(`/api/services${user.role === 'admin' ? '?all=1' : ''}`);
    setServices(res.services || []);
  }, [user.role]);

  useEffect(() => {
    loadServices();
  }, [loadServices]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(services.map((s) => s.category).filter(Boolean)));
    return ['Todas', ...unique];
  }, [services]);

  const filteredServices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services.filter((svc) => {
      if (selectedCategory !== 'Todas' && svc.category !== selectedCategory) return false;
      if (user.role === 'admin') {
        if (statusFilter === 'active' && !svc.active) return false;
        if (statusFilter === 'inactive' && svc.active) return false;
      }
      if (q && !svc.name.toLowerCase().includes(q) && !(svc.category || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [services, search, selectedCategory, statusFilter, user.role]);

  function openNew() {
    setEditing(null);
    setForm({ name: '', category: 'Cortes', price_usd: '', duration_min: 30, image_url: '', active: 1 });
    setError('');
    setShowModal(true);
  }

  function openEdit(svc) {
    setEditing(svc);
    setForm({
      name: svc.name,
      category: svc.category,
      price_usd: svc.price_usd,
      duration_min: svc.duration_min,
      image_url: svc.image_url || '',
      active: svc.active
    });
    setError('');
    setShowModal(true);
  }

  async function handleSave(e) {
    e.preventDefault();
    setError('');
    try {
      if (editing) {
        await apiFetch(`/api/services/${editing.id}`, {
          method: 'PUT',
          body: JSON.stringify(form)
        });
      } else {
        await apiFetch('/api/services', {
          method: 'POST',
          body: JSON.stringify(form)
        });
      }
      setShowModal(false);
      loadServices();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Servicios y Precios</h1>
          <p className="page-subtitle">
            Catálogo de servicios en dólares con conversión automática a Bolívares (Tasa BCV: Bs. {Number(bcvRate || 0).toFixed(2)})
          </p>
        </div>
        {user.role === 'admin' && (
          <button className="btn btn-primary" onClick={openNew}>
            <Plus size={16} />
            Nuevo Servicio
          </button>
        )}
      </div>

      {/* Filters Bar */}
      <div className="apple-card" style={{ marginBottom: 18, padding: '12px 14px', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ position: 'relative', flex: '1 1 240px' }}>
            <Search size={16} style={{ position: 'absolute', left: 12, top: 12, color: 'var(--text-tertiary)' }} />
            <input
              className="apple-input"
              style={{ paddingLeft: 38, paddingTop: 9, paddingBottom: 9, fontSize: 13.5 }}
              placeholder="Buscar servicio por nombre o categoría..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {user.role === 'admin' && (
            <select
              className="apple-select"
              style={{ width: 'auto', minWidth: 150, paddingTop: 9, paddingBottom: 9, fontSize: 13.5 }}
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
            >
              <option value="all">Todos los estados</option>
              <option value="active">Solo activos</option>
              <option value="inactive">Solo inactivos</option>
            </select>
          )}
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
          {categories.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                style={{
                  border: active ? '1px solid var(--accent)' : '1px solid var(--border)',
                  background: active ? 'var(--accent)' : 'var(--bg-subtle)',
                  color: active ? '#fff' : 'var(--text-secondary)',
                  borderRadius: 980,
                  padding: '5px 12px',
                  fontSize: 12.5,
                  fontWeight: active ? 600 : 500,
                  cursor: 'pointer',
                  transition: 'all 0.2s var(--ease-apple)'
                }}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Catalog Grid */}
      {filteredServices.length === 0 ? (
        <div className="apple-card" style={{ textAlign: 'center', color: 'var(--text-secondary)', padding: 32 }}>
          <Sparkles size={24} style={{ marginBottom: 8, opacity: 0.5 }} />
          <div>No hay servicios que coincidan con tu búsqueda.</div>
        </div>
      ) : (
        <div className="grid-cards">
          {filteredServices.map((svc) => (
            <div
              key={svc.id}
              className="apple-card hoverable"
              style={{
                padding: 0,
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                opacity: svc.active ? 1 : 0.55
              }}
            >
              <div style={{ position: 'relative', height: 122, width: '100%', background: 'var(--bg-subtle)', overflow: 'hidden' }}>
                <img
                  src={getServiceImage(svc)}
                  alt={svc.name}
                  loading="lazy"
                  style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                />
                <div
                  style={{
                    position: 'absolute',
                    inset: 0,
                    background: 'linear-gradient(to bottom, rgba(0,0,0,0.34) 0%, rgba(0,0,0,0) 55%)'
                  }}
                />
                <div
                  style={{
                    position: 'absolute',
                    top: 9,
                    left: 10,
                    right: 10,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}
                >
                  <span
                    style={{
                      background: 'rgba(255,255,255,0.9)',
                      backdropFilter: 'blur(8px)',
                      color: '#1d1d1f',
                      padding: '3px 9px',
                      borderRadius: 980,
                      fontSize: 11.5,
                      fontWeight: 600
                    }}
                  >
                    {svc.category}
                  </span>

                  <span
                    style={{
                      background: 'rgba(29,29,31,0.72)',
                      backdropFilter: 'blur(8px)',
                      color: '#fff',
                      padding: '3px 8px',
                      borderRadius: 980,
                      fontSize: 11.5,
                      fontWeight: 500,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 4
                    }}
                  >
                    <Clock size={11} /> {svc.duration_min} min
                  </span>
                </div>
              </div>

              <div style={{ padding: '13px 15px 14px', display: 'flex', flexDirection: 'column', flex: 1, justifyContent: 'space-between', gap: 10 }}>
                <div style={{ fontWeight: 600, fontSize: 15, color: 'var(--text-primary)', lineHeight: 1.3 }}>
                  {svc.name}
                  {!svc.active && (
                    <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--red)', fontWeight: 600 }}>(Inactivo)</span>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', paddingTop: 6, borderTop: '1px solid var(--border)' }}>
                  <div>
                    <div style={{ fontSize: 16, fontWeight: 700, fontVariantNumeric: 'tabular-nums' }}>{formatUsd(svc.price_usd)}</div>
                    <div style={{ fontSize: 12, fontWeight: 500, color: 'var(--accent)', fontVariantNumeric: 'tabular-nums' }}>
                      {formatVes(svc.price_usd, bcvRate)}
                    </div>
                  </div>

                  {user.role === 'admin' && (
                    <button className="btn btn-secondary btn-sm" onClick={() => openEdit(svc)}>
                      Editar
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showModal && (
        <div className="modal-backdrop" onClick={() => setShowModal(false)}>
          <div className="modal-sheet" style={{ maxWidth: 460 }} onClick={(e) => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>{editing ? 'Editar Servicio' : 'Nuevo Servicio'}</h2>
              <button className="btn btn-secondary btn-sm" onClick={() => setShowModal(false)}><X size={16} /></button>
            </div>
            <form onSubmit={handleSave} style={{ display: 'grid', gap: 14 }}>
              <div>
                <label className="field-label">Nombre del servicio</label>
                <input className="apple-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <div>
                  <label className="field-label">Categoría</label>
                  <input className="apple-input" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} />
                </div>
                <div>
                  <label className="field-label">Duración (min)</label>
                  <input type="number" className="apple-input" value={form.duration_min} onChange={(e) => setForm({ ...form, duration_min: Number(e.target.value) })} />
                </div>
              </div>
              <div>
                <label className="field-label">Precio en Dólares ($ USD)</label>
                <input type="number" step="0.01" className="apple-input" value={form.price_usd} onChange={(e) => setForm({ ...form, price_usd: e.target.value })} required />
                {Number(form.price_usd) > 0 && (
                  <div style={{ fontSize: 12.5, color: 'var(--accent)', marginTop: 4, fontWeight: 600 }}>
                    Equivalente BCV: {formatVes(form.price_usd, bcvRate)}
                  </div>
                )}
              </div>
              <div>
                <label className="field-label">Imagen personalizada (URL, opcional)</label>
                <input
                  className="apple-input"
                  placeholder="Dejar vacío para usar la imagen automática"
                  value={form.image_url}
                  onChange={(e) => setForm({ ...form, image_url: e.target.value })}
                />
              </div>
              {editing && (
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
                  <input type="checkbox" checked={Boolean(form.active)} onChange={(e) => setForm({ ...form, active: e.target.checked ? 1 : 0 })} />
                  Servicio activo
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
