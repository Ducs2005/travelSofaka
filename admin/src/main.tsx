import { createRoot } from 'react-dom/client';
import { useState, useMemo, useEffect, useRef } from 'react';
import {
  CalendarDays,
  Download,
  ChevronRight,
  ChevronLeft,
  Search,
  Plus,
  Menu,
  RefreshCw,
  LogOut,
  ArrowRight,
  MountainSnow,
  ShieldCheck,
  X,
} from 'lucide-react';
import { initializeApp } from 'firebase/app';
import {
  initializeAuth,
  browserSessionPersistence,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signOut,
  type Auth,
} from 'firebase/auth';
import type { Command, Config, Data } from '../shared';
import {
  headings,
  pages,
  rows,
  normalize,
  fmt,
  money,
  download,
  date,
  kinds,
  type Page,
  type Row,
  type Kind,
} from './model';
import { Overview, series, metrics } from './Chart';
import { Details, type Selection } from './Details';
import { Photo } from './Photo';
import '@fontsource/be-vietnam-pro/400.css';
import '@fontsource/be-vietnam-pro/500.css';
import '@fontsource/be-vietnam-pro/600.css';
import '@fontsource/be-vietnam-pro/700.css';
import './style.css';

let auth: Auth | undefined;
async function api<T>(path: string, cmd?: Command | File): Promise<T> {
  const headers = new Headers();
  if (auth?.currentUser) headers.set('Authorization', 'Bearer ' + (await auth.currentUser.getIdToken()));
  if (cmd) headers.set('Content-Type', cmd instanceof File ? cmd.type : 'application/json');
  const response = await fetch('/api/' + path, {
    headers,
    method: cmd ? 'POST' : 'GET',
    body: cmd instanceof File ? cmd : JSON.stringify(cmd),
  });
  if (response.status === 401 && auth) await signOut(auth);
  if (!response.ok) throw new Error((await response.json()).error);
  return response.json();
}

function Brand() {
  return (
    <div className="brand">
      <MountainSnow strokeWidth={2.3} size={35} />
      Sofaka<small>ADMIN</small>
    </div>
  );
}
function Login({ error }: { error: string }) {
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  return (
    <div className="login">
      <form
        className="panel"
        onSubmit={async (e) => {
          e.preventDefault();
          setLoading(true);
          const form = new FormData(e.currentTarget);
          try {
            await signInWithEmailAndPassword(
              auth!,
              String(form.get('email')).trim(),
              String(form.get('password')),
            );
          } catch {
            setFailed(true);
          } finally {
            setLoading(false);
          }
        }}
      >
        <Brand />
        <h1>Đăng nhập quản trị</h1>
        <label>
          Email
          <input required type="email" name="email" autoComplete="username" />
        </label>
        <label>
          Mật khẩu
          <input required name="password" type="password" autoComplete="current-password" />
        </label>
        {failed || error ? (
          <p role="alert">{failed ? 'Đăng nhập thất bại. Hãy kiểm tra tài khoản và kết nối.' : error}</p>
        ) : null}
        <button className="btn primary" disabled={loading}>
          Đăng nhập
        </button>
      </form>
    </div>
  );
}

function Table({ kind, list, open }: { kind: Kind; list: Row[]; open: (r: Row) => void }) {
  return (
    <div className="scroll">
      <table>
        <thead>
          <tr>
            {headings[kind].map((h) => (
              <th key={h}>{h}</th>
            ))}
            <th />
          </tr>
        </thead>
        <tbody>
          {list.map((row, i) => (
            <tr key={row.id + i} onClick={() => open(row)}>
              {row.cells.map((cell, j) => (
                <td key={j}>
                  {j === 0 ? (
                    <button className="name" title={cell}>
                      {kind === 'accounts' ? (
                        <i className="avatar">{cell.slice(0, 1)}</i>
                      ) : ['trips', 'posts', 'destinations'].includes(kind) ? (
                        <Photo name={cell} src={row.image} />
                      ) : null}
                      <span>{cell || '—'}</span>
                    </button>
                  ) : j === row.cells.length - 1 && kind !== 'audit' ? (
                    <span
                      className={
                        'badge ' +
                        (['Đã khóa', 'Đã ẩn'].includes(cell)
                          ? 'red'
                          : cell === 'Sắp đi' || cell === 'Quét OCR'
                            ? 'blue'
                            : cell === 'Đã kết thúc' || cell === 'Nhập tay'
                              ? 'gray'
                              : '')
                      }
                    >
                      {cell}
                    </span>
                  ) : (
                    <span title={cell}>{cell || '—'}</span>
                  )}
                </td>
              ))}
              <td>
                <ChevronRight size={16} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!list.length && <p className="empty">Không tìm thấy dữ liệu phù hợp.</p>}
    </div>
  );
}

function Admin({ demo }: { demo: boolean }) {
  const [page, setPage] = useState<Page>('home');
  const [data, setData] = useState<Data>();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [days, setDays] = useState(7);
  const [term, setTerm] = useState('');
  const [filter, setFilter] = useState('');
  const [relation, setRelation] = useState('');
  const [index, setIndex] = useState(0);
  const [menu, setMenu] = useState(false);
  const [selection, select] = useState<Selection>();
  const [toast, setToast] = useState('');
  const [search, setSearch] = useState('');
  const [showSearch, setShowSearch] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function refresh() {
    setBusy(true);
    try {
      setData(await api<Data>('data'));
      setError('');
    } catch (e) {
      setData(undefined);
      select(undefined);
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void refresh();
    function key(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === 'k') {
        e.preventDefault();
        input.current?.focus();
      }
      if (e.key === 'Escape') {
        setShowSearch(false);
        setMenu(false);
        input.current?.blur();
      }
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, []);
  useEffect(() => {
    const id = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(id);
  }, [toast]);
  const all = useMemo(() => data && rows(data), [data]);
  const stats = useMemo(() => data && series(data, days), [data, days]);
  const kind = page === 'home' ? 'trips' : page;
  const list = all?.[kind] || [];
  const matches = (row: Row, q: string) =>
    normalize([row.id, ...row.cells, ...Object.values(row.details)].join(' ')).includes(normalize(q));
  const filtered = list.filter(
    (r) =>
      (!relation || (kind === 'expenses' ? r.details['Mã chuyến đi'] : r.cells[2]) === relation) &&
      (!filter || r.cells.at(-1) === filter) &&
      matches(r, term),
  );
  const max = Math.max(0, Math.ceil(filtered.length / 10) - 1);
  const current = Math.min(max, index);
  const name = demo ? 'Minh Anh' : auth?.currentUser?.email || 'Admin';
  const found =
    showSearch && search.trim() && all
      ? kinds.flatMap((k) =>
          all[k]
            .filter((r) => matches(r, search))
            .slice(0, 3)
            .map((row) => ({ kind: k, row })),
        )
      : [];
  function go(next: Page, q = '', related = '') {
    setRelation(related);
    setPage(next);
    setMenu(false);
    setIndex(0);
    setTerm(q);
    setFilter('');
    select(undefined);
    window.scrollTo(0, 0);
  }
  function exportData() {
    if (page === 'home' && stats)
      download('Sofaka-' + days + '-ngay', [
        ['Ngày', ...metrics.map((k) => pages[k][0])],
        ...stats.days.map((d, i) => [date(+d), ...stats.totals.map((arr) => String(arr[days + i]))]),
      ]);
    else
      download('Sofaka-' + kind, [['ID', ...headings[kind]], ...filtered.map((r) => [r.id, ...r.cells])]);
  }
  return (
    <>
      {menu && <button aria-label="Đóng menu" className="shade" onClick={() => setMenu(false)} />}
      <aside className={menu ? 'open' : ''}>
        <Brand />
        <nav>
          {(Object.keys(pages) as Page[]).map((k) => {
            const [title, Icon] = pages[k];
            const group = (
              { accounts: 'Quản lý', posts: 'Cộng đồng', audit: 'Hệ thống' } as Partial<
                Record<Page, string>
              >
            )[k];
            return (
              <div key={k}>
                {group && <h3>{group}</h3>}
                <button className={page === k ? 'active' : ''} onClick={() => go(k)}>
                  <Icon />
                  {title}
                </button>
              </div>
            );
          })}
        </nav>
        <div className="landscape" />
        <div className="environment">
          <ShieldCheck size={19} />
          {demo ? 'Dữ liệu mẫu' : 'Firebase · Trực tuyến'}
        </div>
      </aside>
      <main>
        <div className="top">
          <button className="mobile" aria-label="Menu" onClick={() => setMenu(true)}>
            <Menu />
          </button>
          <div
            className="search"
            onBlur={(e) => {
              if (!e.currentTarget.contains(e.relatedTarget)) setShowSearch(false);
            }}
          >
            <Search size={19} />
            <input
              ref={input}
              placeholder="Tìm kiếm..."
              aria-label="Tìm kiếm toàn hệ thống"
              value={search}
              onFocus={() => setShowSearch(true)}
              onChange={(e) => {
                setSearch(e.target.value);
                setShowSearch(true);
              }}
            />
            {search ? (
              <button aria-label="Xóa tìm kiếm" onClick={() => setSearch('')}>
                <X size={16} />
              </button>
            ) : (
              <kbd>Ctrl K</kbd>
            )}
            {showSearch && search.trim() && (
              <div className="results panel">
                {!found.length
                  ? 'Không có kết quả'
                  : found.map((s, i) => (
                      <button
                        key={i}
                        onClick={() => {
                          go(s.kind);
                          select(s);
                          setSearch('');
                          setShowSearch(false);
                        }}
                      >
                        <small>{pages[s.kind][0]}</small>
                        <span>{s.row.cells[0]}</span>
                      </button>
                    ))}
              </div>
            )}
          </div>
          <button
            title="Tải lại"
            aria-label="Tải lại"
            className={busy ? 'spin' : ''}
            disabled={busy}
            onClick={refresh}
          >
            <RefreshCw size={18} />
          </button>
          {demo && <small className="demo-flag">Bản mẫu</small>}
          <div className="profile">
            <i className="avatar">{demo ? 'MA' : name[0].toUpperCase()}</i>
            <span>
              {name}
              <small>Quản trị viên</small>
            </span>
            {!demo && (
              <button aria-label="Đăng xuất" title="Đăng xuất" onClick={() => signOut(auth!)}>
                <LogOut size={18} />
              </button>
            )}
          </div>
        </div>
        <div className="content">
          <header className="heading">
            <h1>{pages[page][0]}</h1>
            {page === 'home' && (
              <label className="btn period">
                <CalendarDays size={17} />
                <select
                  aria-label="Khoảng thời gian"
                  value={days}
                  onChange={(e) => setDays(+e.target.value)}
                >
                  {[7, 14, 30].map((n) => (
                    <option key={n} value={n}>
                      {n} ngày qua
                    </option>
                  ))}
                </select>
              </label>
            )}
            <button
              disabled={!all}
              className={'btn ' + (kind === 'destinations' ? '' : 'primary')}
              onClick={exportData}
            >
              <Download />
              Xuất CSV
            </button>
            {page === 'destinations' && (
              <button disabled={!all} className="btn primary" onClick={() => select({ kind })}>
                <Plus />
                Thêm điểm đến
              </button>
            )}
          </header>
          {error && <p role="alert">{error}</p>}
          {!data && busy && <p>Đang tải dữ liệu…</p>}
          {data?.limited && (
            <p role="alert">Đã chạm giới hạn 5.000 bản ghi mỗi nhóm. Báo cáo chỉ tính dữ liệu đã tải.</p>
          )}
          {data && stats && (
            <>
              {page === 'home' && <Overview data={data} stats={stats} go={go} />}
              {relation && (
                <button className="btn relation" onClick={() => setRelation('')}>
                  Lọc theo {relation}
                  <X />
                </button>
              )}
              {page === 'expenses' && (
                <div className="summary panel">
                  Tổng chi phí đang lọc
                  <strong>{money(filtered.reduce((sum, r) => sum + (r.amount || 0), 0))}</strong>
                  <span>
                    {fmt(filtered.filter((r) => r.cells.at(-1) === 'Quét OCR').length)} khoản quét từ hóa
                    đơn
                  </span>
                </div>
              )}
              <section className="panel records">
                {page === 'home' ? (
                  <header>
                    <h2>Chuyến đi mới nhất</h2>
                    <button className="link" onClick={() => go('trips')}>
                      Xem tất cả <ArrowRight size={16} />
                    </button>
                  </header>
                ) : (
                  <header className="filters">
                    <h2>{fmt(filtered.length)} bản ghi</h2>
                    <label className="find">
                      <Search size={17} />
                      <input
                        placeholder="Tìm trong danh sách..."
                        value={term}
                        onChange={(e) => {
                          setTerm(e.target.value);
                          setIndex(0);
                        }}
                      />
                    </label>
                    {page !== 'audit' && (
                      <select
                        aria-label="Bộ lọc"
                        value={filter}
                        onChange={(e) => {
                          setFilter(e.target.value);
                          setIndex(0);
                        }}
                      >
                        <option value="">Tất cả</option>
                        {[...new Set(list.map((r) => r.cells.at(-1)))].map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    )}
                  </header>
                )}
                <Table
                  kind={kind}
                  list={
                    page === 'home' ? list.slice(0, 5) : filtered.slice(current * 10, current * 10 + 10)
                  }
                  open={(row) => select({ kind, row })}
                />
                {page !== 'home' && (
                  <footer>
                    {page === 'audit' && <small>Tối đa 500 thao tác gần nhất</small>}
                    <button
                      aria-label="Trang trước"
                      disabled={!current}
                      onClick={() => setIndex(current - 1)}
                    >
                      <ChevronLeft />
                    </button>
                    Trang {current + 1} / {max + 1}
                    <button
                      aria-label="Trang sau"
                      disabled={current === max}
                      onClick={() => setIndex(current + 1)}
                    >
                      <ChevronRight />
                    </button>
                  </footer>
                )}
              </section>
            </>
          )}
        </div>
      </main>
      {selection && (
        <Details
          selection={selection}
          demo={demo}
          upload={async (file) => (await api<{ url: string }>('images', file)).url}
          close={() => select(undefined)}
          go={(next, id) => go(next, '', id)}
          save={async (cmd) => {
            await api('change', cmd);
            select(undefined);
            setToast('Đã lưu thay đổi');
            await refresh();
          }}
        />
      )}
      {toast && <div role="status">{toast}</div>}
    </>
  );
}

const root = createRoot(document.getElementById('root')!);
api<Config>('config')
  .then((config) => {
    if (config.demo) return root.render(<Admin demo />);
    auth = initializeAuth(initializeApp(config.firebase!), { persistence: browserSessionPersistence });
    onAuthStateChanged(auth, (user) =>
      root.render(user ? <Admin key={user.uid} demo={false} /> : <Login error="" />),
    );
  })
  .catch(() => root.render(<p role="alert">Không kết nối được máy chủ quản trị.</p>));
