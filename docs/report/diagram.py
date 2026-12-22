import sys
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch

plt.rcParams["font.family"] = "Malgun Gothic"
OUT = sys.argv[1]

INK = "#1d1d1f"; SUB = "#55555c"; TEAL = "#0b7a68"; TEAL_BG = "#e6f2ef"
HF = "#b8860b"; HF_BG = "#fff6dc"; GH_BG = "#eef0f3"; LINE = "#8a8f98"

fig, ax = plt.subplots(figsize=(10, 6.2), dpi=220)
ax.set_xlim(0, 100); ax.set_ylim(0, 62); ax.axis("off")

def box(x, y, w, h, title, sub=None, fc="white", ec=LINE, tc=INK, lw=1.2, r=1.2, ts=10.5):
    ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle=f"round,pad=0,rounding_size={r}", fc=fc, ec=ec, lw=lw))
    if sub:
        ax.text(x + w / 2, y + h * 0.62, title, ha="center", va="center", fontsize=ts, color=tc, weight="bold")
        ax.text(x + w / 2, y + h * 0.30, sub, ha="center", va="center", fontsize=8.2, color=SUB, linespacing=1.3)
    else:
        ax.text(x + w / 2, y + h / 2, title, ha="center", va="center", fontsize=ts, color=tc, weight="bold")

def arrow(p, q, text=None, tx=None, ty=None, color=LINE, rad=0.0, ha="center"):
    ax.add_patch(FancyArrowPatch(p, q, arrowstyle="-|>", mutation_scale=12, lw=1.3, color=color,
                                 connectionstyle=f"arc3,rad={rad}", shrinkA=2, shrinkB=2))
    if text:
        ax.text(tx, ty, text, ha=ha, va="center", fontsize=8, color=color,
                bbox=dict(fc="white", ec="none", pad=0.6))

# 브라우저(왼쪽 큰 상자)
ax.add_patch(FancyBboxPatch((2, 2), 52, 58, boxstyle="round,pad=0,rounding_size=2", fc=TEAL_BG, ec=TEAL, lw=1.6))
ax.text(4, 57, "사용자 브라우저 (서버 없음)", fontsize=12, color=TEAL, weight="bold", va="center")

box(6, 43.5, 44, 10, "화면 (React 19 + TypeScript)", "학습 · AI 대국 · 저장한 대국\nchess.js(규칙) · react-chessboard(보드)")
box(6, 30, 21, 11, "Stockfish 19 (WASM)", "Web Worker\n수 평가 · 최선의 수 3개")
box(29, 30, 21, 11, "Maia2 (ONNX fp16)", "onnxruntime-web\n사람처럼 두는 AI 상대")
box(29, 16, 21, 11, "오프닝 책 · 퍼즐", "정적 JSON\n처음 10수 · 단계별 퍼즐")
box(6, 16, 21, 11, "브라우저 저장소", "IndexedDB: 저장한 대국\nlocalStorage: 퍼즐 진도")
box(6, 5, 44, 8, "수 평가 10단계 · 승률 막대 · 효과음(Web Audio)", None, fc="white", ts=9.5)

for x in (16.5, 39.5):
    arrow((x, 43.5), (x, 41.2), color=TEAL)

# 허깅페이스(오른쪽 위)
ax.add_patch(FancyBboxPatch((60, 22), 38, 38, boxstyle="round,pad=0,rounding_size=2", fc=HF_BG, ec=HF, lw=1.6))
ax.text(62, 57, "Hugging Face", fontsize=12, color=HF, weight="bold", va="center")
box(63, 45, 32, 8.5, "Static Space", "gyeongsu11/Only-My-Chess · 웹앱 파일")
box(63, 34.5, 32, 8.5, "모델 저장소 (직접 변환)", "gyeongsu11/maia2-rapid-onnx · 43MB")
box(63, 24.5, 15, 8, "원본 모델", "shermansiu/\nmaia2-rapid", ts=9)
box(80, 24.5, 15, 8, "데이터셋 3종", "Lichess/chess-\npuzzles·openings", ts=9)

# GitHub(오른쪽 아래)
ax.add_patch(FancyBboxPatch((60, 2), 38, 16, boxstyle="round,pad=0,rounding_size=2", fc=GH_BG, ec=LINE, lw=1.4))
ax.text(62, 15.2, "GitHub · 원본 코드", fontsize=11, color=INK, weight="bold", va="center")
ax.text(62, 10.6, "gyeongsu666/Only-My-Chess", fontsize=8.6, color=SUB, va="center")
ax.text(62, 6.4, "scripts/: 모델 변환 · 학습 데이터 가공(Python)", fontsize=8.6, color=SUB, va="center")

# 화살표
arrow((63, 49), (50.3, 49), "앱 파일", 56.5, 50.6, color=HF)
arrow((63, 38.5), (50.3, 36), "모델 1회\n다운로드", 56.6, 41.2, color=HF)
arrow((70.5, 32.5), (70.5, 34.4), None, color=HF)
ax.text(71.5, 33.4, "ONNX 변환", fontsize=7.6, color=HF, va="center")
arrow((87.5, 24.5), (50.3, 21.5), "가공해 JSON으로", 72, 20.3, color=HF, rad=-0.15)

fig.savefig(OUT, bbox_inches="tight", facecolor="white")
print("ok", OUT)
