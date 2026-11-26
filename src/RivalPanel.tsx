// Rival panel (prototype, 2026-10-30): pick a dressed-up AI to play. Each win over it gives its next trinket, and the
// list shows what is still to win. Looks only — the same note as the appearance panel (PLAN §14.0 display rule).
import { useEffect, useState } from 'react';
import { FIRST_EASY_GAMES, STAGE_NAME, STAGES } from './cards/rivalLadder.js';
import './panels.css';
import HudIcon from './shared/HudIcon';

type Named = { ko?: string; en?: string };
type Rival = { id: string; name?: Named; blurb?: Named; rewards: string[]; stage?: 'easy' | 'normal' | 'hard' | null; style?: Named | null };
type Catalog = {
  active: string | null;
  unlocked: string[];
  wins: Record<string, number>;
  items: Record<string, { name?: Named }>;
  rivals: Rival[];
  freePlay?: { stage?: string };
};

function api(): any {
  return (window as any).wizardChess;
}

export default function RivalPanel({ open, onClose, lang }: { open: boolean; onClose: () => void; lang: 'ko' | 'en' }) {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [busy, setBusy] = useState(false);
  const L = (n?: Named | null) => (n ? (lang === 'en' ? n.en || n.ko : n.ko || n.en) || '' : '');

  useEffect(() => {
    if (!open) return;
    setCatalog(api()?.getRivalCatalog?.() || null);
  }, [open]);

  if (!open) return null;

  const start = async (id: string | null) => {
    if (busy) return;
    setBusy(true);
    try {
      await api()?.startRival?.(id);
      onClose();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="panel-overlay" role="dialog" aria-modal="true" onClick={onClose}>
      <div className="panel-card rival-panel" onClick={(e) => e.stopPropagation()}>
        <div className="panel-header">
          <div className="panel-title">
            <HudIcon name="trophy" size={20} />
            <span>{lang === 'en' ? 'Rivals' : '라이벌'}</span>
          </div>
          <button type="button" className="panel-close" onClick={onClose}>✕</button>
        </div>
        <div className="panel-body">
          <p className="look-note">
            {lang === 'en'
              ? 'Win and take one of their trinkets. Looks only — every piece moves exactly the same.'
              : '이기면 상대 소품을 하나 얻습니다. 외형만 바뀌고 수는 같습니다.'}
          </p>
          {!catalog ? (
            <p>{lang === 'en' ? 'This pack has no rivals.' : '이 팩에는 라이벌이 없습니다.'}</p>
          ) : (
            <>
              {[...catalog.rivals].sort((a, b) => STAGES.indexOf(a.stage || 'normal') - STAGES.indexOf(b.stage || 'normal')).map((r) => (
                <div className={`rival-row${catalog.active === r.id ? ' active' : ''}`} key={r.id} data-rival={r.id}>
                  <div className="rival-text">
                    <div className="rival-name">
                      {L(r.name)}
                      {r.stage && <span className={`rival-stage ${r.stage}`} data-stage={r.stage}>{L(STAGE_NAME[r.stage])}</span>}
                    </div>
                    {r.style && <div className="rival-style">{L(r.style)}</div>}
                    <div className="rival-blurb">{L(r.blurb)}</div>
                    <div className="rival-rewards">
                      {r.rewards.map((id) => {
                        const owned = catalog.unlocked.includes(id);
                        const next = !owned && id === r.rewards.find((x) => !catalog.unlocked.includes(x));
                        return (
                          <span className={`rival-reward${owned ? ' owned' : ''}${next ? ' next' : ''}`} key={id} data-next={next ? 'true' : undefined}>
                            {owned ? '✓ ' : next ? '🎁 ' : '🔒 '}
                            {L(catalog.items[id]?.name) || id}
                          </span>
                        );
                      })}
                    </div>
                    <div className="rival-path">
                      {(() => {
                        const wins = catalog.wins[r.id] || 0;
                        const left = r.rewards.filter((x) => !catalog.unlocked.includes(x)).length;
                        if (!left) return lang === 'en' ? `${wins} wins · every trinket won` : `${wins}승 · 소품을 모두 얻었어요`;
                        return lang === 'en' ? `${wins} wins · win once more for 🎁` : `${wins}승 · 한 번 더 이기면 🎁`;
                      })()}
                    </div>
                  </div>
                  <button type="button" className="hud-btn" disabled={busy} onClick={() => start(r.id)}>
                    {lang === 'en' ? 'Play' : '도전'}
                  </button>
                </div>
              ))}
              {(() => {
                // 라이벌 없는 자유 대국의 단계(FN-2): 첫 판들은 쉬움, 그 뒤 보통.
                const fs = (catalog.freePlay?.stage || 'normal') as keyof typeof STAGE_NAME;
                return (
                  <div className={`rival-free${catalog.active ? '' : ' active'}`} id="rival-free">
                    <div className="rival-text">
                      <div className="rival-name">
                        {lang === 'en' ? 'Free play' : '자유 대국'}
                        <span className={`rival-stage ${fs}`} data-stage={fs}>{L(STAGE_NAME[fs])}</span>
                      </div>
                      <div className="rival-style">
                        {fs === 'easy'
                          ? (lang === 'en' ? `Easy for your first ${FIRST_EASY_GAMES} games, then normal` : `처음 ${FIRST_EASY_GAMES}판은 쉬움, 그 뒤 보통`)
                          : (lang === 'en' ? 'No outfit, no trinkets — a steady opponent' : '꾸밈 없는 상대 · 소품은 없어요')}
                      </div>
                    </div>
                    {catalog.active && (
                      <button type="button" className="hud-btn" disabled={busy} onClick={() => start(null)}>
                        {lang === 'en' ? 'Back to free play' : '자유 대국으로'}
                      </button>
                    )}
                  </div>
                );
              })()}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
