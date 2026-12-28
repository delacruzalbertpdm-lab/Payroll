import React, { useState, useEffect, useMemo } from 'react';
import {
  ArchiveRestore,
  RotateCcw,
  Trash2,
  Clock,
  ShieldAlert,
  Search,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Download,
} from 'lucide-react';
import {
  fetchBackupRestoreApi,
  backupRestoreActionApi,
  downloadDatabaseBackupApi,
} from '../services/api';
import ConfirmModal from './ConfirmModal';

export default function BackupRestoreModule({ onRestored }) {
  const [items, setItems] = useState([]);
  const [retentionDays, setRetentionDays] = useState(30);
  const [purgedExpired, setPurgedExpired] = useState(0);
  const [loading, setLoading] = useState(true);
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [search, setSearch] = useState('');
  const [feedback, setFeedback] = useState(null);
  const [confirmState, setConfirmState] = useState(null);
  const [downloading, setDownloading] = useState(false);

  const handleDownloadDb = async () => {
    setDownloading(true);
    setFeedback(null);
    try {
      const { jsonFile, sqlFile } = await downloadDatabaseBackupApi();
      setFeedback({ type: 'success', text: `Downloaded database backups: ${jsonFile} & ${sqlFile}` });
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to download database backup.' });
    } finally {
      setDownloading(false);
    }
  };

  const loadArchive = async () => {
    setLoading(true);
    try {
      const data = await fetchBackupRestoreApi();
      setItems(data.items || []);
      setRetentionDays(data.retention_days || 30);
      setPurgedExpired(data.purged_expired || 0);
    } catch (err) {
      setFeedback({ type: 'error', text: err.message || 'Failed to load backup archive.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadArchive();
  }, []);

  const expiringSoonCount = useMemo(
    () => items.filter((i) => i.days_remaining <= 7).length,
    [items]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return items.filter((item) => {
      if (moduleFilter !== 'ALL' && item.model_type !== moduleFilter) return false;
      if (!q) return true;
      return (
        String(item.title || '').toLowerCase().includes(q) ||
        String(item.subtitle || '').toLowerCase().includes(q) ||
        String(item.module_label || '').toLowerCase().includes(q) ||
        String(item.deleted_by || '').toLowerCase().includes(q)
      );
    });
  }, [items, moduleFilter, search]);

  const handleRestore = (item) => {
    setConfirmState({
      title: 'Restore Item',
      message: `Restore "${item.title}" (${item.module_label})?`,
      variant: 'warning',
      onConfirm: async () => {
        setConfirmState(null);
        setFeedback(null);
        try {
          await backupRestoreActionApi({
            action: 'restore',
            model_type: item.model_type,
            id: item.id,
          });
          setFeedback({ type: 'success', text: `Restored "${item.title}" successfully.` });
          await loadArchive();
          if (onRestored) await onRestored();
        } catch (err) {
          setFeedback({ type: 'error', text: err.message || 'Failed to restore item.' });
        }
      },
    });
  };

  const handlePurge = (item) => {
    setConfirmState({
      title: 'Delete Permanently',
      message: `Permanently delete "${item.title}"? This cannot be undone.`,
      variant: 'danger',
      onConfirm: async () => {
        setConfirmState(null);
        setFeedback(null);
        try {
          await backupRestoreActionApi({
            action: 'purge',
            model_type: item.model_type,
            id: item.id,
          });
          setFeedback({ type: 'success', text: `Permanently deleted "${item.title}".` });
          await loadArchive();
        } catch (err) {
          setFeedback({ type: 'error', text: err.message || 'Failed to permanently delete item.' });
        }
      },
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Pastel KPIs */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 }}>
        {[
          {
            title: 'Archived Items',
            value: items.length,
            sub: 'Soft-deleted & recoverable',
            cardBg: '#f3effd',
            iconBg: '#8b5cf6',
            icon: <ArchiveRestore size={18} color="#fff" />,
          },
          {
            title: 'Expiring Within 7 Days',
            value: expiringSoonCount,
            sub: 'Will auto-delete soon',
            cardBg: '#fef0f2',
            iconBg: '#e11d48',
            icon: <ShieldAlert size={18} color="#fff" />,
          },
          {
            title: 'Retention Policy',
            value: `${retentionDays} Days`,
            sub: 'Auto-purged after 30 days',
            cardBg: '#eff6ff',
            iconBg: '#3b82f6',
            icon: <Clock size={18} color="#fff" />,
          },
          {
            title: 'Auto-Purged (>30d)',
            value: purgedExpired,
            sub: 'Cleaned on last check',
            cardBg: '#eafaf1',
            iconBg: '#10b981',
            icon: <CheckCircle2 size={18} color="#fff" />,
          },
        ].map((k) => (
          <div
            key={k.title}
            className="kpi-card"
            style={{ background: k.cardBg, border: 'none', borderRadius: 20, padding: '16px 18px' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  background: k.iconBg,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  flexShrink: 0,
                }}
              >
                {k.icon}
              </div>
              <div>
                <div style={{ fontSize: 12, fontWeight: 600, color: '#4b5563' }}>{k.title}</div>
                <div className="mono" style={{ fontSize: 20, fontWeight: 800, color: '#111827' }}>
                  {k.value}
                </div>
              </div>
            </div>
            <div style={{ fontSize: 11.5, color: '#6b7280' }}>{k.sub}</div>
          </div>
        ))}
      </div>

      {feedback && (
        <div
          style={{
            padding: '11px 16px',
            borderRadius: 12,
            fontSize: 13,
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: 8,
            background: feedback.type === 'error' ? '#fef0f2' : '#eafaf1',
            color: feedback.type === 'error' ? '#be123c' : '#047857',
            border: `1px solid ${feedback.type === 'error' ? '#fecdd3' : '#a7f3d0'}`,
          }}
        >
          <AlertCircle size={16} />
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="card">
        <div className="card-header">
          <div>
            <div className="card-title">
              <ArchiveRestore size={18} color="#8b5cf6" />
              <span>Backup &amp; Restore Archive</span>
            </div>
            <div style={{ fontSize: 12, color: '#6b7280', marginTop: 2 }}>
              Deleted records are safely archived for {retentionDays} days before permanent deletion.
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <select
              className="select"
              value={moduleFilter}
              onChange={(e) => setModuleFilter(e.target.value)}
              style={{ borderRadius: 999, padding: '6px 12px', fontSize: 12, fontWeight: 600 }}
            >
              <option value="ALL">All Modules ({items.length})</option>
              <option value="employee">Employees</option>
              <option value="site">Project Sites</option>
              <option value="period">Cutoff Batches</option>
              <option value="record">Payroll Entries</option>
              <option value="holiday">Holidays</option>
              <option value="leave_request">Leave Requests</option>
              <option value="leave_type">Leave Types</option>
              <option value="user">Staff Accounts</option>
            </select>

            <div style={{ position: 'relative' }}>
              <Search
                size={14}
                style={{ position: 'absolute', left: 10, top: '50%', transform: 'translateY(-50%)', color: '#9ca3af' }}
              />
              <input
                className="input"
                placeholder="Search archived items..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ paddingLeft: 30, borderRadius: 999, fontSize: 12, width: 200 }}
              />
            </div>

            <button className="btn btn-outline btn-sm" onClick={loadArchive}>
              <RefreshCw size={13} /> Refresh
            </button>

            <button
              className="btn btn-primary btn-sm"
              onClick={handleDownloadDb}
              disabled={downloading}
              title="Download full database backup (.json and .sql)"
            >
              <Download size={13} /> {downloading ? 'Downloading...' : 'Download DB (JSON + SQL)'}
            </button>
          </div>
        </div>

        <div style={{ padding: 20 }}>
          {loading ? (
            <div style={{ padding: 24, textAlign: 'center', color: '#6b7280' }}>Loading archived items...</div>
          ) : (
            <div className="table-scroll">
              <table className="payroll-table">
                <thead>
                  <tr style={{ background: '#111827', color: '#fff' }}>
                    <th>MODULE</th>
                    <th>ITEM</th>
                    <th>DETAILS</th>
                    <th>DELETED BY</th>
                    <th>DELETED DATE</th>
                    <th>EXPIRES IN</th>
                    <th style={{ textAlign: 'center' }}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.length === 0 ? (
                    <tr>
                      <td colSpan={7} style={{ textAlign: 'center', padding: 28, color: '#6b7280' }}>
                        No deleted items in Backup &amp; Restore archive.
                      </td>
                    </tr>
                  ) : (
                    filtered.map((item) => (
                      <tr key={`${item.model_type}-${item.id}`}>
                        <td>
                          <span
                            style={{
                              padding: '3px 9px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 700,
                              background: '#f3effd',
                              color: '#6d28d9',
                            }}
                          >
                            {item.module_label}
                          </span>
                        </td>
                        <td style={{ fontWeight: 700, color: '#111827' }}>{item.title}</td>
                        <td style={{ color: '#4b5563', fontSize: 12 }}>{item.subtitle}</td>
                        <td style={{ fontSize: 12, fontWeight: 600 }}>{item.deleted_by || 'system'}</td>
                        <td className="mono" style={{ fontSize: 11.5, color: '#4b5563' }}>
                          {item.deleted_at ? new Date(item.deleted_at).toLocaleString('en-PH') : '—'}
                        </td>
                        <td>
                          <span
                            style={{
                              padding: '3px 9px',
                              borderRadius: 999,
                              fontSize: 11,
                              fontWeight: 700,
                              background: item.days_remaining <= 7 ? '#ffe4e6' : '#eff6ff',
                              color: item.days_remaining <= 7 ? '#be123c' : '#1d4ed8',
                            }}
                          >
                            {item.days_remaining}d left
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', gap: 6 }}>
                            <button
                              className="btn btn-emerald btn-sm"
                              style={{ padding: '4px 10px', fontSize: 11 }}
                              onClick={() => handleRestore(item)}
                            >
                              <RotateCcw size={12} /> Restore
                            </button>
                            <button
                              className="btn btn-danger-ghost btn-sm"
                              title="Delete Permanently"
                              onClick={() => handlePurge(item)}
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      <ConfirmModal
        open={Boolean(confirmState)}
        title={confirmState?.title}
        message={confirmState?.message}
        variant={confirmState?.variant}
        onConfirm={confirmState?.onConfirm}
        onCancel={() => setConfirmState(null)}
      />
    </div>
  );
}
