import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, FileText, Plus, Search, X } from 'lucide-react';
import { api } from '../../api/client';
import ErrorMessage from '../../components/ErrorMessage/ErrorMessage';
import { RiskBadge } from '../../components/RiskBadge/RiskBadge';
import { StatusBadge } from '../../components/StatusBadge/StatusBadge';
import type { DocumentResponse, Page } from '../../types';
import styles from './History.module.css';

const PAGE_SIZE = 20;

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString('en-GB', {
    day: '2-digit', month: 'short', year: 'numeric',
  });
}

function formatBytes(b: number) {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

export function History() {
  const [docs, setDocs] = useState<DocumentResponse[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [sortField, setSortField] = useState('createdAt');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    const params = new URLSearchParams({
      page: String(page),
      size: String(PAGE_SIZE),
      sort: sortField,
    });
    if (statusFilter) params.set('status', statusFilter);

    api
      .get<Page<DocumentResponse>>(`/documents?${params.toString()}`)
      .then(p => {
        if (cancelled) return;
        setDocs(p.content);
        setTotal(p.totalElements);
        setTotalPages(p.totalPages);
        setError('');
      })
      .catch(e => {
        if (cancelled) return;
        setError(e.message || 'Failed to load screening history');
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => { cancelled = true; };
  }, [page, statusFilter, sortField]);

  function changeStatusFilter(value: string) {
    setLoading(true);
    setStatusFilter(value);
    setPage(0);
  }

  function changeSortField(value: string) {
    setLoading(true);
    setSortField(value);
    setPage(0);
  }

  function changePage(nextPage: number) {
    setLoading(true);
    setPage(nextPage);
  }

  function clearFilters() {
    setSearch('');
    setTypeFilter('');
    if (statusFilter !== '' || sortField !== 'createdAt' || page !== 0) {
      setLoading(true);
      setStatusFilter('');
      setSortField('createdAt');
      setPage(0);
    }
  }

  const filtered = docs.filter(d => {
    const matchesSearch = !search || d.filename.toLowerCase().includes(search.toLowerCase());
    const matchesType = !typeFilter || d.documentType === typeFilter;
    return matchesSearch && matchesType;
  });

  const hasFilters = Boolean(search || statusFilter || typeFilter || sortField !== 'createdAt');

  return (
    <div className={styles.page}>
      <div className={styles.pageHeader}>
        <div>
          <h1>Screening History</h1>
          <p className={styles.subtitle}>
            {total} document{total !== 1 ? 's' : ''} screened
          </p>
        </div>
        <Link to="/upload" className="btn btn-primary">
          <Plus size={16} /> New Screening
        </Link>
      </div>

      <div className={styles.filters}>
        <div className={styles.searchWrap}>
          <Search size={16} className={styles.searchIcon} />
          <input
            type="search"
            className={styles.searchInput}
            placeholder="Search by filename…"
            value={search}
            onChange={e => setSearch(e.target.value)}
            aria-label="Search documents"
          />
        </div>
        <select
          value={statusFilter}
          onChange={e => changeStatusFilter(e.target.value)}
          aria-label="Filter by status"
          style={{ minWidth: 165 }}
        >
          <option value="">All statuses</option>
          <option value="UPLOADED">Uploaded</option>
          <option value="QUEUED">Queued</option>
          <option value="PROCESSING">Processing</option>
          <option value="COMPLETED">Completed</option>
          <option value="PARTIALLY_COMPLETED">Partial</option>
          <option value="FAILED">Failed</option>
        </select>
        <select
          value={typeFilter}
          onChange={e => setTypeFilter(e.target.value)}
          aria-label="Filter by document type"
          style={{ minWidth: 155 }}
        >
          <option value="">All types</option>
          <option value="IDENTITY">Identity</option>
          <option value="CERTIFICATE">Certificate</option>
          <option value="EXPERIENCE">Experience</option>
          <option value="INSTITUTIONAL">Institutional</option>
          <option value="REPORT">Report</option>
        </select>
        <select
          value={sortField}
          onChange={e => changeSortField(e.target.value)}
          aria-label="Sort documents"
          style={{ minWidth: 165 }}
        >
          <option value="createdAt">Sort: Newest</option>
          <option value="originalFilename">Sort: Filename</option>
          <option value="documentType">Sort: Type</option>
          <option value="status">Sort: Status</option>
        </select>
        {hasFilters && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={clearFilters}>
            <X size={14} /> Clear
          </button>
        )}
      </div>

      {error && <ErrorMessage message={error} />}

      <div className={`card ${styles.tableCard}`}>
        {loading && <p className={styles.stateMsg}>Loading…</p>}

        {!loading && !error && filtered.length === 0 && (
          <div className={styles.emptyState}>
            <FileText size={40} className={styles.emptyIcon} />
            <p style={{ color: 'var(--text-muted)', fontSize: 13 }}>No screenings found.</p>
          </div>
        )}

        {!loading && filtered.length > 0 && (
          <div className={styles.tableScroll}>
            <table>
              <thead>
                <tr>
                  <th>Document</th><th>Type</th><th>Size</th>
                  <th>Status</th><th>Risk</th><th>Date</th><th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map(doc => {
                  const isResultsReady = doc.status === 'COMPLETED' || doc.status === 'PARTIALLY_COMPLETED';
                  return (
                    <tr key={doc.id} onClick={() => navigate(`/documents/${doc.id}`)}>
                      <td style={{ fontWeight: 500, color: 'var(--text-primary)' }}>{doc.filename}</td>
                      <td style={{ color: 'var(--text-secondary)' }}>{doc.documentType}</td>
                      <td className="mono" style={{ color: 'var(--text-muted)' }}>{formatBytes(doc.fileSize)}</td>
                      <td><StatusBadge status={doc.status} /></td>
                      <td><RiskBadge level={doc.riskLevel} /></td>
                      <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>{formatDate(doc.uploadedAt)}</td>
                      <td style={{ textAlign: 'right' }}>
                        <Link
                          to={isResultsReady ? `/documents/${doc.id}/results` : `/documents/${doc.id}`}
                          className={styles.actionLink}
                          onClick={e => e.stopPropagation()}
                        >
                          {isResultsReady ? 'Results' : 'Open'} <ArrowRight size={12} />
                        </Link>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {totalPages > 1 && (
        <div className={styles.pagination}>
          <button className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => changePage(page - 1)}>
            <ChevronLeft size={16} /> Prev
          </button>
          <span className={styles.pageInfo}>{page + 1} / {totalPages}</span>
          <button className="btn btn-ghost btn-sm" disabled={page >= totalPages - 1} onClick={() => changePage(page + 1)}>
            Next <ChevronRight size={16} />
          </button>
        </div>
      )}
    </div>
  );
}
