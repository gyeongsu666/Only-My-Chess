// 학습 모드: 오프닝 배우기(F1) + 단계별 퍼즐(F2)
import { useEffect, useState } from 'react';
import {
  LEVELS,
  PHASES,
  TOPIC_KO,
  countProgress,
  loadCurated,
  loadPhase,
  type CuratedOpening,
  type Level,
  type Phase,
  type PhaseData,
} from '../lib/puzzles';
import { PuzzleRunner } from '../components/PuzzleRunner';
import { OpeningLesson } from '../components/OpeningLesson';

type View =
  | { kind: 'home' }
  | { kind: 'phase'; phase: Phase }
  | { kind: 'puzzles'; phase: Phase; topic: string; level: Level }
  | { kind: 'openings' }
  | { kind: 'opening'; index: number };

export function LearnPage() {
  const [view, setView] = useState<View>({ kind: 'home' });

  if (view.kind === 'phase' || view.kind === 'puzzles') return <PhaseView view={view} setView={setView} />;
  if (view.kind === 'openings' || view.kind === 'opening') return <OpeningsView view={view} setView={setView} />;

  return (
    <div className="learn-home">
      <h2>무엇을 배워 볼까요?</h2>
      <div className="grid">
        <button className="tile" onClick={() => setView({ kind: 'openings' })}>
          <span className="tile-icon">📖</span>
          <b>오프닝 배우기</b>
          <span className="muted">대표 오프닝 12개의 수순과 아이디어를 따라 두며 익힙니다.</span>
        </button>
        {PHASES.map((p) => (
          <button key={p.id} className="tile" onClick={() => setView({ kind: 'phase', phase: p.id })}>
            <span className="tile-icon">{p.id === 'opening' ? '⚡' : p.id === 'middlegame' ? '⚔️' : '🏁'}</span>
            <b>{p.label} 퍼즐</b>
            <span className="muted">{p.desc}</span>
          </button>
        ))}
      </div>
      <p className="muted source">
        퍼즐: 허깅페이스 Lichess/chess-puzzles · 오프닝: 허깅페이스 Lichess/chess-openings (CC0)
      </p>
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
        title={`${phase.label} · ${TOPIC_KO[view.topic]?.label ?? view.topic} · ${lv.label}`}
        tip={TOPIC_KO[view.topic]?.tip}
        onBack={() => setView({ kind: 'phase', phase: view.phase })}
      />
    );
  }

  return (
    <div className="phase">
      <button className="link" onClick={() => setView({ kind: 'home' })}>← 학습 처음으로</button>
      <h2>{phase.label} 퍼즐</h2>
      <p className="muted">{phase.desc}</p>

      <h4>주제</h4>
      <div className="chips">
        {Object.keys(data.topics).map((t) => (
          <button key={t} className={`chip ${topic === t ? 'on' : ''}`} onClick={() => setTopic(t)}>
            {TOPIC_KO[t]?.label ?? t}
          </button>
        ))}
      </div>
      <p className="muted">{TOPIC_KO[topic]?.tip}</p>

      <h4>난이도</h4>
      <div className="levels">
        {LEVELS.map((l) => {
          const list = data.topics[topic][l.id];
          const p = countProgress(list.map((x) => x.id));
          return (
            <button key={l.id} className={`level ${level === l.id ? 'on' : ''}`} onClick={() => setLevel(l.id)}>
              <b>{l.label}</b>
              <span className="muted">레이팅 {l.range}</span>
              <div className="bar"><div style={{ width: `${p.total ? (p.solved / p.total) * 100 : 0}%` }} /></div>
              <span className="muted">{p.solved} / {p.total} 풀이</span>
            </button>
          );
        })}
      </div>
      <button
        className="primary big"
        disabled={!data.topics[topic][level].length}
        onClick={() => setView({ kind: 'puzzles', phase: view.phase, topic, level })}
      >
        퍼즐 풀기 시작
      </button>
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
      <h3>{title}</h3>
      <div className="grid">
        {list.map((o, i) =>
          o.side !== side ? null : (
            <button key={o.name} className="tile opening-tile" onClick={() => setView({ kind: 'opening', index: i })}>
              <span className="eco">{o.eco}</span>
              <b>{o.ko}</b>
              <span className="muted en">{o.name}</span>
              <span className="pgn">{o.pgn}</span>
              <span className="muted">{countProgress(o.puzzles.map((p) => p.id)).solved} / {o.puzzles.length} 퍼즐</span>
            </button>
          ),
        )}
      </div>
    </>
  );

  return (
    <div className="openings">
      <button className="link" onClick={() => setView({ kind: 'home' })}>← 학습 처음으로</button>
      <h2>오프닝 배우기</h2>
      {group('w', '백으로 두는 오프닝')}
      {group('b', '흑으로 두는 오프닝(디펜스)')}
    </div>
  );
}
