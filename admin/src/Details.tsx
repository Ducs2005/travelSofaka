import { useEffect, useRef, useState } from 'react';
import { ImageField } from './ImageField';
import { X } from 'lucide-react';
import { labels } from '../../src/presentation/screens/explore/destinations';
import type { Command, Destination } from '../shared';
import { headings, pages, type Kind, type Row } from './model';

export type Selection = { kind: Kind; row?: Row };
export function Details({
  selection,
  demo,
  upload,
  close,
  save,
  go,
}: {
  selection: Selection;
  demo: boolean;
  upload: (file: File) => Promise<string>;
  close: () => void;
  save: (cmd: Command) => Promise<void>;
  go: (kind: Kind, term: string) => void;
}) {
  const { row, kind } = selection;
  const ref = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  const p = row?.place;
  const [url, setUrl] = useState(p?.image || '');
  const [file, setFile] = useState<File>();
  const [uploading, setUploading] = useState(false);
  const [placeId] = useState(() => p?.id || crypto.randomUUID());
  const cmd = row?.cmd;
  const action = !cmd
    ? ''
    : cmd.kind === 'accounts'
      ? cmd.hide
        ? 'Khóa tài khoản'
        : 'Mở khóa tài khoản'
      : (cmd.hide ? 'Ẩn ' : 'Khôi phục ') + (cmd.kind === 'posts' ? 'bài viết' : 'bình luận');
  const fields = {
    name: 'Tên điểm đến',
    title: 'Tên tiếng Anh',
    regionVi: 'Khu vực',
    region: 'Khu vực tiếng Anh',
    duration: 'Thời lượng',
    dailyBudget: 'Chi phí mỗi ngày (₫)',
    subtitle: 'Mô tả ngắn',
  };
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <header>
        <h2>
          {kind === 'destinations'
            ? p
              ? 'Chỉnh sửa điểm đến'
              : 'Thêm điểm đến'
            : pages[kind][0] + ' · Chi tiết'}
        </h2>
        <button disabled={busy} aria-label="Đóng" onClick={close}>
          <X />
        </button>
      </header>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          const values = Object.fromEntries(new FormData(e.currentTarget));
          setBusy(true);
          setError('');
          try {
            if (cmd) await save({ ...cmd, reason: String(values.reason).trim() });
            else if (kind === 'destinations') {
              let image = url;
              if (file) {
                setUploading(true);
                image = await upload(file);
                // Reuse the returned URL if saving the Firestore record needs a retry.
                setUrl(image);
                setFile(undefined);
                setUploading(false);
              }
              await save({
                kind,
                place: {
                  ...values,
                  id: placeId,
                  image,
                  dailyBudget: Number(values.dailyBudget),
                  hidden: values.hidden === 'true',
                } as Destination,
              });
            }
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setUploading(false);
            setBusy(false);
          }
        }}
      >
        {kind === 'destinations' ? (
          <fieldset disabled={busy} className="formgrid">
            {Object.entries(fields).map(([key, title]) => (
              <label key={key} className={key === 'subtitle' ? 'wide' : ''}>
                {title}
                <input
                  name={key}
                  required
                  defaultValue={String(p?.[key as keyof Destination] ?? '')}
                  type={key === 'dailyBudget' ? 'number' : 'text'}
                  min="1"
                  max="10000000000"
                  maxLength={160}
                />
              </label>
            ))}
            <label>
              Loại hình
              <select name="category" defaultValue={p?.category}>
                {Object.entries(labels)
                  .slice(1)
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
              </select>
            </label>
            <label>
              Hiển thị
              <select name="hidden" defaultValue={String(p?.hidden ?? false)}>
                <option value="false">Công khai</option>
                <option value="true">Ẩn khỏi Khám phá</option>
              </select>
            </label>
            <ImageField
              demo={demo}
              url={url}
              file={file}
              disabled={busy}
              onChange={(value, chosen) => {
                setUrl(value);
                setFile(chosen);
                setError('');
              }}
            />
            <label className="wide">
              Giới thiệu
              <textarea name="about" maxLength={4000} rows={4} required defaultValue={p?.about} />
            </label>
          </fieldset>
        ) : (
          row && (
            <>
              {kind === 'posts' && row.image?.startsWith('https://') && (
                <img className="cover" alt="Ảnh bài viết" src={row.image} />
              )}
              <dl>
                {Object.entries({
                  ID: row.id,
                  ...Object.fromEntries(headings[kind].map((name, i) => [name, row.cells[i]])),
                  ...row.details,
                }).map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v || '—'}</dd>
                  </div>
                ))}
              </dl>
              {kind === 'posts' && (
                <button className="link" type="button" onClick={() => go('comments', row.id)}>
                  Xem bình luận →
                </button>
              )}
              {kind === 'trips' && (
                <button className="link" type="button" onClick={() => go('expenses', row.id)}>
                  Xem chi phí chuyến đi →
                </button>
              )}
              {row.blocked && <p>{row.blocked}</p>}
              {confirm && (
                <label>
                  {action} · Nhập lý do để xác nhận
                  <textarea rows={3} required autoFocus name="reason" minLength={3} maxLength={400} />
                </label>
              )}
            </>
          )
        )}
        {error && <p role="alert">{error}</p>}
        <footer>
          <button type="button" className="btn" disabled={busy} onClick={close}>
            Đóng
          </button>
          {kind === 'destinations' && (
            <button disabled={busy} className="btn primary">
              {uploading ? 'Đang tải ảnh…' : busy ? 'Đang lưu…' : 'Lưu điểm đến'}
            </button>
          )}
          {cmd &&
            !row?.blocked &&
            (confirm ? (
              <button key="confirm" disabled={busy} className={'btn ' + (cmd.hide ? 'danger' : 'primary')}>
                Xác nhận
              </button>
            ) : (
              <button
                key="action"
                type="button"
                className={'btn ' + (cmd.hide ? 'danger' : 'primary')}
                onClick={() => setConfirm(true)}
              >
                {action}
              </button>
            ))}
        </footer>
      </form>
    </dialog>
  );
}
