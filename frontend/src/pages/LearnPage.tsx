// 학습 모드: 오프닝 배우기(F1) + 단계별 퍼즐(F2)
import { useEffect, useState } from 'react';
import {
  LEVELS,
  PHASES,
  TOPIC_KO,
  countProgress,
  getProgress,
  loadCurated,
  loadPhase,
  type CuratedOpening,
  type Level,
  type Phase,
  type PhaseData,
} from '../lib/puzzles';
import { PuzzleRunner } from '../components/PuzzleRunner';
import { OpeningLesson } from '../components/OpeningLesson';
import { BackButton, Icon } from '../components/ui';

type View =
  | { kind: 'home' }
  | { kind: 'phase'; phase: Phase }
  | { kind: 'puzzles'; phase: Phase; topic: string; level: Level }
  | { kind: 'openings' }
  | { kind: 'opening'; index: number };

// 단계별 아이콘과 색(애플 시스템 색 계열)
const PHASE_LOOK: Record<Phase, { icon: () => React.ReactElement; color: string }> = {
  opening: { icon: Icon.bolt, color: '#ff9500' },
  middlegame: { icon: Icon.swords, color: '#5856d6' },
  endgame: { icon: Icon.flag, color: '#ff2d55' },
};

export function LearnPage({ onPlay }: { onPlay: () => void }) {
  const [view, setView] = useState<View>({ kind: 'home' });
  const go = (v: View) => {
    setView(v);
    window.scrollTo({ top: 0 });
  };

  if (view.kind === 'phase' || view.kind === 'puzzles') return <PhaseView view={view} setView={go} />;
  if (view.kind === 'openings' || view.kind === 'opening') return <OpeningsView view={view} setView={go} />;

  const progress = Object.values(getProgress());
  const solved = progress.filter((p) => p.solved).length;
  const firstTry = progress.filter((p) => p.solved && p.firstTry).length;

  return (
    <div className="learn-home">
      <h1 className="large-title">Only My Chess</h1>

      <section className="home-hero">
        <div>
          <h2>배운 걸 실전에서 써 볼까요?</h2>
          <p>내 수준에 맞춘 AI와 두면서 수마다 평가와 추천을 받아요.</p>
          <div className="stats">
            <div className="stat"><b>{solved}</b><span>푼 퍼즐</span></div>
            <div className="stat"><b>{firstTry}</b><span>한 번에 맞힘</span></div>
          </div>
        </div>
        <button onClick={onPlay}>AI와 대국하기</button>
      </section>

      <div className="tiles">
        <button className="tile" onClick={() => go({ kind: 'openings' })}>
          <span className="squircle" style={{ background: '#0b7a68' }}><Icon.learn /></span>
          <b>오프닝 배우기</b>
          <span className="muted">대표 오프닝 12개의 수순과 아이디어를 따라 두며 익힙니다.</span>
          <span className="meta">12개 오프닝</span>
        </button>
        {PHASES.map((p) => {
          const L = PHASE_LOOK[p.id];
          return (
            <button key={p.id} className="tile" onClick={() => go({ kind: 'phase', phase: p.id })}>
              <span className="squircle" style={{ background: L.color }}><L.icon /></span>
              <b>{p.label} 퍼즐</b>
              <span className="muted">{p.desc}</span>
              <span className="meta">주제별 · 3단계 난이도</span>
            </button>
          );
        })}
      </div>
      <footer className="credit">
        <p>
          <b>Only My Chess</b> · <a href="https://github.com/gyeongsu666/Only-My-Chess" target="_blank" rel="noreferrer">소스 코드</a> GPL-3.0
          (Stockfish가 GPL-3.0이라 앱 전체를 같은 라이선스로 공개합니다)
        </p>
        <dl>
          <div><dt>데이터</dt><dd>
            <a href="https://huggingface.co/datasets/Lichess/chess-puzzles" target="_blank" rel="noreferrer">Lichess/chess-puzzles</a>,{' '}
            <a href="https://huggingface.co/datasets/Lichess/chess-openings" target="_blank" rel="noreferrer">Lichess/chess-openings</a> · CC0 1.0
          </dd></div>
          <div><dt>AI 모델</dt><dd>
            <a href="https://github.com/CSSLab/maia2" target="_blank" rel="noreferrer">Maia-2</a>(CSSLab) ·{' '}
            <a href="https://huggingface.co/gyeongsu11/maia2-rapid-onnx" target="_blank" rel="noreferrer">ONNX 변환본</a> · MIT
          </dd></div>
          <div><dt>수 분석</dt><dd>
            <a href="https://github.com/nmrugg/stockfish.js" target="_blank" rel="noreferrer">Stockfish.js 19</a> · GPL-3.0
          </dd></div>
          <div><dt>라이브러리</dt><dd>
            chess.js · BSD-2-Clause, react-chessboard · MIT, onnxruntime-web · MIT, React · MIT
          </dd></div>
          <div><dt>글꼴</dt><dd>
            <a href="https://github.com/orioncactus/pretendard" target="_blank" rel="noreferrer">Pretendard</a> · SIL OFL 1.1
          </dd></div>
        </dl>
      </footer>
    </div>
  );
}

function PhaseView({ view, setView }: { view: Extract<View, { phase: Phase }>; setView: (v: View) => void }) {
  const [data, setData] = useState<PhaseData | null>(null);
  const [topic, setTopic] = useState('all');
  const [level, setLevel] = useState<Level>('beginner');
  const phase = PHASES.find((p) => p.id === view.phase)!;

  useEffect(() => {
    loadPhase(view.phase).then(setData);
  }, [view.phase]);

  if (!data) return <p className="muted">불러오는 중…</p>;

  if (view.kind === 'puzzles') {
    const list = data.topics[view.topic]?.[view.level] ?? [];
    const lv = LEVELS.find((l) => l.id === view.level)!;
    return (
      <PuzzleRunner
        key={`${view.phase}-${view.topic}-${view.level}`}
        puzzles={list}
        backLabel={`${phase.label} 퍼즐`}
        title={view.topic === 'all' ? '모든 주제 섞어 풀기' : TOPIC_KO[view.topic]?.label ?? view.topic}
        subtitle={`${phase.label} · ${lv.label}`}
        tip={view.topic === 'all' ? undefined : TOPIC_KO[view.topic]?.tip}
        onBack={() => setView({ kind: 'phase', phase: view.phase })}
      />
    );
  }

  return (
    <div className="phase">
      <BackButton label="학습" onClick={() => setView({ kind: 'home' })} />
      <h1 className="large-title">{phase.label} 퍼즐</h1>

      <h2 className="section-title">주제</h2>
      <div className="chips" role="radiogroup" aria-label="주제">
        {Object.keys(data.topics).map((t) => (
          <button key={t} role="radio" aria-checked={topic === t} className={`chip ${topic === t ? 'on' : ''}`} onClick={() => setTopic(t)}>
            {TOPIC_KO[t]?.label ?? t}
          </button>
        ))}
      </div>
      <p className="tip">{TOPIC_KO[topic]?.tip}</p>

      <h2 className="section-title">난이도</h2>
      <div className="levels" role="radiogroup" aria-label="난이도">
        {LEVELS.map((l) => {
          const list = data.topics[topic][l.id];
          const p = countProgress(list.map((x) => x.id));
          return (
            <button key={l.id} role="radio" aria-checked={level === l.id} className={`level ${level === l.id ? 'on' : ''}`} onClick={() => setLevel(l.id)}>
              <b>{l.label}</b>
              <span className="muted small">레이팅 {l.range}</span>
              <div className="progress"><div style={{ width: `${p.total ? (p.solved / p.total) * 100 : 0}%` }} /></div>
              <span className="muted small">{p.solved} / {p.total} 풀이</span>
            </button>
          );
        })}
      </div>
      <div className="phase-start">
        <button
          className="primary big"
          disabled={!data.topics[topic][level].length}
          onClick={() => setView({ kind: 'puzzles', phase: view.phase, topic, level })}
        >
          퍼즐 풀기 시작
        </button>
      </div>
    </div>
  );
}

function OpeningsView({ view, setView }: { view: Extract<View, { kind: 'openings' | 'opening' }>; setView: (v: View) => void }) {
  const [list, setList] = useState<CuratedOpening[] | null>(null);
  useEffect(() => {
    loadCurated().then(setList);
  }, []);
  if (!list) return <p className="muted">불러오는 중…</p>;

  if (view.kind === 'opening') {
    return <OpeningLesson key={view.index} opening={list[view.index]} onBack={() => setView({ kind: 'openings' })} />;
  }

  const group = (side: 'w' | 'b', title: string) => (
    <>
      <h2 className="section-title">{title}</h2>
      <div className="tiles">
        {list.map((o, i) => {
          if (o.side !== side) return null;
          const p = countProgress(o.puzzles.map((x) => x.id));
          return (
            <button key={o.name} className="tile" onClick={() => setView({ kind: 'opening', index: i })}>
              <span className="eco">{o.eco}</span>
              <b style={{ marginTop: 2 }}>{o.ko}</b>
              <span className="pgn">{o.pgn}</span>
              <span className="meta">관련 퍼즐 {p.solved} / {o.puzzles.length}</span>
            </button>
          );
        })}
      </div>
    </>
  );

  return (
    <div className="openings">
      <BackButton label="학습" onClick={() => setView({ kind: 'home' })} />
      <h1 className="large-title">오프닝 배우기</h1>
      {group('w', '백으로 두는 오프닝')}
      {group('b', '흑으로 두는 오프닝')}
    </div>
  );
}
