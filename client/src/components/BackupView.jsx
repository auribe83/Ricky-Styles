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
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
            <Database size={18} color="var(--accent)" />
            <div>
              <div style={{ fontWeight: 600, fontSize: 15 }}>Estado de la Base de Datos</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{info?.fileName || 'ricky_styles.db'}</div>
            </div>
          </div>

          {info && (
            <div style={{ display: 'grid', gap: 4, fontSize: 12.5, background: 'var(--bg-page)', padding: '10px 12px', borderRadius: 10, fontVariantNumeric: 'tabular-nums' }}>
              <div><strong>Tamaño:</strong> {(info.sizeBytes / 1024).toFixed(1)} KB</div>
              <div><strong>Clientes registrados:</strong> {info.counts?.clients}</div>
              <div><strong>Citas guardadas:</strong> {info.counts?.appointments}</div>
              <div><strong>Facturas emitidas:</strong> {info.counts?.invoices}</div>
              <div><strong>Llamadas registradas:</strong> {info.counts?.calls}</div>
            </div>
          )}
        </div>

        <div className="apple-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h3 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 600 }}>Descargar Respaldo</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              Guarda una copia exacta de toda la base de datos en tu computadora, pendrive o nube.
            </p>
          </div>
          <button className="btn btn-primary btn-sm" style={{ alignSelf: 'flex-start' }} onClick={handleDownload}>
            <HardDriveDownload size={15} />
            Descargar Copia (.db)
          </button>
        </div>

        <div className="apple-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <h3 style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 600 }}>Restaurar Respaldo</h3>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-secondary)', lineHeight: 1.45 }}>
              Si cambias de equipo o necesitas recuperar datos, selecciona un archivo <code>.db</code> guardado anteriormente.
            </p>
          </div>
          <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer', alignSelf: 'flex-start' }}>
            <Upload size={15} />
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
