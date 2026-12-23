import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Upload, Undo2 } from 'lucide-react';
import { imageTypes, maxImageBytes } from '../shared';

type Props = {
  demo: boolean;
  file?: File;
  url: string;
  disabled: boolean;
  onChange: (url: string, file?: File) => void;
};

export function ImageField({ demo, file, url, disabled, onChange }: Props) {
  const picker = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [preview, setPreview] = useState<{ file: File; src: string }>();
  const [failed, setFailed] = useState('');
  const [error, setError] = useState('');
  useEffect(() => {
    if (!file) {
      setPreview(undefined);
      return;
    }
    const objectURL = URL.createObjectURL(file);
    setPreview({ file, src: objectURL });
    return () => URL.revokeObjectURL(objectURL);
  }, [file]);
  const sample = demo && url.startsWith('/api/images/');
  const source = file
    ? preview?.file === file
      ? preview.src
      : ''
    : sample || url.startsWith('https://')
      ? url
      : '';
  function choose(files: FileList | null) {
    if (!files?.length || disabled) return;
    const item = files[0];
    if (files.length !== 1 || !imageTypes.includes(item.type) || !item.size) {
      setError('Chọn một ảnh JPG, PNG hoặc WebP.');
      return;
    }
    if (item.size > maxImageBytes) {
      setError('Ảnh vượt quá 10 MB. Hãy chọn ảnh nhỏ hơn.');
      return;
    }
    setError('');
    setFailed('');
    onChange(url, item);
  }
  return (
    <div className="wide image-field">
      <strong>Ảnh bìa</strong>
      <input
        ref={picker}
        hidden
        type="file"
        accept={imageTypes.join(',')}
        disabled={disabled}
        onChange={(e) => {
          choose(e.target.files);
          e.target.value = '';
        }}
      />
      <button
        className={'image-drop' + (dragging ? ' dragging' : '')}
        type="button"
        disabled={disabled}
        onDragOver={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragging(false);
          choose(e.dataTransfer.files);
        }}
        onClick={() => picker.current?.click()}
      >
        {source && failed !== source ? (
          <img
            key={source}
            src={source}
            alt="Xem trước ảnh bìa"
            referrerPolicy="no-referrer"
            onError={() => setFailed(source)}
          />
        ) : (
          <ImagePlus size={32} />
        )}
        <span>
          <b>
            <Upload size={16} />
            {file || url ? 'Thay ảnh' : 'Chọn ảnh từ máy'}
          </b>
          <small>{file ? file.name : 'Hoặc kéo thả ảnh vào đây'}</small>
          <small>JPG, PNG, WebP · Tối đa 10 MB</small>
        </span>
      </button>
      {file ? (
        <div className="image-hint">
          <span>{demo ? 'Ảnh chỉ lưu trong phiên mẫu.' : 'Ảnh sẽ tải lên Cloudinary khi lưu.'}</span>
          <button
            type="button"
            className="link"
            disabled={disabled}
            onClick={() => {
              setError('');
              onChange(url);
            }}
          >
            <Undo2 size={15} />
            Bỏ chọn
          </button>
        </div>
      ) : (
        <label>
          Hoặc dùng đường dẫn ảnh
          <input
            type="url"
            name="image"
            placeholder="https://…"
            required={!sample}
            disabled={disabled}
            value={sample ? '' : url}
            pattern="https://.+"
            maxLength={2048}
            onChange={(e) => {
              setError('');
              setFailed('');
              onChange(e.target.value);
            }}
          />
        </label>
      )}
      {error && <p role="alert">{error}</p>}
      {source && failed === source && (
        <p role="alert">Không thể xem trước ảnh. Hãy kiểm tra tệp hoặc đường dẫn.</p>
      )}
    </div>
  );
}
