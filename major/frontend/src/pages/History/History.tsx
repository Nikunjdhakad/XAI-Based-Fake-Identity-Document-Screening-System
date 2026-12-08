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
    <div>
      <div className="page-header">
        <div className="page-header-inner">
          <div>
            <h1>Screenings</h1>
            <p className="page-subtitle">
              {total} total document{total !== 1 ? 's' : ''} recorded
            </p>
          </div>
          <Link to="/upload" className="btn btn-primary">
            <Plus size={15} /> New Screening
          </Link>
        </div>
      </div>

      <div className="page-body">
        {error && <ErrorMessage message={error} />}

        <div className="panel" style={{ overflow: 'hidden' }}>
          <div className={styles.toolbar}>
            <div className={styles.filterGroup}>
              <div className={styles.searchWrap}>
                <Search size={14} className={styles.searchIcon} />
                <input
                  type="search"
                  className={styles.searchInput}
                  placeholder="Filter by filename…"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  aria-label="Search documents"
                />
              </div>
              <select
                className={styles.selectInput}
                value={statusFilter}
                onChange={e => changeStatusFilter(e.target.value)}
                aria-label="Filter by status"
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
                className={styles.selectInput}
                value={typeFilter}
                onChange={e => setTypeFilter(e.target.value)}
                aria-label="Filter by document type"
              >
                <option value="">All categories</option>
                <option value="IDENTITY">Identity</option>
                <option value="CERTIFICATE">Certificate</option>
                <option value="EXPERIENCE">Experience</option>
                <option value="INSTITUTIONAL">Institutional</option>
                <option value="REPORT">Report</option>
              </select>
              <select
                className={styles.selectInput}
                value={sortField}
                onChange={e => changeSortField(e.target.value)}
                aria-label="Sort documents"
              >
                <option value="createdAt">Sort: Newest</option>
                <option value="originalFilename">Sort: Filename</option>
                <option value="documentType">Sort: Category</option>
                <option value="status">Sort: Status</option>
              </select>
            </div>
            {hasFilters && (
              <button type="button" className="btn btn-subtle btn-sm" onClick={clearFilters}>
                <X size={13} /> Reset
              </button>
            )}
          </div>

          {loading && <p className={styles.stateMsg}>Loading screenings…</p>}

          {!loading && !error && filtered.length === 0 && (
            <div className={styles.emptyState}>
              <FileText size={32} style={{ opacity: 0.4 }} />
              <p style={{ fontSize: 13 }}>No matching documents found.</p>
            </div>
          )}

          {!loading && filtered.length > 0 && (
            <div className={styles.tableScroll}>
              <table>
                <thead>
                  <tr>
                    <th>Document</th>
                    <th>Category</th>
                    <th>Size</th>
                    <th>Status</th>
                    <th>Risk</th>
                    <th>Uploaded</th>
                    <th></th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map(doc => {
                    const isResultsReady = doc.status === 'COMPLETED' || doc.status === 'PARTIALLY_COMPLETED';
                    return (
                      <tr key={doc.id} onClick={() => navigate(`/documents/${doc.id}`)}>
                        <td><span className={styles.docName}>{doc.filename}</span></td>
                        <td style={{ color: 'var(--text-secondary)', fontSize: 12.5 }}>{doc.documentType}</td>
                        <td className="mono" style={{ color: 'var(--text-muted)' }}>{formatBytes(doc.fileSize)}</td>
                        <td><StatusBadge status={doc.status} /></td>
                        <td><RiskBadge level={doc.riskLevel} /></td>
                        <td className="num" style={{ color: 'var(--text-muted)', fontSize: 12 }}>{formatDate(doc.uploadedAt)}</td>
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

          {totalPages > 1 && (
            <div className={styles.footer}>
              <span>Showing {filtered.length} of {total} documents</span>
              <div className={styles.pager}>
                <button className="btn btn-ghost btn-sm" disabled={page === 0} onClick={() => changePage(page - 1)}>
                  <ChevronLeft size={14} /> Prev
                </button>
                <span className={styles.pageInfo}>{page + 1} / {totalPages}</span>
                <button className="btn btn-ghost btn-sm" disabled={page >= totalPages - 1} onClick={() => changePage(page + 1)}>
                  Next <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
