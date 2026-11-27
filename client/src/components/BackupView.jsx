import React, { useState, useEffect, useCallback } from 'react';
import { HardDriveDownload, Upload, Database, CheckCircle2 } from 'lucide-react';
import { apiFetch, getToken } from '../api';

export default function BackupView() {
  const [info, setInfo] = useState(null);
  const [statusMsg, setStatusMsg] = useState('');
  const [error, setError] = useState('');
  const [uploading, setUploading] = useState(false);

  const loadInfo = useCallback(async () => {
    const res = await apiFetch('/api/backup/info');
    setInfo(res);
  }, []);

  useEffect(() => {
    loadInfo();
  }, [loadInfo]);

  async function handleDownload() {
    setError('');
    setStatusMsg('');
    try {
      const res = await fetch('/api/backup/download', {
        headers: { Authorization: `Bearer ${getToken()}` }
      });
      if (!res.ok) throw new Error('Error al descargar el respaldo.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ricky-styles-respaldo-${new Date().toISOString().slice(0, 10)}.db`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg('Copia de seguridad descargada correctamente.');
    } catch (err) {
      setError(err.message);
    }
  }

  async function handleRestore(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setStatusMsg('');
    setUploading(true);
    try {
      const buf = await file.arrayBuffer();
      const res = await fetch('/api/backup/restore', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${getToken()}`,
          'Content-Type': 'application/octet-stream'
        },
        body: buf
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Error al restaurar.');
      setStatusMsg(data.message);
      loadInfo();
    } catch (err) {
      setError(err.message);
    } finally {
      setUploading(false);
    }
  }

  return (
    <div className="animate-in">
      <div className="page-header">
        <div>
          <h1 className="page-title">Copia de Seguridad</h1>
          <p className="page-subtitle">Respalda y restaura toda la información de Ricky Styles en un solo archivo</p>
        </div>
      </div>

      <div className="grid-cards">
        <div className="apple-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14 }}>
            <Database size={22} color="var(--accent)" />
            <div>
              <div style={{ fontWeight: 700, fontSize: 18 }}>Estado de la Base de Datos</div>
              <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>{info?.fileName || 'ricky_styles.db'}</div>
            </div>
          </div>

          {info && (
            <div style={{ display: 'grid', gap: 6, fontSize: 14, background: 'var(--bg-page)', padding: 14, borderRadius: 14 }}>
              <div><strong>Tamaño:</strong> {(info.sizeBytes / 1024).toFixed(1)} KB</div>
              <div><strong>Clientes registrados:</strong> {info.counts?.clients}</div>
              <div><strong>Citas guardadas:</strong> {info.counts?.appointments}</div>
              <div><strong>Facturas emitidas:</strong> {info.counts?.invoices}</div>
              <div><strong>Llamadas registradas:</strong> {info.counts?.calls}</div>
            </div>
          )}
        </div>

        <div className="apple-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <h3 style={{ margin: '0 0 8px', fontSize: 18 }}>Descargar Respaldo</h3>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
              Guarda una copia exacta de toda la base de datos en tu computadora, pendrive o nube.
            </p>
          </div>
          <button className="btn btn-primary" onClick={handleDownload}>
            <HardDriveDownload size={17} />
            Descargar Copia de Seguridad (.db)
          </button>
        </div>

        <div className="apple-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 16 }}>
          <div>
            <h3 style={{ margin: '0 0 8px', fontSize: 18 }}>Restaurar Respaldo</h3>
            <p style={{ margin: 0, fontSize: 14, color: 'var(--text-secondary)' }}>
              Si cambias de equipo o necesitas recuperar datos, selecciona un archivo <code>.db</code> guardado anteriormente.
            </p>
          </div>
          <label className="btn btn-secondary" style={{ cursor: 'pointer' }}>
            <Upload size={17} />
            {uploading ? 'Restaurando...' : 'Seleccionar archivo .db'}
            <input type="file" accept=".db" hidden onChange={handleRestore} disabled={uploading} />
          </label>
        </div>
      </div>

      {statusMsg && (
        <div className="apple-card" style={{ marginTop: 18, background: 'rgba(52,199,89,0.1)', color: '#1b8a39', display: 'flex', alignItems: 'center', gap: 10 }}>
          <CheckCircle2 size={18} /> {statusMsg}
        </div>
      )}

      {error && (
        <div className="apple-card" style={{ marginTop: 18, background: 'rgba(255,59,48,0.1)', color: '#c9251d' }}>
          {error}
        </div>
      )}
    </div>
  );
}
