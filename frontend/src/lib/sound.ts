// 효과음: 음원 파일 없이 Web Audio로 그 자리에서 합성한다(라이선스·용량 걱정 없음).
// 나무 기물이 판에 닿는 소리 = 짧은 잡음을 대역 필터로 걸러 낸 "톡" + 낮은 사인파의 울림.
import { useEffect, useRef, useSyncExternalStore } from 'react';
import { Chess } from 'chess.js';

export type Sfx = 'move' | 'capture' | 'castle' | 'check' | 'promote' | 'end' | 'correct' | 'wrong';

const KEY = 'omc-sound';
let enabled = localStorage.getItem(KEY) !== 'off';
const listeners = new Set<() => void>();

export function setSoundEnabled(on: boolean) {
  enabled = on;
  localStorage.setItem(KEY, on ? 'on' : 'off');
  listeners.forEach((l) => l());
  if (on) play('move'); // 켰다는 걸 소리로 확인
}

export function useSoundEnabled(): boolean {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => enabled,
  );
}

let ctx: AudioContext | null = null;
function audio(): AudioContext | null {
  if (!ctx) {
    try { ctx = new AudioContext(); } catch { return null; }
  }
  if (ctx.state === 'suspended') void ctx.resume();
  return ctx;
}

let noiseBuf: AudioBuffer | null = null;
function noise(a: AudioContext): AudioBuffer {
  if (!noiseBuf) {
    noiseBuf = a.createBuffer(1, Math.floor(a.sampleRate * 0.2), a.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return noiseBuf;
}

/** 나무 "톡" 한 번. freq가 낮을수록 묵직하게(잡기), gain이 클수록 크게. */
function knock(a: AudioContext, t: number, freq: number, gain: number, len = 0.07) {
  const src = a.createBufferSource();
  src.buffer = noise(a);
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = freq;
  bp.Q.value = 1.4;
  const g = a.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  src.connect(bp).connect(g).connect(a.destination);
  src.start(t);
  src.stop(t + len + 0.02);
  // 판이 울리는 낮은 몸통 소리
  tone(a, t, freq / 9, gain * 0.9, len * 1.3, 'sine');
}

function tone(a: AudioContext, t: number, freq: number, gain: number, len: number, type: OscillatorType = 'sine') {
  const o = a.createOscillator();
  o.type = type;
  o.frequency.value = freq;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.008);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(a.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

export function play(sfx: Sfx) {
  if (!enabled) return;
  const a = audio();
  if (!a) return;
  const t = a.currentTime + 0.005;
  switch (sfx) {
    case 'move': knock(a, t, 1700, 0.55); break;
    case 'capture': knock(a, t, 1100, 0.8, 0.09); knock(a, t + 0.035, 1500, 0.45); break;
    case 'castle': knock(a, t, 1700, 0.5); knock(a, t + 0.11, 1500, 0.5); break;
    case 'check': knock(a, t, 1600, 0.5); tone(a, t + 0.02, 1320, 0.12, 0.25, 'triangle'); break;
    case 'promote': knock(a, t, 1700, 0.5); [784, 988, 1319].forEach((f, i) => tone(a, t + 0.05 + i * 0.07, f, 0.1, 0.18, 'triangle')); break;
    case 'end': [523, 659, 784, 1047].forEach((f, i) => tone(a, t + 0.12 + i * 0.09, f, 0.11, 0.5, 'triangle')); break;
    case 'correct': tone(a, t, 880, 0.13, 0.16, 'triangle'); tone(a, t + 0.1, 1319, 0.13, 0.3, 'triangle'); break;
    case 'wrong': tone(a, t, 220, 0.16, 0.14, 'square'); tone(a, t + 0.12, 165, 0.16, 0.22, 'square'); break;
  }
}

const sameBoard = (a: string, b: string) => a.split(' ').slice(0, 4).join(' ') === b.split(' ').slice(0, 4).join(' ');

/** 수 하나에 맞는 효과음 */
export function moveSfx(san: string, flags: string): Sfx {
  if (san.includes('#') || san.includes('+')) return 'check';
  if (san.includes('=')) return 'promote';
  if (flags.includes('k') || flags.includes('q')) return 'castle';
  if (flags.includes('c') || flags.includes('e')) return 'capture';
  return 'move';
}

/**
 * 보드에 보이는 국면이 "한 수 앞으로" 바뀌면 그 수에 맞는 소리를 낸다.
 * 어느 화면에서 둔 수든(내 수·AI 수·퍼즐 응수·다시 보기 앞으로 가기) 같은 규칙으로 처리되고,
 * 뒤로 가기나 새 문제처럼 한 수로 이어지지 않는 변화는 조용히 넘긴다.
 */
export function useMoveSound(fen: string) {
  const prev = useRef(fen);
  useEffect(() => {
    const before = prev.current;
    prev.current = fen;
    if (before === fen) return;
    try {
      const c = new Chess(before === 'start' ? undefined : before);
      for (const m of c.moves({ verbose: true })) {
        if (sameBoard(m.after, fen)) {
          play(moveSfx(m.san, m.flags));
          if (new Chess(m.after).isGameOver()) play('end');
          return;
        }
      }
    } catch {
      /* 해석할 수 없는 국면이면 소리 없음 */
    }
  }, [fen]);
}
