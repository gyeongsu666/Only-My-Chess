import { useState } from 'react';
import { PlayPage, type ContinueRequest } from './pages/PlayPage';
import { LearnPage } from './pages/LearnPage';
import { SavedPage } from './pages/SavedPage';
import { Icon } from './components/ui';
import { setSoundEnabled, useSoundEnabled } from './lib/sound';

type Tab = 'learn' | 'play' | 'saved';

const TABS: { id: Tab; label: string; icon: () => React.ReactElement }[] = [
  { id: 'learn', label: '학습', icon: Icon.learn },
  { id: 'play', label: 'AI 대국', icon: Icon.play },
  { id: 'saved', label: '저장한 대국', icon: Icon.saved },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('learn');
  const [savedVersion, setSavedVersion] = useState(0);
  const [continueReq, setContinueReq] = useState<ContinueRequest | null>(null);
  const [homeKey, setHomeKey] = useState(0); // 바꾸면 학습 화면이 첫 화면으로 돌아간다
  const soundOn = useSoundEnabled();

  const goHome = () => {
    setHomeKey((k) => k + 1);
    go('learn');
  };

  const go = (t: Tab) => {
    setTab(t);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="app">
      {/* PC: 위쪽 세그먼트 컨트롤, 휴대폰: 아래쪽 탭 바(애플 앱 방식) */}
      <header className="topbar">
        <button className="brand" onClick={goHome} aria-label="Only My Chess 첫 화면으로" title="첫 화면으로">
          <span className="brand-mark" aria-hidden>♞</span>
        </button>
        <nav className="segmented" aria-label="메뉴">
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
        <button className="sound-toggle" onClick={() => setSoundEnabled(!soundOn)} aria-pressed={soundOn}
          aria-label={soundOn ? '효과음 끄기' : '효과음 켜기'} title={soundOn ? '효과음 끄기' : '효과음 켜기'}>
          {soundOn ? <Icon.sound /> : <Icon.mute />}
        </button>
      </header>
      <main>
        {/* 탭을 바꿔도 진행 중인 대국·학습이 사라지지 않도록 숨기기만 한다. */}
        <div hidden={tab !== 'learn'}><LearnPage key={homeKey} onPlay={() => go('play')} /></div>
        <div hidden={tab !== 'play'}>
          <PlayPage continueRequest={continueReq} onSaved={() => setSavedVersion((v) => v + 1)} />
        </div>
        <div hidden={tab !== 'saved'}>
          <SavedPage
            refreshKey={savedVersion}
            onPlay={() => go('play')}
            onContinue={(plies, myColor, aiElo) => {
              setContinueReq({ key: Date.now(), plies, myColor, aiElo });
              go('play');
            }}
          />
        </div>
      </main>
      <nav className="tabbar" aria-label="메뉴">
        {TABS.map((t) => (
          <button key={t.id} className={tab === t.id ? 'on' : ''} aria-current={tab === t.id ? 'page' : undefined} onClick={() => go(t.id)}>
            <t.icon />
            {t.label}
          </button>
        ))}
      </nav>
    </div>
  );
}
