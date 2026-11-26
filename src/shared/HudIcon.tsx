// 통일된 황동·에나멜 토이 풍 UI 벡터 아이콘(OS 이모지 대체, 번들 ~1.5KB)
export type IconName =
  | 'cards' | 'village' | 'trophy' | 'friends' | 'menu'
  | 'crown' | 'acorn' | 'grain' | 'bread' | 'stardust'
  | 'parts' | 'quest' | 'lightning' | 'looks' | 'settings' | 'daily' | 'pet'
  | 'sound' | 'mute' | 'shake' | 'sliders';

const S = { stroke: '#3b240c', strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };

export default function HudIcon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true" className="wc-ico">
      {name === 'cards' && (
        <>
          <rect x="3" y="5" width="11" height="15" rx="2.4" transform="rotate(-10 8.5 12.5)" fill="#2d6664" {...S} />
          <rect x="9" y="4" width="11" height="15" rx="2.4" transform="rotate(8 14.5 11.5)" fill="#fff2d7" {...S} />
          <path d="M11.5 12.5l1.3-3 1.7 1.7 1.7-2.2 1 3.5z" fill="#f5b83d" stroke="#5a360c" strokeWidth="1.2" strokeLinejoin="round" />
        </>
      )}
      {name === 'village' && (
        <>
          <path d="M4 15a8 8 0 0 1 16 0" fill="#8ee6f2" fillOpacity="0.48" stroke="#368899" strokeWidth="1.6" />
          <ellipse cx="12" cy="16.5" rx="9" ry="3.5" fill="#7ec25c" {...S} />
          <path d="M9 15.5V12l3-2.5 3 2.5v3.5z" fill="#f4cf83" {...S} />
          <path d="M8 12.5L12 9l4 3.5" stroke="#d95b43" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {name === 'trophy' && (
        <>
          <path d="M7 4h10v5a5 5 0 0 1-10 0V4z" fill="#ffd24a" {...S} />
          <path d="M7 6H4.5a1.5 1.5 0 0 0 0 3H7M17 6h2.5a1.5 1.5 0 0 1 0 3H17" stroke="#c88a22" strokeWidth="1.8" strokeLinecap="round" />
          <path d="M12 14v4M8.5 20h7" {...S} strokeWidth="2" />
          <circle cx="12" cy="8.5" r="1.5" fill="#e64c58" />
        </>
      )}
      {name === 'friends' && (
        <>
          <path d="M3 16l1.5-6 3 2.5L10 8l2 4.5 2.5-2.5L16 16z" fill="#ffd24a" {...S} />
          <path d="M11 18l1-5 2.5 2 2.5-4 2 2 2 5z" fill="#63d6c4" {...S} />
        </>
      )}
      {name === 'menu' && (
        <>
          <circle cx="12" cy="12" r="8.5" fill="#fff2d7" {...S} />
          <path d="M8 9h8M8 12h8M8 15h8" stroke="#5a360c" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {name === 'crown' && (
        <>
          <path d="M3.5 17L5 8l4.5 4L12 6l2.5 6L19 8l1.5 9z" fill="#ffd24a" {...S} />
          <rect x="4" y="17" width="16" height="2.6" rx="1.2" fill="#e29d2c" {...S} />
          <circle cx="12" cy="13.5" r="1.3" fill="#e64c58" />
        </>
      )}
      {name === 'acorn' && (
        <>
          <path d="M6.5 11.5c0 4.5 2.5 7.5 5.5 8.5 3-1 5.5-4 5.5-8.5z" fill="#e59e45" {...S} />
          <path d="M5 11.5c0-3 3.1-5 7-5s7 2 7 5z" fill="#7d4a26" {...S} />
          <path d="M12 6.5V4" {...S} strokeWidth="2" />
        </>
      )}
      {name === 'grain' && (
        <>
          <path d="M12 20V5" stroke="#c88a22" strokeWidth="2" strokeLinecap="round" />
          <path d="M12 8l-3.5-2.5M12 8l3.5-2.5M12 12l-4-2.5M12 12l4-2.5M12 16l-3.5-2M12 16l3.5-2" stroke="#f0be48" strokeWidth="2.4" strokeLinecap="round" />
          <path d="M9.5 17.5h5" stroke="#35b8a4" strokeWidth="2.2" strokeLinecap="round" />
        </>
      )}
      {name === 'bread' && (
        <>
          <path d="M4 15.5c0-4.2 3.5-7.5 8-7.5s8 3.3 8 7.5c0 1.8-1.5 3-3.5 3h-9C5.5 18.5 4 17.3 4 15.5z" fill="#eab054" {...S} />
          <path d="M8.5 11l1.5 2.5M12 10.5l1.2 2.7M15.5 11.5l1 2.2" stroke="#8a4b14" strokeWidth="1.7" strokeLinecap="round" />
        </>
      )}
      {name === 'stardust' && (
        <>
          <path d="M12 3l1.9 5.3L19 10l-5.1 1.7L12 17l-1.9-5.3L5 10l5.1-1.7z" fill="#ffe066" {...S} />
          <circle cx="18" cy="5.5" r="1.4" fill="#8ef0ff" />
          <circle cx="6.5" cy="17.5" r="1.2" fill="#ffd24a" />
        </>
      )}
      {name === 'parts' && (
        <>
          <circle cx="12" cy="12" r="6.5" fill="#d9b478" {...S} strokeDasharray="3 1.8" />
          <circle cx="12" cy="12" r="2.6" fill="#234449" {...S} />
        </>
      )}
      {name === 'quest' && (
        <>
          <rect x="5" y="4" width="14" height="16" rx="2.5" fill="#fff2d7" {...S} />
          <path d="M9 4h6v2.2H9z" fill="#c88a22" {...S} />
          <path d="M8.5 10.5l2 2 4.5-4M8.5 15.5h7" stroke="#3f9a3a" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {name === 'lightning' && (
        <path d="M13.5 2.5L6 13.5h5.2L10 21.5l8-11.5h-5.2z" fill="#ffd24a" {...S} />
      )}
      {name === 'looks' && (
        <>
          <path d="M12 4a8 8 0 1 0 0 16c1.5 0 2.2-1 2.2-2s-.8-1.6-.8-2.6c0-1 1-1.8 2.4-1.8H18a3 3 0 0 0 3-3c0-3.7-4-6.6-9-6.6z" fill="#f7dec0" {...S} />
          <circle cx="8.5" cy="10" r="1.3" fill="#e65a6e" />
          <circle cx="12" cy="8" r="1.3" fill="#f5b83d" />
          <circle cx="15.5" cy="10" r="1.3" fill="#35c4b0" />
        </>
      )}
      {name === 'settings' && (
        <>
          <circle cx="12" cy="12" r="7.5" fill="#b9935a" {...S} />
          <circle cx="12" cy="12" r="3.2" fill="#fff2d7" {...S} />
        </>
      )}
      {name === 'daily' && (
        <>
          <rect x="4" y="5" width="16" height="15" rx="2.6" fill="#fff2d7" {...S} />
          <path d="M4 9.5h16" stroke="#c88a22" strokeWidth="2" />
          <path d="M8 3.5v3M16 3.5v3" {...S} strokeWidth="2" />
          <circle cx="12" cy="14.5" r="2.2" fill="#e65a6e" />
        </>
      )}
      {name === 'pet' && (
        <path d="M12 20s-7-4.6-7-9.6A4.2 4.2 0 0 1 12 7.5a4.2 4.2 0 0 1 7 2.9c0 5-7 9.6-7 9.6z" fill="#ff738f" {...S} />
      )}
      {name === 'sound' && (
        <>
          <path d="M5 10v4h3.5L13 18V6l-4.5 4z" fill="#ffd24a" {...S} />
          <path d="M16 9a4 4 0 0 1 0 6M18.5 6.8a7.2 7.2 0 0 1 0 10.4" {...S} />
        </>
      )}
      {name === 'mute' && (
        <>
          <path d="M5 10v4h3.5L13 18V6l-4.5 4z" fill="#c7b89c" {...S} />
          <path d="M16 9l5 6M21 9l-5 6" stroke="#d95b43" strokeWidth="2" strokeLinecap="round" />
        </>
      )}
      {name === 'shake' && (
        <>
          <rect x="7" y="4" width="10" height="16" rx="2" fill="#8ee6f2" {...S} />
          <path d="M4 9l-1.5 3L4 15M20 9l1.5 3L20 15" stroke="#c88a22" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {name === 'sliders' && (
        <>
          <path d="M4 7h16M4 12h16M4 17h16" stroke="#6b4a1e" strokeWidth="2" strokeLinecap="round" />
          <circle cx="9" cy="7" r="2.3" fill="#ffd24a" {...S} />
          <circle cx="15" cy="12" r="2.3" fill="#63d6c4" {...S} />
          <circle cx="10" cy="17" r="2.3" fill="#ff9d5c" {...S} />
        </>
      )}
    </svg>
  );
}
