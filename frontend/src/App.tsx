import { useState } from 'react';
import { PlayPage, type ContinueRequest } from './pages/PlayPage';
import { LearnPage } from './pages/LearnPage';
import { SavedPage } from './pages/SavedPage';

type Tab = 'learn' | 'play' | 'saved';

const TABS: { id: Tab; label: string }[] = [
  { id: 'learn', label: '학습' },
  { id: 'play', label: 'AI 대국' },
  { id: 'saved', label: '저장한 대국' },
];

export default function App() {
  const [tab, setTab] = useState<Tab>('learn');
  const [savedVersion, setSavedVersion] = useState(0);
  const [continueReq, setContinueReq] = useState<ContinueRequest | null>(null);

  return (
    <div className="app">
      <header className="topbar">
        <h1>♞ Only My Chess</h1>
        <nav>
          {TABS.map((t) => (
            <button key={t.id} className={tab === t.id ? 'on' : ''} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </nav>
      </header>
      <main>
        {/* 탭을 바꿔도 진행 중인 대국·학습이 사라지지 않도록 숨기기만 한다. */}
        <div hidden={tab !== 'learn'}><LearnPage /></div>
        <div hidden={tab !== 'play'}>
          <PlayPage continueRequest={continueReq} onSaved={() => setSavedVersion((v) => v + 1)} />
        </div>
        <div hidden={tab !== 'saved'}>
          <SavedPage
            refreshKey={savedVersion}
            onContinue={(plies, myColor, aiElo) => {
              setContinueReq({ key: Date.now(), plies, myColor, aiElo });
              setTab('play');
            }}
          />
        </div>
      </main>
    </div>
  );
}
