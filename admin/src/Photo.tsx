import { useState } from 'react';
export function Photo({ src, name }: { src?: string; name: string }) {
  const [failed, setFailed] = useState('');
  const seed = [...name].reduce((n, c) => n + c.charCodeAt(0), 0);
  return (
    <span className={'photo scene' + (seed % 4)}>
      {(src?.startsWith('https://') || src?.startsWith('/api/images/')) && src !== failed && (
        <img
          alt=""
          src={src}
          referrerPolicy="no-referrer"
          onLoad={(e) => e.currentTarget.classList.add('loaded')}
          onError={() => setFailed(src)}
          loading="lazy"
        />
      )}
    </span>
  );
}
