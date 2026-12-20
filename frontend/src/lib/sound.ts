// 효과음: 음원 파일 없이 Web Audio로 그 자리에서 합성한다(라이선스·용량 걱정 없음).
// 기물 소리 = 아주 짧은 고음 잡음("착" 하고 부딪히는 순간) + 음높이가 떨어지는 짧은 나무 울림.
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

/**
 * "착" 한 번: 아주 짧은 고음 잡음(딱 부딪히는 순간) + 음높이가 빠르게 떨어지는 짧은 몸통음(나무 울림).
 * 전체 길이를 40ms 안팎으로 줄이고 낮은 웅웅거림을 없애 또렷하게 들리게 했다.
 * pitch가 낮을수록 묵직하게(잡기), gain이 클수록 크게.
 */
function snap(a: AudioContext, t: number, gain: number, pitch = 1) {
  const out = a.createGain();
  out.gain.value = gain;
  out.connect(a.destination);

  // 1) 부딪히는 순간: 2~5kHz 대역의 잡음, 1.5ms 만에 최고점 → 25ms 안에 사라짐
  const src = a.createBufferSource();
  src.buffer = noise(a);
  const hp = a.createBiquadFilter();
  hp.type = 'highpass';
  hp.frequency.value = 1800 * pitch;
  const bp = a.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 3200 * pitch;
  bp.Q.value = 0.8;
  const ng = a.createGain();
  ng.gain.setValueAtTime(0.0001, t);
  ng.gain.exponentialRampToValueAtTime(1, t + 0.0015);
  ng.gain.exponentialRampToValueAtTime(0.001, t + 0.025);
  src.connect(hp).connect(bp).connect(ng).connect(out);
  src.start(t);
  src.stop(t + 0.04);

  // 2) 나무 몸통: 900Hz → 420Hz로 빠르게 떨어지는 짧은 음
  const o = a.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(900 * pitch, t);
  o.frequency.exponentialRampToValueAtTime(420 * pitch, t + 0.03);
  const og = a.createGain();
  og.gain.setValueAtTime(0.0001, t);
  og.gain.exponentialRampToValueAtTime(0.45, t + 0.002);
  og.gain.exponentialRampToValueAtTime(0.001, t + 0.045);
  o.connect(og).connect(out);
  o.start(t);
  o.stop(t + 0.06);
}

/** 맑은 사인파 한 음(알림용). 짧게 올라갔다 부드럽게 사라진다. */
function tone(a: AudioContext, t: number, freq: number, gain: number, len: number) {
  const o = a.createOscillator();
  o.type = 'sine';
  o.frequency.value = freq;
  const g = a.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(gain, t + 0.006);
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
    case 'move': snap(a, t, 0.6); break;
    case 'capture': snap(a, t, 0.85, 0.8); break; // 더 크고 조금 낮게: "탁"
    case 'castle': snap(a, t, 0.55); snap(a, t + 0.09, 0.55, 0.92); break; // 착-착
    case 'check': snap(a, t, 0.6); tone(a, t + 0.03, 1568, 0.09, 0.16); break;
    case 'promote': snap(a, t, 0.6); tone(a, t + 0.05, 1047, 0.08, 0.12); tone(a, t + 0.11, 1568, 0.08, 0.18); break;
    case 'end': [523, 659, 784].forEach((f, i) => tone(a, t + 0.15 + i * 0.08, f, 0.09, 0.45)); break;
    case 'correct': tone(a, t, 1047, 0.1, 0.12); tone(a, t + 0.08, 1568, 0.1, 0.22); break;
    case 'wrong': tone(a, t, 330, 0.12, 0.12); tone(a, t + 0.09, 247, 0.12, 0.18); break;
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
