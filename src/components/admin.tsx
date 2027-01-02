'use client';
import { FormInput } from './form-input';
import { useStudioDataCache, type StudioCache } from './studio-data-cache';
import Image from 'next/image';
import { approvedImageUrl } from '@/lib/studio-media';
import { StudioImageField } from './studio-image-field';
import { StudioOccasionGallery } from './studio-occasion-gallery';
import { LaunchReadiness } from './launch-readiness';
import Link from 'next/link';
import { MobileDock } from './mobile-dock';
import { InquiryAlertPanel } from './inquiry-alert-panel';
import { useEffect, useRef, useState, useCallback, useId, useTransition } from 'react';
import {
  Flower2,
  LayoutDashboard,
  Inbox,
  Users,
  Repeat,
  Truck,
  CalendarDays,
  FileText,
  Wallet,
  Flower,
  Package,
  PanelsTopLeft,
  ImageIcon,
  Megaphone,
  BarChart3,
  Shield,
  Settings,
  Plus,
  Search,
  ArrowUpRight,
  Download,
  Menu,
  X,
  LogOut,
  ChevronLeft,
  ChevronRight,
  Check,
  ExternalLink,
} from 'lucide-react';
import { modules, can, inr } from '@/lib/business';
import { specs, type Field } from '@/lib/modules';
import {
  MAX_STUDIO_PAISE,
  paiseToRupeesInput,
  quotationTotalPaise,
  rupeesToPaise,
} from '@/lib/studio-money';
import { useRouter } from 'next/navigation';
type Row = Record<string, any>;
const icons = [
  LayoutDashboard,
  Inbox,
  Users,
  Repeat,
  Truck,
  CalendarDays,
  FileText,
  FileText,
  Wallet,
  Flower,
  Package,
  PanelsTopLeft,
  ImageIcon,
  Megaphone,
  BarChart3,
  Shield,
  Settings,
];
const names = [
  'Overview',
  'Inquiries',
  'Clients',
  'Subscriptions',
  'Daily deliveries',
  'Events',
  'Quotations',
  'Invoices',
  'Payments',
  'Flower catalog',
  'Inventory',
  'Website CMS',
  'Media library',
  'Marketing',
  'Reports',
  'Staff & roles',
  'Settings',
];
const human = (s: string) => s.replaceAll('_', ' ').replace(/\b\w/g, (c) => c.toUpperCase());
async function api(path: string, body?: unknown, signal?: AbortSignal) {
  const res = await fetch(path, {
    signal: body
      ? signal
      : AbortSignal.any([...(signal ? [signal] : []), AbortSignal.timeout(15000)]),
    ...(body
      ? {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const json = await res
    .json()
    .catch(() => ({ error: 'The server could not complete the request. Please retry.' }));
  if (!res.ok)
    throw Object.assign(new Error(json.error ?? 'Request failed'), {
      field: json.field,
      status: res.status,
    });
  return json;
}
const moneyFields = [
  'credits',
  'total',
  'paid',
  'balance',
  'amount',
  'daily_amount',
  'unit_cost',
  'unit_price',
  'price',
  'agreed_amount',
  'revenue_month',
  'received_month',
  'outstanding',
];
function value(key: string, v: any) {
  if (v == null || v === '') return '—';
  if (moneyFields.includes(key)) return inr(Number(v));
  if (typeof v === 'object') return JSON.stringify(v);
  if (typeof v === 'boolean') return v ? 'Yes' : 'No';
  if (key.endsWith('_at'))
    return new Date(v).toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata' });
  if (key.endsWith('_id')) return String(v).slice(0, 8);
  return String(v);
}
export function Admin({
  module,
  profile,
  invoiceId,
}: {
  module: string;
  profile: Row;
  invoiceId?: string;
}) {
  const router = useRouter();
  const [navigating, startNavigation] = useTransition();
  const [destination, setDestination] = useState('');
  function navigate(event: { preventDefault: () => void }, path: string, label: string) {
    event.preventDefault();
    setMobile(false);
    setDestination(label);
    startNavigation(() => router.push(path));
  }
  const workspaceCache = useStudioDataCache();
  const [localCache] = useState<StudioCache>(() => new Map());
  const cache = workspaceCache ?? localCache;
  const initialCacheKey = JSON.stringify([
    profile.id,
    profile.role,
    module,
    0,
    '',
    false,
    ...(invoiceId ? [invoiceId] : []),
  ]);
  const initialSnapshot = cache.get(initialCacheKey);
  const loadRequest = useRef<AbortController | null>(null);
  const [restoringPhotoId, setRestoringPhotoId] = useState<string | null>(null);
  const sidebarRef = useRef<HTMLDivElement>(null);
  const [rows, setRows] = useState<Row[]>(initialSnapshot?.rows ?? []),
    [count, setCount] = useState(initialSnapshot?.count ?? 0),
    [page, setPage] = useState(0),
    [search, setSearch] = useState(''),
    [showDeletedPhotos, setShowDeletedPhotos] = useState(false),
    [busy, setBusy] = useState(!initialSnapshot),
    [error, setError] = useState(''),
    [notice, setNotice] = useState(''),
    [mobile, setMobile] = useState(false),
    [edit, setEdit] = useState<Row | null>(null),
    [action, setAction] = useState<{ name: string; row?: Row } | null>(null),
    [overview, setOverview] = useState<Row>(initialSnapshot?.overview ?? {}),
    [customers, setCustomers] = useState<Row[]>(
      () => cache.get(JSON.stringify([profile.id, profile.role, 'customer-lookups']))?.rows ?? [],
    ),
    [detail, setDetail] = useState<Row | null>(null),
    [ledger, setLedger] = useState<Row[]>([]),
    [share, setShare] = useState<Row | null>(null),
    [email, setEmail] = useState<Row | null>(null),
    [recipients, setRecipients] = useState<Row[]>([]),
    [tasks, setTasks] = useState<Row[]>([]),
    [history, setHistory] = useState<Row>({}),
    [attachments, setAttachments] = useState<Row[]>([]);
  useEffect(() => {
    if (!mobile) return;
    const previous = document.activeElement as HTMLElement | null;
    const oldOverflow = document.body.style.overflow;
    // eslint-disable-next-line react-hooks/immutability -- This effect locks scrolling while the mobile sidebar is open and restores it on cleanup.
    document.body.style.overflow = 'hidden';
    const focusable = () =>
      Array.from(sidebarRef.current?.querySelectorAll<HTMLElement>('a, button') ?? []).filter(
        (e) => e.getClientRects().length > 0,
      );
    focusable()[0]?.focus();
    const trap = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMobile(false);
        return;
      }
      if (event.key !== 'Tab') return;
      const elements = focusable(),
        first = elements[0],
        last = elements[elements.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    };
    document.addEventListener('keydown', trap);
    return () => {
      document.removeEventListener('keydown', trap);
      document.body.style.overflow = oldOverflow;
      previous?.focus();
    };
  }, [mobile]);
  const dockModules = ['dashboard', 'inquiries', 'clients', 'cms', 'deliveries']
    .filter((item) => !specs[item] || can(profile.role, specs[item].permission))
    .slice(0, 3);
  const [galleryUpload, setGalleryUpload] = useState(false);
  const spec = specs[module],
    title =
      module === 'dashboard'
        ? 'Your studio, at a glance.'
        : module === 'reports'
          ? 'Business reports'
          : spec?.title;
  const cacheKey = JSON.stringify([
    profile.id,
    profile.role,
    module,
    page,
    search,
    showDeletedPhotos,
    ...(invoiceId ? [invoiceId] : []),
  ]);
  const load = useCallback(async () => {
    loadRequest.current?.abort();
    const controller = new AbortController();
    loadRequest.current = controller;
    const cached = cache.get(cacheKey);
    setBusy(!cached);
    setRows(cached?.rows ?? []);
    setCount(cached?.count ?? 0);
    setOverview(cached?.overview ?? {});
    setError('');
    try {
      const summary = ['dashboard', 'reports'].includes(module);
      const result = await api(
        summary
          ? '/api/admin/overview'
          : `/api/admin/${module}?page=${page}&search=${encodeURIComponent(search)}${module === 'services' && showDeletedPhotos ? '&show_deleted=1' : ''}${invoiceId ? '&invoice=' + encodeURIComponent(invoiceId) : ''}`,
        undefined,
        controller.signal,
      );
      if (controller.signal.aborted) return;
      if (module === 'clients')
        cache.delete(JSON.stringify([profile.id, profile.role, 'customer-lookups']));
      const snapshot = {
        rows: summary ? [] : (result.data ?? []),
        count: summary ? 0 : (result.count ?? 0),
        overview: summary ? (result.data ?? {}) : {},
      };
      cache.set(cacheKey, snapshot);
      // Bound memory while retaining recently visited tabs and queries.
      if (cache.size > 50) cache.delete(cache.keys().next().value!);
      setRows(snapshot.rows);
      setCount(snapshot.count);
      setOverview(snapshot.overview);
    } catch (e) {
      if (controller.signal.aborted) return;
      if (e instanceof Error && 'status' in e && [401, 403].includes(Number(e.status))) {
        cache.clear();
        setRows([]);
        setCount(0);
        setOverview({});
      }
      setError(
        e != null && typeof e === 'object' && 'name' in e && e.name === 'TimeoutError'
          ? 'Loading took too long. Please retry.'
          : e instanceof Error
            ? e.message
            : 'Could not load records',
      );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }, [
    cache,
    cacheKey,
    module,
    page,
    search,
    showDeletedPhotos,
    profile.id,
    profile.role,
    invoiceId,
  ]);
  useEffect(() => {
    // Debounce typed searches only; opening a tab should start immediately.
    const timer = setTimeout(() => void load(), search ? 200 : 0);
    return () => {
      clearTimeout(timer);
      loadRequest.current?.abort();
    };
  }, [load, search]);
  useEffect(() => {
    // Customer selectors/names are needed only in these workflows, not every Studio tab.
    if (
      !['subscriptions', 'events', 'quotations', 'invoices', 'payments'].includes(module) ||
      !(can(profile.role, 'crm') || can(profile.role, 'finance'))
    )
      return;
    const key = JSON.stringify([profile.id, profile.role, 'customer-lookups']);
    const cached = cache.get(key);
    if (cached?.fetchedAt && Date.now() - cached.fetchedAt < 60000) return;
    const controller = new AbortController();
    api('/api/admin/lookups', undefined, controller.signal)
      .then((r) => {
        if (controller.signal.aborted) return;
        const rows = r.data ?? [];
        cache.set(key, { rows, count: rows.length, overview: {}, fetchedAt: Date.now() });
        setCustomers(rows);
      })
      .catch((error) => {
        if (!controller.signal.aborted)
          setError(error instanceof Error ? error.message : 'Could not load clients.');
      });
    return () => controller.abort();
  }, [cache, module, profile.id, profile.role]);
  async function run(name: string, data: Row = {}) {
    setError('');
    try {
      const r = await api('/api/admin/actions', { action: name, ...data });
      setNotice('Saved successfully.');
      if (name === 'delete_section') setNotice('Section deleted successfully.');
      if (name === 'delete_inquiry') setNotice('Inquiry deleted successfully.');
      if (name === 'delete_faq') setNotice('FAQ deleted successfully.');
      if (name === 'delete_portfolio') setNotice('Portfolio project deleted successfully.');
      if (name === 'delete_testimonial') setNotice('Testimonial deleted successfully.');
      if (name === 'share') setShare(r.data);
      if (name === 'link') setNotice('Payment link created: ' + r.data.url);
      await load();
      return r.data;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Action failed');
      throw e;
    }
  }
  async function showDetail(row: Row) {
    setDetail(row);
    setLedger([]);
    setTasks([]);
    setHistory({});
    setAttachments([]);
    if (module === 'events')
      api('/api/admin/attachments?event=' + row.id)
        .then((r) => setAttachments(r.data ?? []))
        .catch((e) => setError(String(e)));
    if (module === 'clients')
      api('/api/admin/lookups?kind=customer_history&id=' + row.id)
        .then((r) => setHistory(r.data))
        .catch((e) => setError(String(e)));
    if (module === 'events')
      api('/api/admin/lookups?kind=event_tasks&id=' + row.id)
        .then((r) => setTasks(r.data ?? []))
        .catch((e) => setError(String(e)));
    if (module === 'subscriptions')
      api('/api/admin/lookups?kind=subscription_items&id=' + row.id)
        .then((r) => setHistory({ items: r.data }))
        .catch((e) => setError(String(e)));
    if (['events', 'inventory', 'subscriptions'].includes(module)) {
      try {
        setLedger(
          (await api(`/api/admin/lookups?kind=details&module=${module}&id=${row.id}`)).data ?? [],
        );
      } catch (e) {
        setError(String(e));
      }
    }
  }
  function exportCsv() {
    const columns =
      spec?.columns ?? Object.keys(overview).filter((k) => typeof overview[k] !== 'object');
    const data = spec ? rows : [overview];
    const csv = [
      columns,
      ...data.map((r) =>
        columns.map((k) => {
          let v = value(k, r[k]);
          if (/^[=+@-]/.test(v)) v = "'" + v;
          return v;
        }),
      ),
    ]
      .map((r) => r.map((v) => '"' + String(v).replaceAll('"', '""') + '"').join(','))
      .join('\r\n');
    const url = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'umiya-' + module + '-current-page.csv';
    a.click();
    URL.revokeObjectURL(url);
  }
  const buttons = (row: Row) => (
    <div className="row-actions">
      {module === 'clients' && (
        <>
          <button onClick={() => setAction({ name: 'consent', row })}>Consent / opt-out</button>
          <button onClick={() => setAction({ name: 'address', row })}>Add address</button>
          <button onClick={() => setAction({ name: 'followup', row })}>Follow-up</button>
        </>
      )}
      <button onClick={() => showDetail(row)}>View</button>
      {spec?.fields.length > 0 && module !== 'settings' && (
        <button onClick={() => setEdit(row)}>Edit</button>
      )}
      {module === 'inquiries' && !row.customer_id && (
        <button onClick={() => run('convert', { id: row.id }).catch(() => {})}>
          Convert to client
        </button>
      )}
      {module === 'services' &&
        can(profile.role, 'content') &&
        (row.status === 'archived' ? (
          <button
            disabled={restoringPhotoId === row.id}
            onClick={async () => {
              if (restoringPhotoId === row.id) return;
              setRestoringPhotoId(row.id);
              try {
                await api('/api/admin/decoration-photo', { id: row.id, action: 'restore' });
                setNotice('Photo restored as a draft. Edit and publish it when ready.');
                await load();
              } catch (error) {
                setError(error instanceof Error ? error.message : 'Could not restore the photo.');
              } finally {
                setRestoringPhotoId(null);
              }
            }}
          >
            Restore photo
          </button>
        ) : (
          <button
            className="delete-section"
            onClick={() => setAction({ name: 'delete_decoration_photo', row })}
          >
            Delete photo
          </button>
        ))}
      {module === 'inquiries' && can(profile.role, 'crm') && (
        <button
          className="delete-section"
          onClick={() => setAction({ name: 'delete_inquiry', row })}
        >
          Delete
        </button>
      )}
      {module === 'testimonials' && can(profile.role, 'content') && (
        <button
          className="delete-section"
          onClick={() => setAction({ name: 'delete_testimonial', row })}
        >
          Delete
        </button>
      )}
      {module === 'portfolio' && can(profile.role, 'content') && (
        <button
          className="delete-section"
          onClick={() => setAction({ name: 'delete_portfolio', row })}
        >
          Delete
        </button>
      )}
      {module === 'faqs' && can(profile.role, 'content') && (
        <button className="delete-section" onClick={() => setAction({ name: 'delete_faq', row })}>
          Delete
        </button>
      )}
      {module === 'cms' && (
        <>
          <button onClick={() => run('publish', { id: row.id }).catch(() => {})}>
            Publish draft
          </button>
          <button
            className="delete-section"
            onClick={() => setAction({ name: 'delete_section', row })}
          >
            Delete
          </button>
        </>
      )}
      {module === 'subscriptions' && (
        <>
          <button onClick={() => setAction({ name: 'pause', row })}>Pause dates</button>
          <button onClick={() => setAction({ name: 'subscription_item', row })}>
            Add flower item
          </button>
          <button onClick={() => setAction({ name: 'price', row })}>Schedule price change</button>
        </>
      )}
      {module === 'inventory' && (
        <button onClick={() => setAction({ name: 'stock', row })}>Stock movement</button>
      )}
      {module === 'events' && (
        <>
          <button onClick={() => setAction({ name: 'expense', row })}>Add expense</button>
          <button onClick={() => setAction({ name: 'task', row })}>Add task</button>
          <button onClick={() => setAction({ name: 'attachment', row })}>
            Attach private file
          </button>
        </>
      )}
      {module === 'quotations' && (
        <>
          {row.status === 'accepted' && !row.event_id && can(profile.role, 'operations') && (
            <button onClick={() => setAction({ name: 'booking', row })}>
              Confirm event booking
            </button>
          )}
          {row.status === 'accepted' && row.event_id && can(profile.role, 'finance') && (
            <button onClick={() => setAction({ name: 'invoice_from_quote', row })}>
              Create invoice
            </button>
          )}
          <a href={'/api/admin/pdf?kind=quotation&id=' + row.id}>PDF</a>
          {['sent', 'accepted', 'rejected'].map((s) => (
            <button
              key={s}
              onClick={() => run('quote_status', { id: row.id, status: s }).catch(() => {})}
            >
              Mark {s}
            </button>
          ))}
        </>
      )}
      {module === 'invoices' && (
        <>
          {row.status === 'draft' ? (
            <>
              <button onClick={() => setAction({ name: 'finalize', row })}>
                Review & finalize
              </button>
              <button onClick={() => setAction({ name: 'adjust', row })}>Adjust</button>
            </>
          ) : (
            <>
              <button onClick={() => setAction({ name: 'payment', row })}>Record payment</button>
              <button onClick={() => setAction({ name: 'credit', row })}>Issue credit note</button>
              <button onClick={() => run('cancel_link', { id: row.id }).catch(() => {})}>
                Cancel active payment link
              </button>
              <button onClick={() => run('link', { id: row.id }).catch(() => {})}>
                Payment link
              </button>
              <button onClick={() => run('share', { id: row.id }).catch(() => {})}>
                Prepare WhatsApp
              </button>
              <button
                onClick={async () => {
                  try {
                    const r = await api('/api/admin/actions', { action: 'share', id: row.id });
                    setEmail({
                      ...r.data,
                      invoice_id: row.id,
                      subject: 'Umiya Florist invoice UF-' + row.number,
                    });
                  } catch (e) {
                    setError(String(e));
                  }
                }}
              >
                Review email
              </button>
              <button onClick={() => run('revoke_share', { id: row.id }).catch(() => {})}>
                Revoke shared links
              </button>
            </>
          )}
          <a href={'/api/admin/pdf?id=' + row.id}>PDF</a>
        </>
      )}
      {module === 'marketing' && (
        <button
          onClick={async () => {
            setRecipients((await api('/api/admin/lookups?kind=consented')).data ?? []);
            setDetail(row);
          }}
        >
          Review opted-in recipients
        </button>
      )}
    </div>
  );
  return (
    <div className="admin-shell">
      <div
        ref={sidebarRef}
        role={mobile ? 'dialog' : 'complementary'}
        aria-modal={mobile ? true : undefined}
        aria-label="Studio navigation"
        className={mobile ? 'admin-sidebar open' : 'admin-sidebar'}
      >
        <Link
          href="/"
          className="admin-brand"
          aria-label="Umiya Florist — Flowers for every occasion — Home"
        >
          <span className="admin-brand-logo" aria-hidden="true" />
        </Link>
        <button
          className="sidebar-close"
          onClick={() => setMobile(false)}
          aria-label="Close navigation"
        >
          <X />
        </button>
        <div className="sidebar-label">WORKSPACE</div>
        <nav aria-label="Studio sections">
          {modules.map((m, i) => {
            if (
              ['catalog', 'social', 'marketing'].includes(m) ||
              (specs[m] && !can(profile.role, specs[m].permission)) ||
              (m === 'reports' && !can(profile.role, 'finance'))
            )
              return null;
            const Icon = icons[i] ?? Flower2;
            return (
              <Link
                key={m}
                href={'/admin/' + m}
                prefetch={false}
                onNavigate={(event) =>
                  navigate(event, '/admin/' + m, names[i] ?? specs[m]?.title ?? m)
                }
                className={m === module ? 'active' : ''}
                aria-current={m === module ? 'page' : undefined}
                onClick={() => setMobile(false)}
              >
                <Icon size={17} strokeWidth={1.5} />
                {names[i] ?? specs[m]?.title}
              </Link>
            );
          })}
        </nav>
        <div className="sidebar-bottom">
          <Link href="/" target="_blank">
            View website <ExternalLink size={13} />
          </Link>
          <button
            onClick={async () => {
              await api('/api/auth', { action: 'logout' });
              cache.clear();
              router.replace('/login');
              router.refresh();
            }}
          >
            <LogOut size={15} /> Sign out
          </button>
        </div>
      </div>
      {mobile && (
        <button
          className="admin-scrim"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <MobileDock
        label="Studio quick navigation"
        items={[
          ...dockModules.map((item) => ({
            id: item,
            label:
              (
                {
                  dashboard: 'Home',
                  cms: 'Content',
                  catalog: 'Catalog',
                  deliveries: 'Delivery',
                } as Record<string, string>
              )[item] ??
              specs[item]?.title ??
              item,
            href: '/admin/' + item,
            prefetch: false as const,
            onNavigate: (event: { preventDefault: () => void }) =>
              navigate(event, '/admin/' + item, specs[item]?.title ?? item),
            icon: icons[modules.findIndex((entry) => entry === item)] ?? Flower2,
            active: module === item && !mobile,
            onClick: () => setMobile(false),
          })),
          {
            id: 'more',
            label: 'More',
            icon: Menu,
            onClick: () => setMobile((open) => !open),
            expanded: mobile,
            active: mobile || !dockModules.includes(module),
          },
        ]}
      />
      <div className="admin-main">
        <header className="admin-header">
          <button
            className="admin-menu"
            aria-label="Open navigation"
            onClick={() => setMobile(true)}
          >
            <Menu size={20} />
          </button>
          <span>
            Workspace{' '}
            <span className="muted" aria-live="polite">
              /{' '}
              {navigating ? `Opening ${destination}…` : module === 'dashboard' ? 'Overview' : title}
            </span>
          </span>
          <div className="admin-user">
            <span className="live-dot" /> Studio workspace{' '}
            <span className="avatar">{profile.display_name?.[0] ?? 'U'}</span>
          </div>
        </header>
        <main className="admin-content">
          <div className="admin-heading">
            <div>
              <div className="admin-eyebrow">UMIYA FLORIST · BUSINESS WORKSPACE</div>
              <h1>{title}</h1>
              <p>
                {module === 'dashboard'
                  ? 'A little clarity for a beautifully busy day.'
                  : 'Manage your ' + (title ?? 'records').toLowerCase() + ', thoughtfully.'}
              </p>
            </div>
            <div className="toolbar">
              {module === 'dashboard' ? (
                <span className="today-label">
                  {new Intl.DateTimeFormat('en-IN', {
                    dateStyle: 'long',
                    timeZone: 'Asia/Kolkata',
                  }).format(new Date())}
                </span>
              ) : (
                <button className="admin-btn secondary" onClick={exportCsv}>
                  <Download size={15} /> Export current page
                </button>
              )}
              {spec && !spec.readonly && (
                <button className="admin-btn" onClick={() => setEdit({})}>
                  <Plus size={16} /> Add{' '}
                  {module === 'clients' ? 'client' : module === 'cms' ? 'section' : 'record'}
                </button>
              )}
              {module === 'settings' && rows[0] && (
                <button className="admin-btn" onClick={() => setEdit(rows[0])}>
                  Edit settings
                </button>
              )}
            </div>
          </div>
          {error && (
            <div role="alert" className="admin-alert">
              {error} <button onClick={load}>Retry</button>
            </div>
          )}
          {notice && (
            <div role="status" className="admin-notice">
              {notice}
              <button aria-label="Dismiss notification" onClick={() => setNotice('')}>
                <X size={15} />
              </button>
            </div>
          )}
          {module === 'dashboard' || module === 'reports' ? (
            <>
              <div className="metric-grid">
                {[
                  ['revenue_month', 'Invoiced this month'],
                  ['received_month', 'Payments this month'],
                  ['outstanding', 'Outstanding dues'],
                  ['active_clients', 'Active clients'],
                  ['active_subscriptions', 'Active subscriptions'],
                  ['today_deliveries', 'Today’s deliveries'],
                  ['pending_inquiries', 'New inquiries'],
                  ['low_stock', 'Low stock items'],
                ]
                  .filter(([k]) => overview[k] != null)
                  .map(([key, label], i) => (
                    <article className="metric-card" key={key}>
                      <span>
                        {label}
                        <span className="metric-icon">{i < 3 ? '₹' : '✳'}</span>
                      </span>
                      <strong>
                        {moneyFields.includes(key) ? inr(overview[key]) : overview[key]}
                      </strong>
                      <small>
                        {i < 2
                          ? 'Current calendar month · IST'
                          : i === 2
                            ? 'Finalized invoices less recorded payments'
                            : 'From your saved records'}
                      </small>
                    </article>
                  ))}
              </div>
              {can(profile.role, 'finance') && (
                <div className="admin-chart panel">
                  <div className="panel-heading">
                    <div>
                      <h2>Revenue & collections</h2>
                      <p>Invoiced revenue and received payments, shown separately.</p>
                    </div>
                    <span>LAST 6 MONTHS</span>
                  </div>
                  <div className="chart-legend">
                    <i /> Invoiced <i /> Collected
                  </div>
                  <div
                    className="chart-bars"
                    tabIndex={0}
                    role="region"
                    aria-label="Monthly revenue and collections chart"
                  >
                    {(overview.monthly_sales ?? []).map((m: Row) => {
                      const max = Math.max(
                        1,
                        ...(overview.monthly_sales ?? []).flatMap((x: Row) => [
                          x.invoiced,
                          x.collected,
                        ]),
                      );
                      return (
                        <div className="chart-month" key={m.month}>
                          <div className="bar-pair">
                            <div
                              style={{ height: Math.max(2, (m.invoiced / max) * 160) }}
                              title={'Invoiced ' + inr(m.invoiced)}
                            />
                            <div
                              style={{ height: Math.max(2, (m.collected / max) * 160) }}
                              title={'Collected ' + inr(m.collected)}
                            />
                          </div>
                          <span>{m.month}</span>
                          <small>{inr(m.invoiced)}</small>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
              <div className="dashboard-bottom">
                <div className="panel">
                  <div className="panel-heading">
                    <h2>Upcoming celebrations</h2>
                    {can(profile.role, 'operations') && (
                      <Link
                        prefetch={false}
                        onNavigate={(event) => navigate(event, '/admin/events', 'Events')}
                        href="/admin/events"
                      >
                        View events ↗
                      </Link>
                    )}
                  </div>
                  {(overview.upcoming_events ?? []).length ? (
                    (overview.upcoming_events ?? []).map((e: Row) => (
                      <div className="activity-row" key={e.id}>
                        <span className="event-day">
                          {e.event_date.slice(8)}
                          <small>
                            {new Date(e.event_date).toLocaleString('en', { month: 'short' })}
                          </small>
                        </span>
                        <div>
                          <strong>{e.name}</strong>
                          <small>{human(e.status)}</small>
                        </div>
                        <ArrowUpRight size={17} />
                      </div>
                    ))
                  ) : (
                    <div className="empty-state">
                      <CalendarDays size={30} />
                      <p>No upcoming events to show.</p>
                    </div>
                  )}
                </div>
                <div className="panel">
                  <div className="panel-heading">
                    <h2>Recent inquiries</h2>
                    {can(profile.role, 'crm') && (
                      <Link
                        prefetch={false}
                        onNavigate={(event) => navigate(event, '/admin/inquiries', 'Inquiries')}
                        href="/admin/inquiries"
                      >
                        View inquiries ↗
                      </Link>
                    )}
                  </div>
                  {overview.recent_inquiries?.length ? (
                    overview.recent_inquiries.map((q: Row) => (
                      <div key={q.id} className="activity-row">
                        <span className="avatar">{q.name[0]}</span>
                        <div>
                          <strong>{q.name}</strong>
                          <small>{q.type}</small>
                        </div>
                        <span className="badge">{q.status}</span>
                      </div>
                    ))
                  ) : (
                    <div className="empty-state">
                      <Inbox size={30} />
                      <p>Your next conversation starts here.</p>
                    </div>
                  )}
                </div>
              </div>
              <div className="quick-actions panel">
                <h2>A good place to start</h2>
                {[
                  ['crm', 'clients', 'Add client'],
                  ['operations', 'events', 'Create event'],
                  ['finance', 'invoices', 'Review invoices'],
                  ['content', 'cms', 'Edit website'],
                ]
                  .filter(([p]) => can(profile.role, p))
                  .map(([, path, label]) => (
                    <Link
                      key={path}
                      prefetch={false}
                      onNavigate={(event) =>
                        navigate(event, '/admin/' + path, specs[path]?.title ?? path)
                      }
                      href={'/admin/' + path}
                    >
                      {label}
                      <ArrowUpRight size={16} />
                    </Link>
                  ))}
              </div>
            </>
          ) : (
            <>
              <div className="table-toolbar">
                {[
                  'clients',
                  'inquiries',
                  'events',
                  'catalog',
                  'inventory',
                  'marketing',
                  'quotations',
                ].includes(module) && (
                  <label className="search-box">
                    <Search size={16} />
                    <FormInput
                      aria-label="Search records"
                      placeholder={'Search ' + title?.toLowerCase() + '…'}
                      value={search}
                      onChange={(e) => {
                        setPage(0);
                        setSearch(e.target.value);
                      }}
                    />
                  </label>
                )}
                {module === 'invoices' && invoiceId && (
                  <Link href="/admin/invoices" className="admin-btn secondary">
                    View all invoices
                  </Link>
                )}
                <span>{count} records</span>
                <div className="toolbar">
                  {module === 'deliveries' && (
                    <button className="admin-btn" onClick={() => setAction({ name: 'schedule' })}>
                      Generate delivery schedule
                    </button>
                  )}
                  {module === 'invoices' && (
                    <>
                      <button
                        className="admin-btn secondary"
                        onClick={() => setAction({ name: 'invoice' })}
                      >
                        Create invoice
                      </button>
                      <button className="admin-btn" onClick={() => setAction({ name: 'monthly' })}>
                        Generate monthly drafts
                      </button>
                    </>
                  )}
                  {module === 'services' && (
                    <button
                      className="admin-btn secondary"
                      aria-pressed={showDeletedPhotos}
                      onClick={() => {
                        setPage(0);
                        setShowDeletedPhotos(!showDeletedPhotos);
                      }}
                    >
                      {showDeletedPhotos ? 'Show active photos' : 'Show deleted photos'}
                    </button>
                  )}
                  {module === 'services' && (
                    <button className="admin-btn secondary" onClick={() => setGalleryUpload(true)}>
                      <ImageIcon size={16} /> Manage occasion photos
                    </button>
                  )}
                  {module === 'media' && (
                    <button className="admin-btn" onClick={() => setAction({ name: 'upload' })}>
                      Upload public image
                    </button>
                  )}
                </div>
              </div>
              {module === 'settings' && (
                <>
                  <ConfigurationStatus />
                  <LaunchReadiness />
                </>
              )}
              {module === 'inquiries' && can(profile.role, 'owner') && <InquiryAlertPanel />}
              {module === 'events' && <EventCalendar onOpen={(row) => showDetail(row)} />}
              {module === 'staff' && (
                <button
                  className="admin-btn staff-invite-button"
                  onClick={() => setAction({ name: 'invite' })}
                >
                  Invite staff by email
                </button>
              )}
              {module === 'staff' && (
                <div className="admin-info">
                  Accounts are invitation-only. Invite users through Supabase Auth, then assign
                  profiles using the documented owner procedure. No public registration is enabled.
                </div>
              )}
              {module === 'marketing' && (
                <div className="admin-info">
                  Prepare campaigns for customers with recorded consent. Opening WhatsApp does not
                  mean a message was sent. No bulk sending is enabled.
                </div>
              )}
              {module === 'cms' && (
                <div className="cms-guidance">
                  <a className="admin-btn secondary" href="/admin/preview" target="_blank">
                    Preview unpublished website ↗
                  </a>
                  <div className="admin-info">
                    Edits are saved as drafts. Review the draft details, then explicitly publish.
                    Only published snapshots appear on the website.
                  </div>
                </div>
              )}
              <div className="data-panel">
                {busy ? (
                  <div className="empty-state" aria-busy="true">
                    Loading your records…
                  </div>
                ) : !rows.length ? (
                  <div className="empty-state">
                    <Flower2 size={40} strokeWidth={1} />
                    <h2>A fresh start.</h2>
                    <p>
                      {error
                        ? 'Records could not be loaded.'
                        : 'No records here yet. Your saved business data will appear here.'}
                    </p>
                  </div>
                ) : (
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          {spec.columns.map((k) => (
                            <th key={k} scope="col">
                              {module === 'services' && k === 'image_url'
                                ? 'Gallery photo'
                                : module === 'services' && k === 'name'
                                  ? 'Occasion'
                                  : human(k)}
                            </th>
                          ))}
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((r) => (
                          <tr key={r.id}>
                            {spec.columns.map((k) => (
                              <td key={k}>
                                {module === 'services' &&
                                k === 'image_url' &&
                                typeof r[k] === 'string' &&
                                approvedImageUrl(r[k]) ? (
                                  <Image
                                    className="studio-service-thumbnail"
                                    src={r[k]}
                                    width={72}
                                    height={64}
                                    sizes="72px"
                                    alt={r.name + ' gallery photo'}
                                  />
                                ) : k === 'status' ? (
                                  <span className={'badge ' + r[k]}>{human(r[k])}</span>
                                ) : k === 'customer_id' ? (
                                  (customers.find((c) => c.id === r[k])?.name ?? value(k, r[k]))
                                ) : (
                                  <span className="cell-value">{value(k, r[k])}</span>
                                )}
                              </td>
                            ))}
                            <td>{buttons(r)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
              <div className="pagination">
                <span>Page {page + 1} · 25 per page</span>
                <button
                  disabled={page === 0}
                  onClick={() => setPage(page - 1)}
                  aria-label="Previous page"
                >
                  <ChevronLeft size={18} />
                </button>
                <button
                  disabled={(page + 1) * 25 >= count}
                  onClick={() => setPage(page + 1)}
                  aria-label="Next page"
                >
                  <ChevronRight size={18} />
                </button>
              </div>
            </>
          )}
        </main>
        <footer className="admin-footer">
          Thoughtfully organised. Beautifully in bloom.<span>UMIYA STUDIO</span>
        </footer>
      </div>
      {galleryUpload && (
        <Dialog title="Manage occasion photos" onClose={() => setGalleryUpload(false)}>
          <StudioOccasionGallery
            onSave={async (data) => {
              await api('/api/admin/occasion-gallery', data);
              setNotice(
                data.placement === 'cover'
                  ? data.status === 'published'
                    ? 'Main section image updated for ' + data.occasion + '.'
                    : 'Main section image saved as a draft for ' + data.occasion + '.'
                  : data.status === 'published'
                    ? 'Gallery photos published for ' + data.occasion + '.'
                    : 'Gallery photos saved as drafts for ' + data.occasion + '.',
              );
            }}
            onDone={() => {
              setGalleryUpload(false);
              void load();
            }}
          />
        </Dialog>
      )}
      {edit && module === 'quotations' && (
        <QuotationDialog
          row={edit}
          customers={customers}
          onClose={() => setEdit(null)}
          onSave={async (data) => {
            await run('save_quote', data);
            setEdit(null);
          }}
        />
      )}
      {edit && module !== 'quotations' && (
        <FormDialog
          title={edit.id ? 'Edit ' + title : 'Add ' + title}
          fields={spec.fields}
          description={
            module === 'testimonials'
              ? 'Publish only genuine customer words with explicit publication permission. Manual means collected directly. Google means entered manually from a genuine review with permission and a public source link; no reviews are imported. Open any Google sharing link first and confirm it leads to the correct Umiya Florist review or profile. Leave rating or date blank when unknown. Display order: lowest first.'
              : undefined
          }
          preserveEmptyNested={module === 'settings'}
          initial={
            module === 'testimonials'
              ? { review_source: 'manual', sort_order: 0, status: 'draft', ...edit }
              : edit
          }
          customers={customers}
          onClose={() => setEdit(null)}
          onSave={async (values) => {
            await api('/api/admin/' + module, { ...(edit.id ? { id: edit.id } : {}), ...values });
            setEdit(null);
            setNotice('Your changes have been saved.');
            load();
          }}
        />
      )}
      {action?.name === 'invoice_from_quote' && action.row && (
        <QuoteInvoiceDialog
          row={action.row}
          clientName={
            customers.find((c) => c.id === action.row?.customer_id)?.name ??
            action.row.snapshot?.customer?.name ??
            'Selected client'
          }
          onClose={() => setAction(null)}
          onCreate={async () => {
            const response = await api('/api/admin/actions', {
              action: 'invoice_from_quote',
              id: action.row!.id,
            });
            cache.clear();
            return response.data;
          }}
        />
      )}
      {action && action.name !== 'invoice_from_quote' && (
        <ActionDialog
          action={action.name}
          row={action.row}
          customers={customers}
          canSelectInvoiceEvents={can(profile.role, 'operations') && can(profile.role, 'finance')}
          onClose={() => setAction(null)}
          onSubmit={async (values) => {
            if (action.name === 'delete_decoration_photo') {
              await api('/api/admin/decoration-photo', { id: action.row!.id, action: 'remove' });
              setNotice(
                'Photo deleted from the gallery. You can restore it from Show deleted photos.',
              );
              setAction(null);
              await load();
              return;
            }
            if (action.name === 'invite') {
              const r = await api('/api/admin/invite', values);
              setNotice(r.message);
              setAction(null);
              load();
              return;
            }
            if (action.name === 'attachment') {
              setNotice('Private attachment saved.');
              setAction(null);
              load();
              return;
            }
            if (action.name === 'upload') {
              setNotice(values.url);
              setAction(null);
              load();
              return;
            }
            await run(action.name, { ...(action.row ? { id: action.row.id } : {}), ...values });
            setAction(null);
          }}
        />
      )}
      {detail && (
        <Dialog
          title={detail.name ?? title ?? 'Record'}
          onClose={() => {
            setDetail(null);
            setRecipients([]);
          }}
        >
          <div className="record-detail">
            {Object.entries(detail).map(([k, v]) => (
              <div key={k}>
                <strong>{human(k)}</strong>
                <pre>{typeof v === 'object' ? JSON.stringify(v, null, 2) : value(k, v)}</pre>
              </div>
            ))}
            {ledger.length > 0 && (
              <>
                <h3>History</h3>
                <pre>{JSON.stringify(ledger, null, 2)}</pre>
                {module === 'events' && (
                  <p>
                    Estimated contribution:{' '}
                    {inr(detail.agreed_amount - ledger.reduce((n, x) => n + x.amount, 0))}. Based on
                    agreed revenue less recorded direct expenses; cash collection is separate.
                  </p>
                )}
              </>
            )}
            {attachments.map((f) => (
              <div className="activity-row" key={f.id}>
                <span>{f.name}</span>
                <a href={'/api/admin/attachments?id=' + f.id}>Download private file ↗</a>
              </div>
            ))}
            {tasks.map((t) => (
              <div className="activity-row" key={t.id}>
                <span>
                  {t.name} · {t.due_date} · {t.status}
                </span>
                {t.status === 'pending' && (
                  <button
                    className="admin-btn secondary"
                    onClick={() =>
                      run('task_done', { id: t.id })
                        .then(() => showDetail(detail))
                        .catch(() => {})
                    }
                  >
                    Mark done
                  </button>
                )}
              </div>
            ))}
            {Object.entries(history).map(([key, data]) => (
              <div key={key}>
                <strong>{human(key)}</strong>
                <pre>{JSON.stringify(data, null, 2)}</pre>
              </div>
            ))}
            {recipients.map((c) => (
              <div className="activity-row" key={c.id}>
                <strong>{c.name}</strong>
                <a
                  href={
                    'https://wa.me/' +
                    String(c.whatsapp || c.phone).replace(/\D/g, '') +
                    '?text=' +
                    encodeURIComponent(detail.message)
                  }
                  target="_blank"
                  rel="noreferrer"
                >
                  Open individual WhatsApp ↗
                </a>
              </div>
            ))}
          </div>
        </Dialog>
      )}
      {email && (
        <FormDialog
          title="Review transactional invoice email"
          fields={[
            {
              key: 'to',
              label: 'Customer email (must match client record)',
              type: 'email',
              required: true,
            },
            { key: 'subject', label: 'Subject', required: true },
            { key: 'message', label: 'Message', type: 'textarea', required: true },
          ]}
          initial={email}
          customers={[]}
          onClose={() => setEmail(null)}
          onSave={async (values) => {
            const r = await api('/api/admin/email', {
              ...values,
              invoice_id: email.invoice_id,
              key: email.key ?? crypto.randomUUID(),
            });
            setNotice(r.message);
            setEmail(null);
          }}
        />
      )}
      {share && (
        <Dialog title="Review your WhatsApp message" onClose={() => setShare(null)}>
          <p className="admin-info">
            This link expires in 7 days. Download the PDF to attach it manually. Opening WhatsApp
            does not confirm sending.
          </p>
          <textarea
            className="share-message"
            value={share.message}
            onChange={(e) => setShare({ ...share, message: e.target.value })}
            rows={12}
          />
          <a
            className="admin-btn"
            target="_blank"
            rel="noreferrer"
            href={share.whatsapp.split('?')[0] + '?text=' + encodeURIComponent(share.message)}
            onClick={() =>
              run('share_status', { id: share.share_id, status: 'whatsapp_opened' }).catch(() => {})
            }
          >
            Open WhatsApp ↗
          </a>
          <a className="admin-btn secondary" href={share.invoiceUrl} target="_blank">
            Download PDF
          </a>
          <button
            className="admin-btn secondary"
            onClick={() =>
              run('share_status', { id: share.share_id, status: 'manually_sent' })
                .then(() => setShare(null))
                .catch(() => {})
            }
          >
            I have sent this message
          </button>
        </Dialog>
      )}
    </div>
  );
}
function Dialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} className="admin-dialog" aria-labelledby={titleId} onClose={onClose}>
      <header>
        <h2 id={titleId}>{title}</h2>
        <button aria-label="Close dialog" onClick={() => ref.current?.close()}>
          <X size={20} />
        </button>
      </header>
      {children}
    </dialog>
  );
}
function QuoteInvoiceDialog({
  row,
  clientName,
  onClose,
  onCreate,
}: {
  row: Row;
  clientName: string;
  onClose: () => void;
  onCreate: () => Promise<Row>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [invoice, setInvoice] = useState<Row | null>(null);
  const submitting = useRef(false);
  const items: Row[] = Array.isArray(row.snapshot?.items) ? row.snapshot.items : [];
  return (
    <Dialog title="Create invoice from quotation" onClose={onClose}>
      {invoice ? (
        <>
          <p className="admin-notice" role="status">
            {invoice.created ? 'Draft invoice created.' : 'This quotation already has an invoice.'}
          </p>
          <div className="quote-invoice-summary">
            <p>
              Invoice #{invoice.number} · {human(String(invoice.status))}
            </p>
            <p>Subtotal: {inr(Number(invoice.subtotal ?? invoice.total))}</p>
            <p>Tax: {inr(Number(invoice.tax_amount ?? 0))}</p>
            <strong>Total: {inr(Number(invoice.total))}</strong>
            <p>Due: {invoice.due_date}</p>
          </div>
          {invoice.status === 'draft' && (
            <p className="admin-info">Review and finalize the draft in Invoices when ready.</p>
          )}
          <Link
            className="admin-btn"
            href={'/admin/invoices?invoice=' + encodeURIComponent(invoice.id)}
          >
            Open invoice <ArrowUpRight size={16} aria-hidden="true" />
          </Link>
        </>
      ) : (
        <>
          <div className="quote-invoice-summary">
            <h3>{row.name}</h3>
            <p>
              {clientName} · Quotation #{row.number}
            </p>
            <ul className="quote-invoice-items" aria-label="Quotation line items">
              {items.map((item, index) => (
                <li key={index}>
                  <strong>{String(item.description ?? '')}</strong>
                  <span>
                    {String(item.quantity)} × {inr(Number(item.unit_price))}
                  </span>
                  <span>
                    {inr(Number(item.amount ?? Number(item.quantity) * Number(item.unit_price)))}
                  </span>
                </li>
              ))}
            </ul>
            <strong>Quotation subtotal: {inr(Number(row.total))}</strong>
          </div>
          <p className="admin-info">
            Copy the accepted quotation and its booked event into a draft invoice. Tax and due date
            follow your billing settings. No payment request or notification is sent.
          </p>
          {error && (
            <p className="admin-alert" role="alert">
              {error}
            </p>
          )}
          <div className="toolbar">
            <button className="admin-btn secondary" disabled={busy} onClick={onClose}>
              Cancel
            </button>
            <button
              className="admin-btn"
              disabled={busy}
              onClick={async () => {
                if (submitting.current) return;
                submitting.current = true;
                setBusy(true);
                setError('');
                try {
                  setInvoice(await onCreate());
                } catch (e) {
                  setError(
                    e instanceof Error ? e.message : 'Could not create invoice. Please retry.',
                  );
                } finally {
                  submitting.current = false;
                  setBusy(false);
                }
              }}
            >
              {busy ? 'Preparing invoice…' : 'Create draft invoice'}
            </button>
          </div>
        </>
      )}
    </Dialog>
  );
}
function FormDialog({
  description,
  title,
  fields,
  initial,
  customers,
  onClose,
  onSave,
  preserveEmptyNested = false,
}: {
  title: string;
  description?: string;
  fields: Field[];
  preserveEmptyNested?: boolean;
  initial: Row;
  customers: Row[];
  onClose: () => void;
  onSave: (values: Row) => Promise<void>;
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const [pendingImages, setPendingImages] = useState<Record<string, boolean>>({});
  const [selectedCustomer, setSelectedCustomer] = useState(String(initial.customer_id ?? ''));
  const imageBusy = Object.values(pendingImages).some(Boolean);
  const errorId = useId();
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (imageBusy) {
      setError('Please wait for the photo upload to finish.');
      return;
    }
    const form = e.currentTarget;
    if (form.querySelector('select[name="event_id"][aria-busy="true"]')) {
      setError('Please wait for the client’s events to load.');
      return;
    }
    setBusy(true);
    setError('');
    const flat = Object.fromEntries(new FormData(form)),
      data: Row = {};
    const missingImage = fields.find(
      (field) => field.type === 'image' && field.required && !flat[field.key],
    );
    if (missingImage) {
      setError('Please choose a photo for ' + missingImage.label.toLowerCase() + '.');
      setBusy(false);
      const input = form.elements.namedItem(missingImage.key);
      const trigger =
        input instanceof HTMLElement
          ? input
              .closest('.studio-image-field')
              ?.querySelector<HTMLButtonElement>('[data-image-trigger]')
          : null;
      trigger?.focus();
      return;
    }
    try {
      for (const f of fields) if (f.type === 'checkbox') flat[f.key] = flat[f.key] ? 'true' : '';
      for (const [k, v] of Object.entries(flat)) {
        const definition = fields.find((f) => f.key === k);
        const checkbox = definition?.type === 'checkbox';
        let value: string | File | number | boolean = checkbox ? v === 'true' : v;
        if (definition?.type === 'money' && (v !== '' || definition.required)) {
          try {
            value = rupeesToPaise(
              String(v),
              definition.min ?? 0,
              definition.max ?? MAX_STUDIO_PAISE,
            );
          } catch (error) {
            throw Object.assign(
              new Error(error instanceof Error ? error.message : 'Invalid amount'),
              {
                field: k,
              },
            );
          }
        }
        if (k.includes('.')) {
          const [a, b] = k.split('.');
          data[a] ??= {};
          if (preserveEmptyNested || checkbox || v !== '') data[a][b] = value;
        } else data[k] = value;
      }
      await onSave(data);
    } catch (e) {
      if (e instanceof Error && 'field' in e && typeof e.field === 'string') {
        const input = form.elements.namedItem(e.field);
        const field =
          input instanceof HTMLElement && input.closest('.studio-image-field')
            ? input
                .closest('.studio-image-field')
                ?.querySelector<HTMLElement>('[data-image-trigger]')
            : input;
        if (field instanceof HTMLElement) {
          field.setAttribute('aria-invalid', 'true');
          field.setAttribute('aria-describedby', errorId);
          field.focus();
        }
      }
      setError(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog title={title} onClose={onClose}>
      <form
        className="admin-form"
        onSubmit={submit}
        onInput={(event) => {
          const field = event.target as HTMLElement;
          field.removeAttribute('aria-invalid');
          field.removeAttribute('aria-describedby');
        }}
      >
        {description && <p className="admin-form-guidance">{description}</p>}
        {fields.map((f) => {
          const val = f.key.split('.').reduce<any>((v, k) => v?.[k], initial) ?? '';
          if (f.type === 'invoice_event')
            return (
              <InvoiceEventField key={f.key + selectedCustomer} customerId={selectedCustomer} />
            );
          if (f.type === 'image')
            return (
              <StudioImageField
                key={f.key}
                name={f.key}
                label={f.label}
                initialValue={String(val)}
                required={f.required}
                onBusyChange={(uploading) =>
                  setPendingImages((current) => ({ ...current, [f.key]: uploading }))
                }
              />
            );
          return (
            <label key={f.key}>
              {f.label}
              {f.type === 'checkbox' ? (
                <FormInput name={f.key} type="checkbox" defaultChecked={!!val} value="true" />
              ) : f.type === 'select' || f.type === 'customer' ? (
                <select
                  name={f.key}
                  defaultValue={f.type === 'customer' ? undefined : val}
                  value={f.type === 'customer' ? selectedCustomer : undefined}
                  onChange={
                    f.type === 'customer' ? (e) => setSelectedCustomer(e.target.value) : undefined
                  }
                  required={f.required}
                >
                  <option value="">Select…</option>
                  {f.type === 'customer'
                    ? customers.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}
                        </option>
                      ))
                    : f.options?.map((o) => (
                        <option key={o} value={o}>
                          {human(o)}
                        </option>
                      ))}
                </select>
              ) : f.type === 'textarea' ? (
                <textarea name={f.key} defaultValue={val} required={f.required} rows={3} />
              ) : f.type === 'money' ? (
                <FormInput
                  name={f.key}
                  type="number"
                  inputMode="decimal"
                  placeholder="0.00"
                  defaultValue={paiseToRupeesInput(val)}
                  required={f.required}
                  step={0.01}
                  min={(f.min ?? 0) / 100}
                  max={(f.max ?? MAX_STUDIO_PAISE) / 100}
                />
              ) : (
                <FormInput
                  name={f.key}
                  defaultValue={val}
                  required={f.required}
                  type={f.type ?? 'text'}
                  step={f.type === 'number' ? (f.step ?? 1) : undefined}
                  min={f.type === 'number' ? (f.min ?? 0) : undefined}
                  max={f.type === 'number' ? (f.max ?? 1e12) : undefined}
                  pattern={
                    f.type === 'tel'
                      ? f.key === 'private.inquiry_alert_phone'
                        ? String.raw`\+[1-9][0-9]{7,14}`
                        : String.raw`\+?[1-9][0-9]{9,14}`
                      : undefined
                  }
                  maxLength={f.type === 'tel' ? 16 : undefined}
                />
              )}
            </label>
          );
        })}
        {error && (
          <p id={errorId} role="alert" className="admin-alert">
            {error}
          </p>
        )}
        <button className="admin-btn" disabled={busy || imageBusy}>
          {imageBusy ? 'Uploading photo…' : busy ? 'Saving…' : 'Save changes'}
          <Check size={16} />
        </button>
      </form>
    </Dialog>
  );
}
function InvoiceEventField({ customerId }: { customerId: string }) {
  const [events, setEvents] = useState<{ id: string; name: string; event_date: string | null }[]>(
    [],
  );
  const [state, setState] = useState<'idle' | 'loading' | 'ready' | 'error'>(
    customerId ? 'loading' : 'idle',
  );
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!customerId) return;
    const controller = new AbortController();
    api(
      '/api/admin/lookups?kind=invoice_events&id=' + encodeURIComponent(customerId),
      undefined,
      controller.signal,
    )
      .then((result) => {
        if (controller.signal.aborted) return;
        setEvents(result.data ?? []);
        setState('ready');
      })
      .catch(() => {
        if (!controller.signal.aborted) setState('error');
      });
    return () => controller.abort();
  }, [customerId, attempt]);
  return (
    <div>
      <label>
        Event (optional)
        <select
          name="event_id"
          defaultValue=""
          disabled={state !== 'ready'}
          aria-busy={state === 'loading'}
        >
          <option value="">
            {state === 'idle'
              ? 'Choose a client first'
              : state === 'loading'
                ? 'Loading events…'
                : state === 'error'
                  ? 'Events unavailable'
                  : events.length
                    ? 'No event / standalone invoice'
                    : 'No events for this client'}
          </option>
          {events.map((event) => (
            <option key={event.id} value={event.id}>
              {event.name}
              {event.event_date ? ' · ' + event.event_date.split('-').reverse().join('/') : ''}
            </option>
          ))}
        </select>
      </label>
      {state === 'error' && (
        <div role="alert">
          Could not load events. Retry or leave this invoice unlinked.
          <button
            type="button"
            className="admin-btn secondary"
            onClick={() => {
              setState('loading');
              setAttempt((n) => n + 1);
            }}
          >
            Retry events
          </button>
        </div>
      )}
    </div>
  );
}
function ActionDialog({
  action,
  row,
  customers,
  canSelectInvoiceEvents,
  onClose,
  onSubmit,
}: {
  action: string;
  row?: Row;
  customers: Row[];
  canSelectInvoiceEvents: boolean;
  onClose: () => void;
  onSubmit: (v: Row) => Promise<void>;
}) {
  const key = useRef(crypto.randomUUID());
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());
  const definitions: Record<string, Field[]> = {
    schedule: [{ key: 'date', label: 'Delivery date', type: 'date', required: true }],
    monthly: [
      {
        key: 'month',
        label: 'Billing month (choose any day in the month)',
        type: 'date',
        required: true,
      },
    ],
    pause: [
      { key: 'start', label: 'Pause from', type: 'date', required: true },
      { key: 'end', label: 'Pause through', type: 'date', required: true },
    ],
    payment: [
      { key: 'amount', label: 'Amount received (₹)', type: 'money', required: true },
      {
        key: 'method',
        label: 'Payment method',
        type: 'select',
        options: ['cash', 'bank', 'upi'],
        required: true,
      },
      { key: 'reference', label: 'Receipt / transaction reference', required: true },
    ],
    stock: [
      {
        key: 'quantity',
        label: 'Quantity (+ received / - used)',
        type: 'number',
        required: true,
        min: -1e6,
        max: 1e6,
        step: 'any',
      },
      {
        key: 'reason',
        label: 'Reason',
        type: 'select',
        options: ['purchase', 'received', 'used', 'waste', 'adjustment'],
        required: true,
      },
      { key: 'notes', label: 'Notes', type: 'textarea' },
    ],
    invoice: [
      { key: 'customer_id', label: 'Client', type: 'customer', required: true },
      canSelectInvoiceEvents
        ? { key: 'event_id', label: 'Event (optional)', type: 'invoice_event' }
        : { key: 'event_id', label: 'Event reference (optional)' },
      { key: 'description', label: 'Item / service description', type: 'textarea', required: true },
      { key: 'amount', label: 'Amount (₹)', type: 'money', required: true },
    ],
    adjust: [
      { key: 'description', label: 'Reason for adjustment', required: true },
      {
        key: 'amount',
        label: 'Adjustment (₹; + charge / - discount)',
        type: 'money',
        min: -1e12,
        required: true,
      },
    ],
    expense: [
      { key: 'name', label: 'Expense', required: true },
      {
        key: 'category',
        label: 'Category',
        type: 'select',
        options: ['Fresh flowers', 'Labour', 'Transportation', 'Equipment', 'Other'],
        required: true,
      },
      { key: 'amount', label: 'Amount (₹)', type: 'money', required: true },
    ],
    credit: [
      { key: 'amount', label: 'Credit (₹)', type: 'money', required: true },
      { key: 'reason', label: 'Credit reason', type: 'textarea', required: true },
    ],
    invite: [
      { key: 'name', label: 'Staff display name', required: true },
      { key: 'email', label: 'Email (invitation will be sent)', type: 'email', required: true },
      {
        key: 'role',
        label: 'Role',
        type: 'select',
        options: ['admin', 'manager', 'accountant', 'editor'],
        required: true,
      },
    ],
    task: [
      { key: 'name', label: 'Task', required: true },
      { key: 'date', label: 'Due date', type: 'date', required: true },
    ],
    address: [
      { key: 'label', label: 'Address label', required: true },
      { key: 'address', label: 'Address', type: 'textarea', required: true },
    ],
    followup: [
      { key: 'name', label: 'Follow-up note', required: true },
      { key: 'date', label: 'Follow-up date', type: 'date', required: true },
    ],
    subscription_item: [
      { key: 'name', label: 'Flower item', required: true },
      { key: 'quantity', label: 'Quantity', type: 'number', required: true, min: 1, max: 10000 },
      { key: 'amount', label: 'Unit price (₹)', type: 'money', required: true },
    ],
    price: [
      { key: 'date', label: 'Effective date', type: 'date', required: true },
      { key: 'amount', label: 'Daily price (₹)', type: 'money', required: true },
      { key: 'reason', label: 'Reason', required: true },
    ],
    consent: [
      { key: 'source', label: 'Consent evidence/source (or opt-out request)', required: true },
      { key: 'consent', label: 'Customer opted in', type: 'checkbox' },
    ],
    booking: [
      { key: 'date', label: 'Event date', type: 'date', required: true },
      { key: 'venue', label: 'Venue', required: true },
    ],
    finalize: [],
  };
  if (action === 'delete_decoration_photo')
    return <DeleteDecorationPhotoDialog row={row!} onClose={onClose} onSubmit={onSubmit} />;
  if (
    [
      'delete_section',
      'delete_inquiry',
      'delete_faq',
      'delete_portfolio',
      'delete_testimonial',
    ].includes(action)
  )
    return (
      <DeleteSectionDialog
        row={row!}
        inquiry={action === 'delete_inquiry'}
        faq={action === 'delete_faq'}
        portfolio={action === 'delete_portfolio'}
        testimonial={action === 'delete_testimonial'}
        onClose={onClose}
        onSubmit={onSubmit}
      />
    );
  if (action === 'attachment')
    return <UploadDialog eventId={row?.id} onClose={onClose} onSubmit={onSubmit} />;
  if (action === 'upload') return <UploadDialog onClose={onClose} onSubmit={onSubmit} />;
  return (
    <FormDialog
      title={
        action === 'finalize'
          ? `Finalize UF-${row?.number} · ${inr(row?.total ?? 0)}?`
          : human(action)
      }
      fields={definitions[action] ?? []}
      initial={{ date: today, month: today, reference: '', notes: '' }}
      customers={customers}
      onClose={onClose}
      onSave={(v) =>
        onSubmit({
          ...v,
          key: key.current,
          ...(action === 'invoice' ? { event_id: v.event_id || '' } : {}),
        })
      }
    />
  );
}
function DeleteDecorationPhotoDialog({
  row,
  onClose,
  onSubmit,
}: {
  row: Row;
  onClose: () => void;
  onSubmit: (values: Row) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submitting = useRef(false);
  return (
    <Dialog title={'Delete photo from ' + row.name + '?'} onClose={onClose}>
      {typeof row.image_url === 'string' && approvedImageUrl(row.image_url) && (
        <Image
          className="decoration-delete-preview"
          src={row.image_url}
          width={560}
          height={320}
          alt={row.name + ' photo to delete'}
          sizes="(max-width:600px) 90vw, 560px"
        />
      )}
      <p className="admin-info">
        This removes the photo from this occasion’s gallery. The image stays in your Media library,
        and the main section image stays the same. You can restore the gallery photo from Show
        deleted photos.
      </p>
      {error && (
        <p className="admin-alert" role="alert">
          {error}
        </p>
      )}
      <div className="toolbar">
        <button className="admin-btn secondary" disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          className="admin-btn danger"
          disabled={busy}
          onClick={async () => {
            if (submitting.current) return;
            submitting.current = true;
            setBusy(true);
            setError('');
            try {
              await onSubmit({});
            } catch (reason) {
              setError(reason instanceof Error ? reason.message : 'Could not delete this photo.');
            } finally {
              submitting.current = false;
              setBusy(false);
            }
          }}
        >
          {busy ? 'Deleting…' : 'Delete photo'}
        </button>
      </div>
    </Dialog>
  );
}
function DeleteSectionDialog({
  row,
  inquiry = false,
  faq = false,
  portfolio = false,
  testimonial = false,
  onClose,
  onSubmit,
}: {
  row: Row;
  inquiry?: boolean;
  faq?: boolean;
  portfolio?: boolean;
  testimonial?: boolean;
  onClose: () => void;
  onSubmit: (v: Row) => Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <Dialog
      title={
        testimonial
          ? `Delete testimonial from “${row.display_name}”?`
          : portfolio
            ? `Delete project “${row.name}”?`
            : faq
              ? `Delete FAQ “${row.name}”?`
              : inquiry
                ? `Delete inquiry from “${row.name}”?`
                : `Delete section “${row.key}”?`
      }
      onClose={onClose}
    >
      <p className="admin-info">
        {testimonial
          ? 'This permanently deletes this customer review from Studio and the website. This cannot be undone.'
          : portfolio
            ? 'This permanently deletes this portfolio project. Photos stored in the Media library and occasion galleries are kept. This cannot be undone.'
            : faq
              ? 'This permanently deletes this question and answer from Studio and the website. This cannot be undone.'
              : inquiry
                ? 'This permanently deletes this inquiry and its saved alert records. Linked clients stay in Studio. This cannot be undone.'
                : 'This permanently deletes this section’s saved draft, published content, and revision history. The website will use its default content where available. This cannot be undone.'}
      </p>
      {error && (
        <p className="admin-alert" role="alert">
          {error}
        </p>
      )}
      <div className="toolbar">
        <button className="admin-btn secondary" disabled={busy} onClick={onClose}>
          Cancel
        </button>
        <button
          className="admin-btn danger"
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            setError('');
            try {
              await onSubmit({});
            } catch (e) {
              setError(
                e instanceof Error
                  ? e.message
                  : inquiry
                    ? 'Could not delete the inquiry.'
                    : 'Could not delete the section.',
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          {busy
            ? 'Deleting…'
            : testimonial
              ? 'Delete testimonial'
              : portfolio
                ? 'Delete project'
                : faq
                  ? 'Delete FAQ'
                  : inquiry
                    ? 'Delete inquiry'
                    : 'Delete section'}
        </button>
      </div>
    </Dialog>
  );
}
function UploadDialog({
  onClose,
  onSubmit,
  eventId,
}: {
  onClose: () => void;
  onSubmit: (v: Row) => Promise<void>;
  eventId?: string;
}) {
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  return (
    <Dialog
      title={eventId ? 'Upload a private event attachment' : 'Upload promotional photography'}
      onClose={onClose}
    >
      <p className="admin-info">
        {eventId
          ? 'Files stay private and require a short-lived authorized link. JPEG, PNG, WebP or PDF · maximum 10 MB.'
          : 'These images are public. Upload only approved marketing imagery. JPEG, PNG, WebP · maximum 10 MB.'}
      </p>
      <form
        className="admin-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const data = new FormData(e.currentTarget);
            if (eventId) data.set('event_id', eventId);
            const res = await fetch(eventId ? '/api/admin/attachments' : '/api/admin/media', {
              method: 'POST',
              body: data,
            });
            const json = await res.json();
            if (!res.ok) throw new Error(json.error);
            await onSubmit(json);
          } catch (e) {
            setError(String(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Image
          <FormInput
            name="file"
            type="file"
            accept={
              eventId
                ? 'image/jpeg,image/png,image/webp,application/pdf'
                : 'image/jpeg,image/png,image/webp'
            }
            required
          />
        </label>
        {!eventId && (
          <label>
            Image description / alt text
            <FormInput name="alt" required maxLength={500} />
          </label>
        )}
        <button className="admin-btn" disabled={busy}>
          {busy ? 'Uploading…' : 'Upload image'}
        </button>
        <p role="alert">{error}</p>
      </form>
    </Dialog>
  );
}

function QuotationDialog({
  row,
  customers,
  onClose,
  onSave,
}: {
  row: Row;
  customers: Row[];
  onClose: () => void;
  onSave: (data: Row) => Promise<void>;
}) {
  const [items, setItems] = useState<Row[]>(() =>
      (row.snapshot?.items ?? [{ description: '', quantity: 1, unit_price: 0 }]).map(
        (item: Row) => ({
          ...item,
          unit_price: paiseToRupeesInput(item.unit_price),
        }),
      ),
    ),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const parsedItems = () =>
    items.map((item) => ({
      ...item,
      quantity: Number(item.quantity),
      unit_price: rupeesToPaise(String(item.unit_price)),
    }));
  let total: number | null = null;
  try {
    total = quotationTotalPaise(parsedItems());
  } catch {
    // Incomplete or invalid input is not presented as a valid quote total.
  }
  return (
    <Dialog title="Quotation line items" onClose={onClose}>
      <form
        className="admin-form quote-form"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          try {
            const lines = parsedItems();
            quotationTotalPaise(lines);
            await onSave({
              ...Object.fromEntries(new FormData(e.currentTarget)),
              id: row.id ?? '',
              items: lines,
            });
          } catch (e) {
            setError(String(e));
          } finally {
            setBusy(false);
          }
        }}
      >
        <label>
          Title
          <FormInput name="name" defaultValue={row.name ?? ''} required />
        </label>
        <label>
          Client
          <select name="customer_id" defaultValue={row.customer_id ?? ''} required>
            <option value="">Choose client</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Valid until
          <FormInput name="valid_until" type="date" defaultValue={row.valid_until ?? ''} required />
        </label>
        <div className="quote-lines">
          {items.map((item, i) => (
            <div className="quote-line" key={i}>
              <label>
                Description
                <FormInput
                  aria-label={'Line ' + (i + 1) + ' description'}
                  value={item.description}
                  required
                  onChange={(e) =>
                    setItems(
                      items.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)),
                    )
                  }
                />
              </label>
              <label>
                Quantity
                <FormInput
                  aria-label={'Line ' + (i + 1) + ' quantity'}
                  type="number"
                  min={1}
                  max={10000}
                  value={item.quantity}
                  required
                  onChange={(e) =>
                    setItems(
                      items.map((x, j) =>
                        j === i ? { ...x, quantity: Number(e.target.value) } : x,
                      ),
                    )
                  }
                />
              </label>
              <label>
                Unit price (₹)
                <FormInput
                  aria-label={'Line ' + (i + 1) + ' unit price'}
                  type="number"
                  min={0}
                  max={MAX_STUDIO_PAISE / 100}
                  step={0.01}
                  inputMode="decimal"
                  value={item.unit_price}
                  required
                  onChange={(e) =>
                    setItems(
                      items.map((x, j) => (j === i ? { ...x, unit_price: e.target.value } : x)),
                    )
                  }
                />
              </label>
              <button
                type="button"
                onClick={() => setItems(items.filter((_, j) => j !== i))}
                aria-label={'Remove line ' + (i + 1)}
              >
                <X size={16} />
              </button>
            </div>
          ))}
          <button
            type="button"
            className="admin-btn secondary"
            onClick={() =>
              setItems([...items, { description: '', quantity: 1, unit_price: '0.00' }])
            }
          >
            Add line item
          </button>
          <p aria-live="polite">Total: {total == null ? '—' : inr(total)}</p>
        </div>
        {error && <p className="admin-alert">{error}</p>}
        <button className="admin-btn" disabled={busy || items.length === 0 || total == null}>
          {busy ? 'Saving…' : 'Save quotation draft'}
        </button>
      </form>
    </Dialog>
  );
}

function EventCalendar({ onOpen }: { onOpen: (r: Row) => void }) {
  const [month, setMonth] = useState(
      new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date()).slice(0, 7),
    ),
    [events, setEvents] = useState<Row[]>([]),
    [error, setError] = useState('');
  useEffect(() => {
    api('/api/admin/calendar?month=' + month)
      .then((r) => {
        setEvents(r.data ?? []);
        setError('');
      })
      .catch((e) => setError(String(e)));
  }, [month]);
  const start = new Date(month + '-01T00:00:00Z'),
    days = new Date(start.getUTCFullYear(), start.getUTCMonth() + 1, 0).getDate();
  return (
    <div className="panel event-calendar">
      <div className="panel-heading">
        <h2>Event calendar</h2>
        <label>
          Month{' '}
          <FormInput
            aria-label="Calendar month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
          />
        </label>
      </div>
      {error && <p className="admin-alert">{error}</p>}
      <div className="calendar-grid">
        {['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'].map((d) => (
          <strong key={d}>{d}</strong>
        ))}
        {Array.from({ length: start.getUTCDay() }, (_, i) => (
          <div key={'blank' + i} />
        ))}
        {Array.from({ length: days }, (_, i) => {
          const date = month + '-' + String(i + 1).padStart(2, '0');
          return (
            <div key={date}>
              <span>{i + 1}</span>
              {events
                .filter((e) => e.event_date === date)
                .map((e) => (
                  <button key={e.id} onClick={() => onOpen(e)}>
                    {e.name}
                  </button>
                ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ConfigurationStatus() {
  const [status, setStatus] = useState<Row>({}),
    [error, setError] = useState('');
  useEffect(() => {
    api('/api/admin/configuration')
      .then((r) => setStatus(r.data))
      .catch((e) => setError(String(e)));
  }, []);
  return (
    <div className="panel configuration-panel">
      <h2>Service configuration</h2>
      {error && <p className="admin-alert">{error}</p>}
      <div>
        {Object.entries(status).map(([name, enabled]) => (
          <span key={name} className={'badge ' + (enabled ? 'active' : 'draft')}>
            {human(name)}:{' '}
            {enabled ? 'credentials present · verification pending' : 'not configured'}
          </span>
        ))}
      </div>
      <p>
        Configuration status confirms credential presence only. Verify each service in staging
        before launch.
      </p>
    </div>
  );
}
