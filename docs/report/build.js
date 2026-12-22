// Only My Chess 과제 보고서 생성 스크립트 (docx)
const fs = require('fs');
const path = require('path');
const {
  Document, Packer, Paragraph, TextRun, ImageRun, Table, TableRow, TableCell, WidthType, ShadingType,
  AlignmentType, HeadingLevel, BorderStyle, PageBreak, TableOfContents, Footer, Header, PageNumber,
  LevelFormat, TableLayoutType, VerticalAlign,
} = require('docx');

const IMG = 'C:/Users/PC/Desktop/체스학습AI/docs/report/img';
const OUT = process.argv[2];

const FONT = 'Malgun Gothic';
const INK = '1D1D1F', SUB = '6E6E73', TEAL = '0B7A68', LINE = 'C9CDD3', HEAD_BG = 'E9F3F0', ZEBRA = 'F6F7F8';
const W = 9412; // 본문 폭(DXA): A4 11906 − 여백 1247×2

// ---------- 글자 ----------
function runs(text, base = {}) {
  // **굵게** 만 처리
  const out = [];
  text.split(/(\*\*[^*]+\*\*)/).forEach((part) => {
    if (!part) return;
    if (part.startsWith('**')) out.push(new TextRun({ text: part.slice(2, -2), bold: true, ...base }));
    else out.push(new TextRun({ text: part, ...base }));
  });
  return out;
}
const P = (text, opt = {}) => new Paragraph({ children: runs(text, opt.run), spacing: { after: 120, line: 300 }, ...opt.para });
const H1 = (text, newPage = false) => new Paragraph({ heading: HeadingLevel.HEADING_1, pageBreakBefore: newPage, children: [new TextRun(text)] });
const H2 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_2, children: [new TextRun(text)] });
const H3 = (text) => new Paragraph({ heading: HeadingLevel.HEADING_3, children: [new TextRun(text)] });
const B = (text, level = 0) => new Paragraph({ numbering: { reference: 'bul', level }, children: runs(text), spacing: { after: 60, line: 290 } });
const N = (text, ref = 'num') => new Paragraph({ numbering: { reference: ref, level: 0 }, children: runs(text), spacing: { after: 60, line: 290 } });
const breakPage = () => new Paragraph({ children: [new PageBreak()] });
const Cap = (text) => new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 60, after: 220 }, children: [new TextRun({ text, size: 18, color: SUB })] });
const TCap = (text) => new Paragraph({ spacing: { before: 160, after: 80 }, keepNext: true, children: [new TextRun({ text, size: 18, color: SUB, bold: true })] });

// ---------- 그림 ----------
const DIMS = {
  '01-home.png': [1280, 800], '02-play.png': [1280, 800], '03-movelist.png': [580, 740], '04-puzzle-select.png': [1280, 640],
  '05-puzzle.png': [1280, 800], '06-opening.png': [1280, 800], '07-replay-mate.png': [1280, 800], '08-replay-brilliant.png': [1280, 800],
  '09-mobile-play.jpg': [469, 1015], '10-architecture.png': [1748, 1094],
};
function imgRun(file, widthPx) {
  const [w, h] = DIMS[file];
  return new ImageRun({
    type: file.endsWith('.jpg') ? 'jpg' : 'png',
    data: fs.readFileSync(path.join(IMG, file)),
    transformation: { width: widthPx, height: Math.round((h / w) * widthPx) },
    altText: { title: file, description: file, name: file },
  });
}
const Img = (file, widthPx, caption) => [
  new Paragraph({ alignment: AlignmentType.CENTER, keepNext: true, spacing: { before: 120 }, children: [imgRun(file, widthPx)] }),
  Cap(caption),
];
// 두 그림 나란히(테두리 없는 표)
function ImgPair(a, aw, b, bw, caption) {
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  const borders = { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none };
  const cell = (file, wpx, width) => new TableCell({
    width: { size: width, type: WidthType.DXA }, borders, verticalAlign: VerticalAlign.CENTER,
    children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [imgRun(file, wpx)] })],
  });
  const left = Math.round(W * 0.6), right = W - left;
  return [
    new Table({ width: { size: W, type: WidthType.DXA }, columnWidths: [left, right], borders, layout: TableLayoutType.FIXED,
      rows: [new TableRow({ children: [cell(a, aw, left), cell(b, bw, right)] })] }),
    Cap(caption),
  ];
}

// ---------- 표 ----------
const border = { style: BorderStyle.SINGLE, size: 4, color: LINE };
const borders = { top: border, bottom: border, left: border, right: border };
function T(headers, rows, widths, opt = {}) {
  const total = widths.reduce((a, b) => a + b, 0);
  const scale = W / total;
  const ws = widths.map((x) => Math.round(x * scale));
  ws[ws.length - 1] += W - ws.reduce((a, b) => a + b, 0);
  const mk = (text, i, head, zebra, keep) => new TableCell({
    width: { size: ws[i], type: WidthType.DXA }, borders,
    shading: head ? { type: ShadingType.CLEAR, fill: HEAD_BG, color: 'auto' } : zebra ? { type: ShadingType.CLEAR, fill: ZEBRA, color: 'auto' } : undefined,
    margins: { top: 70, bottom: 70, left: 110, right: 110 },
    verticalAlign: VerticalAlign.CENTER,
    children: String(text).split('\n').map((line) => new Paragraph({
      alignment: head || (opt.center || []).includes(i) ? AlignmentType.CENTER : AlignmentType.LEFT,
      spacing: { after: 0, line: 264 }, keepNext: !!keep,
      children: runs(line, { size: 18, bold: head ? true : undefined, color: head ? TEAL : undefined }),
    })),
  });
  return new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: ws, layout: TableLayoutType.FIXED,
    rows: [
      new TableRow({ tableHeader: true, children: headers.map((h, i) => mk(h, i, true, false, opt.keep)) }),
      ...rows.map((r, ri) => new TableRow({ cantSplit: true, children: r.map((c, i) => mk(c, i, false, ri % 2 === 1, opt.keep && ri < rows.length - 1)) })),
    ],
  });
}

// 사례 상자: 왼쪽 굵은 라벨, 오른쪽 내용
function Case(rows) {
  const lw = 1500, rw = W - lw;
  const left = { style: BorderStyle.SINGLE, size: 18, color: TEAL };
  const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
  return new Table({
    width: { size: W, type: WidthType.DXA }, columnWidths: [lw, rw], layout: TableLayoutType.FIXED,
    borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
    rows: rows.map(([k, v]) => new TableRow({ cantSplit: true, children: [
      new TableCell({ width: { size: lw, type: WidthType.DXA }, borders: { left, top: none, bottom: none, right: none },
        shading: { type: ShadingType.CLEAR, fill: HEAD_BG, color: 'auto' }, margins: { top: 70, bottom: 70, left: 140, right: 80 },
        children: [new Paragraph({ spacing: { after: 0 }, children: [new TextRun({ text: k, bold: true, size: 19, color: TEAL })] })] }),
      new TableCell({ width: { size: rw, type: WidthType.DXA }, borders: { left: none, top: none, bottom: none, right: none },
        margins: { top: 70, bottom: 70, left: 160, right: 80 },
        children: v.split('\n').map((line) => new Paragraph({ spacing: { after: 30, line: 280 }, children: runs(line, { size: 19 }) })) }),
    ] })),
  });
}
const gap = (n = 120) => new Paragraph({ spacing: { after: n }, children: [] });

// ---------- 표지 ----------
const cover = [
  new Paragraph({ spacing: { before: 2200, after: 200 }, children: [new TextRun({ text: 'AI를 이용한 소프트웨어 개발 · 개인 과제 보고서', size: 24, color: SUB })] }),
  new Paragraph({ spacing: { after: 160 }, children: [new TextRun({ text: 'Only My Chess', size: 72, bold: true, color: INK })] }),
  new Paragraph({ spacing: { after: 160 }, border: { bottom: { style: BorderStyle.SINGLE, size: 12, color: TEAL, space: 12 } },
    children: [new TextRun({ text: '생성형 AI와 함께 만든 체스 초보자 학습 웹앱', size: 32, color: TEAL })] }),
  new Paragraph({ spacing: { before: 200, after: 2400, line: 320 }, children: [new TextRun({
    text: '허깅페이스의 Maia2 모델과 Lichess 데이터셋, Stockfish 엔진으로 오프닝·미들게임·엔드게임 학습, AI 대국, 수마다 평가와 추천을 서버 없이 브라우저에서 제공한다.',
    size: 21, color: SUB })] }),
  (() => {
    const rows = [['학과', '융합소프트웨어학과'], ['학번', '223701'], ['이름', '김경수'], ['제출일', '2026년 12월 23일'], ['앱 주소', 'https://gyeongsu11-only-my-chess.static.hf.space']];
    const lw = 1800, rw = 5200;
    const b = { style: BorderStyle.SINGLE, size: 4, color: LINE };
    const none = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
    return new Table({
      width: { size: lw + rw, type: WidthType.DXA }, columnWidths: [lw, rw], layout: TableLayoutType.FIXED,
      borders: { top: none, bottom: none, left: none, right: none, insideHorizontal: none, insideVertical: none },
      rows: rows.map(([k, v]) => new TableRow({ children: [
        new TableCell({ width: { size: lw, type: WidthType.DXA }, borders: { bottom: b, top: none, left: none, right: none }, margins: { top: 90, bottom: 90 },
          children: [new Paragraph({ children: [new TextRun({ text: k, size: 21, color: SUB })] })] }),
        new TableCell({ width: { size: rw, type: WidthType.DXA }, borders: { bottom: b, top: none, left: none, right: none }, margins: { top: 90, bottom: 90 },
          children: [new Paragraph({ children: [new TextRun({ text: v, size: 21, bold: k !== '앱 주소', color: INK })] })] }),
      ] })),
    });
  })(),
  breakPage(),
];

// ---------- 목차 ----------
const toc = [
  new Paragraph({ spacing: { after: 240 }, children: [new TextRun({ text: '목차', size: 36, bold: true })] }),
  new TableOfContents('목차', { hyperlink: true, headingStyleRange: '1-2' }),
];

// ---------- 1. 개요 ----------
const s1 = [
  H1('1. 개요', true),
  H2('1.1 기획 배경과 목표'),
  P('체스 규칙을 막 익힌 사람은 다음에 무엇을 연습해야 할지 막막하다. 널리 쓰이는 체스 사이트는 기능이 많지만 대부분 영어로 되어 있고, AI 상대는 너무 강해서 초보자가 배우기보다 지기 쉽다. 이 프로젝트는 초보자가 한 곳에서 **배우고(학습) → 써 보고(AI 대국) → 돌아보는(복기)** 흐름을 만드는 것을 목표로 했다.'),
  P('기획 단계에서 정한 핵심 기능은 네 가지다.'),
  N('오프닝·미들게임·엔드게임을 단계별로 학습한다.'),
  N('사람처럼 두는 AI와 수준을 골라 대국한다.'),
  N('대국 중 내가 둔 수마다 점수와 등급을 확인한다.'),
  N('지금 국면의 최선의 수를 추천받는다.'),
  P('과제 조건으로 **허깅페이스(Hugging Face)를 반드시 활용**해야 했다. 그래서 AI 상대 모델, 학습 데이터, 배포를 모두 허깅페이스에서 해결했다(3.2절).'),
  H2('1.2 결과물 요약'),
  TCap('표 1. 결과물과 주소'),
  T(['항목', '내용'], [
    ['앱(바로 실행)', 'https://gyeongsu11-only-my-chess.static.hf.space\n로그인 없이 누구나 열 수 있고, PC와 휴대폰 브라우저를 모두 지원한다.'],
    ['허깅페이스 Space', 'https://huggingface.co/spaces/gyeongsu11/Only-My-Chess'],
    ['허깅페이스 모델 저장소', 'https://huggingface.co/gyeongsu11/maia2-rapid-onnx\nMaia2를 브라우저용 ONNX로 직접 변환해 올린 것'],
    ['원본 코드', 'https://github.com/gyeongsu666/Only-My-Chess\nTypeScript·Python 약 3,700줄'],
    ['개발 기간', '2026년 12월 17일~22일(6일)'],
    ['라이선스', '앱은 GPL-3.0(Stockfish가 GPL-3.0이라 같은 라이선스로 공개). 데이터 CC0 1.0, Maia2와 변환본 MIT, chess.js BSD-2-Clause, react-chessboard·onnxruntime-web·React MIT, 글꼴 Pretendard SIL OFL 1.1. 앱 첫 화면 아래에도 표기했다'],
    ['과정 기록', '저장소의 개발기록.md(결정마다 요청 → AI 작업 → 후보 → 선택·근거)'],
  ], [2200, 7200]),
  H2('1.3 개발 환경과 사용한 도구'),
  TCap('표 2. 개발 환경'),
  T(['구분', '사용한 것', '쓰임'], [
    ['생성형 AI', 'Claude Code\n(Claude Opus 5.5, Claude 데스크톱 앱 Code 탭)', '자료 조사, 설계, 코드 작성, 데이터 가공, 모델 변환, 브라우저 테스트, 배포, 기록'],
    ['화면', 'React 19, TypeScript, Vite 8', '웹앱 전체 화면'],
    ['체스 규칙·보드', 'chess.js 1.4, react-chessboard 5.12', '합법 수 판정, 보드 그리기'],
    ['수 평가 엔진', 'Stockfish 19 lite(WebAssembly)', '수 점수, 최선의 수 3개'],
    ['AI 상대 모델', 'Maia2(ONNX fp16), onnxruntime-web 1.31', '레이팅별로 사람처럼 두는 상대'],
    ['데이터·모델 가공', 'Python, pandas, PyTorch, chessnets, ONNX', '퍼즐·오프닝 JSON 생성, 모델 변환과 검증'],
    ['배포·공개', 'Hugging Face Static Space, GitHub', '앱 배포, 원본 코드 공개'],
  ], [1700, 3600, 4100]),
];

// ---------- 2. 주요 기능 ----------
const s2 = [
  H1('2. 주요 기능'),
  P('앱은 위쪽(휴대폰은 아래쪽) 탭으로 **학습**, **AI 대국**, **저장한 대국** 세 화면을 오간다. 왼쪽 위 로고를 누르면 어디서든 첫 화면으로 돌아온다.'),
  H2('2.1 학습 첫 화면'),
  ...Img('01-home.png', 380, '그림 1. 학습 첫 화면(PC). 푼 퍼즐 수와 AI 대국 바로가기, 학습 메뉴 4개(색 아이콘 타일), 아래쪽에 항목별 라이선스 표기'),
  H2('2.2 오프닝 배우기'),
  ...Img('06-opening.png', 380, '그림 2. 오프닝 수업 화면. 수순 보기, 따라 두기, 관련 퍼즐 세 단계'),
  B('대표 오프닝 12개(백 6개, 흑 6개)를 골라 **수순 보기 → 따라 두기 퀴즈 → 관련 퍼즐 30개** 순서로 익힌다.'),
  B('오프닝 이름은 허깅페이스 번역 데이터의 한국어 항목을 쓰고, 없는 세부 이름은 직접 보충했다.'),
  B('따라 두기에서 틀리면 수를 되돌리고 정답 방향을 화살표로 알려 준다. 수순이 끝난 국면의 Stockfish 평가도 함께 보여 준다.'),
  H2('2.3 단계별 퍼즐'),
  ...Img('05-puzzle.png', 380, '그림 3. 미들게임·포크·입문 퍼즐. 보드 바로 아래 상태 줄에 차례와 안내, 힌트 2단계와 정답 보기'),
  B('퍼즐 화면에서는 주제(포크, 핀 등)와 난이도를 고르고 단계별 진도를 본다. Lichess 퍼즐을 단계 3개(오프닝 전술·미들게임·엔드게임) × 주제 8~11개 × 난이도 3단계(입문 ~1000, 초급 1000~1300, 중급 1300~1500)로 나눴다. 조합마다 최대 50개다.'),
  B('상대의 첫 수와 응수는 자동으로 둔다. 마지막 수는 데이터의 정답이 아니어도 체크메이트면 정답으로 인정한다.'),
  B('주제 이름(예: "1수 메이트")이 답을 알려 주지 않도록, 주제 태그는 풀거나 힌트를 쓴 뒤에만 보여 준다.'),
  H2('2.4 AI 대국'),
  ...Img('02-play.png', 410, '그림 4. AI 대국(PC). 방금 둔 수의 등급 배지, 최선의 수 3개 화살표와 점수, 왼쪽 승률 막대'),
  B('상대는 레이팅 800~2000 중 고른 수준의 **Maia2**다. 처음 10수는 오프닝 책(허깅페이스 데이터 3,704개 수순)으로 두고, 그 뒤부터 Maia2가 둔다(이유는 4.3절 사례 2).'),
  B('내 수를 두면 Stockfish가 바로 평가해 **도착 칸에 등급 배지**를 붙이고, 오른쪽 카드에 승률 변화와 최선의 수를 알려 준다. AI는 내 수의 평가가 나온 뒤에 둔다.'),
  B('"최선의 수"를 켜면 상위 3수를 화살표와 표(순위, 수, 이어지는 3수, 백 기준 점수)로 보여 준다.'),
  B('기물은 드래그하거나 클릭 두 번으로 옮긴다. 무르기, 승률 막대, 기물 소리(켜고 끌 수 있음)를 지원한다. PC에서는 체스판이 고정되고 오른쪽 칸만 스크롤된다.'),
  H2('2.5 수 평가 10단계'),
  P('수 등급은 chess.com이 쓰는 분류 체계를 따랐다. 사용자에게 시안(등급 10개와 보드 위 배지)을 먼저 보여 주고 승인을 받은 뒤 적용했다. 판정 기준은 3.3절에서 설명한다.'),
  TCap('표 3. 수 평가 등급'),
  T(['기호', '등급', '판정 기준(승률은 둔 사람 기준)'], [
    ['!!', '탁월한 수', '최선(또는 손실 2%p 미만)이면서, 상대가 최선으로 응수하면 내 기물 점수가 2점 이상 줄어드는 희생'],
    ['!', '훌륭한 수', '최선이면서 1순위와 2순위 수의 승률 차이가 10%p 이상(사실상 유일한 좋은 수)'],
    ['★', '최선의 수', 'Stockfish 1순위 수'],
    ['✓✓', '아주 좋은 수', '승률 손실 2%p 미만'],
    ['✓', '좋은 수', '승률 손실 5%p 미만'],
    ['≡', '정석', '오프닝 데이터(3,704개 수순)에 들어 있는 수'],
    ['?!', '부정확한 수', '승률 손실 5~10%p'],
    ['?', '실수', '승률 손실 10~20%p'],
    ['✕', '놓친 기회', '바로 앞 상대 수가 10%p 이상 손해였는데 그 기회를 살리지 못하고 10%p 이상 돌려줌'],
    ['??', '블런더', '승률 손실 20%p 이상'],
  ], [900, 1500, 7000], { center: [0], keep: true }),
  gap(40),
  ...ImgPair('03-movelist.png', 215, '09-mobile-play.jpg', 126, '그림 5. 왼쪽: 백·흑으로 나눈 기보와 등급 범례, 정확도 요약 / 오른쪽: 휴대폰 화면(하단 탭 바)'),
  H2('2.6 저장한 대국과 복기'),
  B('대국을 브라우저(IndexedDB)에 저장해 다시 보고, 수마다 등급과 "이 국면의 최선의 수"를 확인한다. 저장할 때 분석 결과까지 함께 저장해 다시 열 때 엔진을 다시 돌리지 않는다.'),
  B('**복기 요약**에서 정확도와 등급별 개수를 보고, 아쉬웠던 수를 누르면 그 수를 두기 직전 국면으로 이동한다.'),
  B('**여기서부터 AI와 다시 두기**로 실수한 장면부터 같은 수준의 AI와 이어 둘 수 있다.'),
  B('체크메이트가 나면 진 쪽 킹 칸을 빨갛게 칠하고 "#" 배지를, 이긴 쪽 킹에는 왕관 배지를 붙인다.'),
  B('다른 사이트에서 둔 대국도 PGN으로 가져오면 국면마다 분석해 등급을 매긴다. 내보낸 PGN에는 등급 기호와 한국어 주석이 붙는다.'),
];

// ---------- 3. 시스템 구성 ----------
const s3 = [
  ...Img('08-replay-brilliant.png', 400, '그림 6. 다시보기. 5.Nxe5가 퀸을 내주는 희생이라 "탁월한 수(!!)", 이어진 5...Bxd1은 "블런더(??)"로 판정됨'),
  H1('3. 시스템 구성과 핵심 기술'),
  H2('3.1 전체 구조'),
  P('처음에는 Maia2를 Python 서버(FastAPI)에서 돌리는 구조였다. 그런데 무료 계정으로는 서버형(Docker) Space를 만들 수 없어서, 모델을 ONNX로 바꿔 **브라우저에서 직접 실행하는 서버 없는 구조**로 바꿨다(4.3절 사례 3). 덕분에 운영 비용이 없고, 서버가 꺼지거나 잠들 일도 없다.'),
  B('**화면**: React로 만든 하나의 웹앱이다. 체스 규칙은 chess.js, 보드는 react-chessboard가 맡는다.'),
  B('**Stockfish**: Web Worker에서 돌려 화면이 멈추지 않게 했다. 분석 요청은 줄을 세워 하나씩 처리한다.'),
  B('**Maia2**: 처음 AI 대국 화면을 열 때 모델(43MB)을 허깅페이스 모델 저장소에서 한 번 받는다. 처음 10수는 오프닝 책으로 두기 때문에, 그동안 다운로드가 끝나 기다릴 일이 거의 없다.'),
  B('**저장**: 대국은 IndexedDB, 퍼즐 진도와 소리 설정은 localStorage에 저장한다. 로그인 없이 바로 쓸 수 있는 대신 기록은 기기마다 따로 남는다.'),
  ...Img('10-architecture.png', 500, '그림 7. 전체 구조. 화면, 엔진, AI 모델, 데이터가 모두 사용자 브라우저에서 동작한다'),
  H2('3.2 허깅페이스 활용'),
  TCap('표 4. 사용한 허깅페이스 자원'),
  T(['종류', '이름', '쓰임'], [
    ['모델(원본)', 'shermansiu/maia2-rapid (MIT)', 'AI 대국 상대. 레이팅을 입력받아 그 수준의 사람이 둘 수의 확률을 낸다'],
    ['모델(직접 만듦)', 'gyeongsu11/maia2-rapid-onnx', '위 모델을 ONNX(fp16)로 변환해 올렸다. 모델 카드에 입출력과 검증 결과를 적었다'],
    ['데이터셋', 'Lichess/chess-puzzles (CC0)', '단계·주제·난이도별 퍼즐(첫 파일 205만 개 중 초보자 조건 44만 개에서 선별)'],
    ['데이터셋', 'Lichess/chess-openings (CC0)', '오프닝 책, 오프닝 이름 표시, 정석 판정, 오프닝 수업'],
    ['데이터셋', 'Lichess/chess-openings-translations (CC0)', '오프닝 한국어 이름'],
    ['배포', 'Static Space gyeongsu11/Only-My-Chess', '빌드한 웹앱을 무료로 공개 배포'],
  ], [1600, 3300, 4500]),
  gap(60),
  P('수 평가에 쓴 Stockfish는 허깅페이스 밖의 오픈소스 엔진이다. 허깅페이스에서 수의 점수(평가값)를 정확하게 내는 모델을 찾지 못해, **정확해야 하는 평가는 검증된 엔진에, 사람다움이 필요한 대국 상대는 학습된 모델에** 맡기는 식으로 역할을 나눴다.'),
  H2('3.3 수 평가 원리'),
  P('Stockfish는 국면 점수를 센티폰(cp, 폰 1개 = 100)으로 낸다. 같은 1폰 차이라도 비슷한 국면과 이미 크게 이기는 국면에서는 의미가 다르므로, Lichess가 쓰는 공식으로 점수를 **승률**로 바꿔 비교했다.'),
  new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 80, after: 160 }, children: [new TextRun({ text: '승률(%) = 50 + 50 × (2 ÷ (1 + e^(−0.00368208 × cp)) − 1)', size: 21, bold: true, color: TEAL })] }),
  B('한 수의 **손실**은 "두기 전 최선을 다했을 때의 승률 − 실제로 둔 뒤의 승률"이다(둔 사람 기준). 표 3의 구간은 chess.com이 공개한 기대 점수 구간(0.02·0.05·0.10·0.20)을 승률 %p로 옮긴 것이다.'),
  B('탁월한 수와 훌륭한 수, 놓친 기회는 chess.com이 계산식을 공개하지 않아, 기물 점수 변화와 1·2순위 차이를 이용한 규칙으로 근사했다.'),
  B('정확도는 Lichess의 수별 정확도 공식으로 계산해 평균을 낸다.'),
  B('AI는 Maia2가 낸 확률대로 수를 뽑되 5% 미만인 수는 뺀다. 매번 같은 수를 두지 않아 사람답고, 엉뚱한 수는 피한다.'),
  H2('3.4 Maia2를 브라우저에서 돌리기'),
  P('PyTorch 모델을 ONNX로 내보낸 뒤 크기를 줄이는 방식 네 가지를 비교했다. 10개 국면 × 4개 레이팅 = 40개 경우에서 원본과 결과를 맞춰 봤다.'),
  TCap('표 5. 모델 변환 방식 비교'),
  T(['형식', '크기', '1순위 수 일치', '최대 확률 오차', '판단'], [
    ['fp32', '85MB', '40/40', '0.0000', '정확하지만 큼'],
    ['**fp16**', '**42MB**', '**40/40**', '**0.0007**', '**선택**: 절반 크기에 결과 같음'],
    ['int8(전체)', '21MB', '29/40', '0.58', '탈락: 둘 수가 바뀜'],
    ['int8(행렬곱만)', '39MB', '36/40', '0.11', '탈락: fp16보다 크고 부정확'],
  ], [1700, 1100, 1600, 1700, 3300], { center: [1, 2, 3] }),
  gap(60),
  P('입력 만들기(판 뒤집기, 18장 입력 평면, 레이팅 구간, 합법 수만 남기기)를 TypeScript로 다시 짠 뒤, Python이 만든 테스트 40개를 브라우저에서 돌려 **입력 40/40 동일, 1순위 수 40/40 일치**를 확인했다. 한 수 예측은 브라우저에서 평균 약 0.16초 걸린다.'),
];

// ---------- 4. 생성형 AI 활용 과정 ----------
const s4 = [
  H1('4. 생성형 AI 활용 과정'),
  H2('4.1 진행 방식'),
  P('개발 전 과정에서 **Claude Code**(Claude 데스크톱 앱의 Code 탭, 모델 Claude Opus 5.5)를 썼다. Claude Code는 내 컴퓨터의 프로젝트 폴더에서 파일을 읽고 쓰고, 명령을 실행하고, 앱 안의 브라우저로 화면을 직접 눌러 볼 수 있는 코딩용 AI다. 나는 한국어로 원하는 것을 말하고, AI가 조사·구현·확인을 한 뒤 결과와 후보를 보여 주면 내가 고르는 방식으로 진행했다.'),
  P('진행하면서 지킨 원칙은 다음과 같다.'),
  N('**결정마다 기록한다.** "요청 → AI 작업 → 후보 → 선택·근거"를 개발기록.md에 한 절씩 남기게 했다. 이 보고서도 그 기록을 바탕으로 썼다.', 'num2'),
  N('**큰 결정은 시안을 먼저 본다.** 디자인 개편과 수 평가 체계는 AI가 시안을 보여 주고 내가 승인한 뒤에 코드를 고쳤다.', 'num2'),
  N('**AI의 말보다 측정을 믿는다.** 모델 결과, 화면 동작, 소리 길이까지 AI가 직접 실행하고 숫자로 확인하게 했다.', 'num2'),
  N('**계정 정보는 AI에게 주지 않는다.** 허깅페이스와 GitHub 로그인은 내가 터미널에 직접 입력했고, 공개 저장소를 만들거나 올리기 전에는 AI가 먼저 확인을 받았다.', 'num2'),
  H2('4.2 단계별 진행'),
  TCap('표 6. 날짜별 진행과 AI가 한 일'),
  T(['날짜', '단계', '내 요청(요지)', 'AI가 한 일과 결과'], [
    ['12/17', '조사·설계', '허깅페이스에 체스 모델·데이터셋이 있는지, 구성 확정', '허깅페이스 API로 모델 40개·데이터셋 50개를 조회하고 실제 데이터를 열어 봄. 퍼즐 205만 개의 분포를 집계해 설계서 작성'],
    ['12/17', '구현', '대국 모드, 학습 모드, 저장·복기', '엔진 연결, 수 등급, 대국·퍼즐·오프닝·저장 화면 구현. Maia2의 오프닝 한계를 찾아 오프닝 책으로 보완'],
    ['12/17', '배포', '허깅페이스 Space에 배포', '무료 계정은 서버형 Space 불가(402) → Maia2를 ONNX로 변환해 서버 없는 구조로 바꾸고 Static Space에 배포'],
    ['12/18', '공개·개편', '코드 공개, 애플 앱처럼 트렌디하게', 'GitHub에 원본 공개. 개편 전 화면의 문제 10개를 정리하고 색·글꼴·컴포넌트를 전면 수정'],
    ['12/18', '수 평가', 'chess.com식 평가 체계(확인 후 적용)', '10단계 시안 제시 → 승인 → 판정 함수와 보드 배지 구현'],
    ['12/18', '다듬기', 'AI 순서, 클릭 이동, 승률 막대, 기능 정리 등', '내 수 평가 뒤 AI가 둠, 클릭 이동, 승률 막대 흔들림 수정, 메이트 표시, 기보 칸 나누기, "사람이라면" 추천과 "내 수준" 설정 제거'],
    ['12/20', '효과음·제출', '사운드 추가("착!"), 코드 제출 준비', 'Web Audio로 소리 합성(35ms). 비밀값 점검, 소스 zip을 다른 폴더에서 빌드 확인'],
    ['12/22', '보고서', '보고서 작성', '개발기록을 바탕으로 이 보고서 작성, 배포된 앱에서 화면 캡처'],
  ], [800, 1200, 2700, 4700], { center: [0, 1] }),
  H2('4.3 주요 사례'),
  H3('사례 1. 허깅페이스에서 쓸 모델과 데이터 고르기'),
  Case([
    ['요청', '"허깅페이스에 체스 관련 AI 모델과 데이터셋이 있어? 모델과 데이터셋 먼저 확인해 보자."'],
    ['AI 작업', '허깅페이스 API로 체스 모델·데이터셋을 다운로드 순으로 조회하고, 기능별 키워드(maia, stockfish, opening, endgame 등)로 다시 찾았다. 유력 후보는 실제 컬럼과 첫 행, 라이선스를 열어 확인했다.'],
    ['선택·근거', '언어모델은 약하고 점수를 내지 못해 제외했다. 사람처럼 두는 **Maia2**를 대국 상대로, 단계 태그(opening·middlegame·endgame)가 이미 붙은 **Lichess 퍼즐**을 학습 데이터로 골랐다. 점수는 정확해야 하므로 **Stockfish 엔진**을 쓰기로 했다.'],
  ]),
  gap(),
  H3('사례 2. Maia2가 오프닝에서 이상한 수를 두는 문제'),
  Case([
    ['현상', '알려진 국면으로 시험해 보니 1.e4 e5 뒤에 Maia2가 킹을 움직이는 Ke2를 15% 확률로 골랐다. 실제 사람은 거의 두지 않는 수다.'],
    ['AI 작업', '먼저 변환 라이브러리의 버그를 의심해 공식 코드와 원본 가중치로 다시 돌렸지만 결과가 같았다. 이어서 공식 학습 설정 파일을 열어 **first_n_moves: 10**, 즉 대국의 처음 10수를 학습에서 뺐다는 것을 찾았다. 모델 카드에는 없는 내용이었다.'],
    ['선택·근거', '모델의 버그가 아니라 설계상 한계이므로, 처음 10수는 허깅페이스의 Lichess 오프닝 데이터(3,704개 수순)로 두게 했다. 덕분에 현재 오프닝 이름 표시와 "정석" 등급까지 생겼다.'],
    ['배운 점', '모델 설명만 믿지 않고 직접 시험해 본 덕분에 한계를 찾았다. 그 한계는 다른 허깅페이스 데이터셋으로 메웠다.'],
  ]),
  gap(),
  H3('사례 3. 배포가 막혔을 때 구조를 바꾸기'),
  Case([
    ['현상', '서버형(Docker) Space를 만들자 허깅페이스가 402 오류를 돌려줬다. 무료 계정은 정적(Static) Space만 쓸 수 있었다. 설계 때는 무료로 된다고 가정했었다.'],
    ['후보', '① Maia2를 ONNX로 바꿔 브라우저에서 실행하고 Static Space에 배포 ② 유료 구독 후 Docker Space ③ Maia2를 빼고 Stockfish만 사용'],
    ['선택·근거', '①을 골랐다. 비용이 없고, 누구나 링크로 써 볼 수 있으며, 모델 저장소까지 직접 만들어 허깅페이스 활용도 넓어진다. AI가 변환 방식 4가지를 비교해 fp16을 골랐고(표 5), 브라우저 결과가 원본과 같은지 테스트 40개로 확인했다.'],
  ]),
  gap(),
  H3('사례 4. 화면을 애플 앱처럼 전면 개편'),
  Case([
    ['요청', '"체스 사이트들을 참고해 색상, 컴포넌트, 글씨를 일괄적으로, 애플 앱처럼 트렌디하게."'],
    ['AI 작업', '먼저 PC·휴대폰 화면을 캡처해 문제 10가지(휴대폰 메뉴 깨짐, 퍼즐 주제가 답을 알려 줌, 글씨가 작음 등)를 표로 정리했다. Lichess의 상태 줄, chess.com의 등급 배지, iOS의 세그먼트 컨트롤·하단 탭 바를 참고했다.'],
    ['선택·근거', '강조색은 등급색(초록)과 겹치지 않는 진한 청록(#0b7a68), 보드는 화살표가 잘 보이는 슬레이트 블루, 글꼴은 Pretendard로 정했다. 다크 모드는 기기 설정을 따른다.'],
  ]),
  gap(),
  H3('사례 5. 승률 막대가 수마다 크게 출렁이는 문제'),
  Case([
    ['요청', '"매 수마다 승률 바가 아주 크게 차이가 나는 게 원래 맞아?"'],
    ['AI 작업', '엔진 값을 직접 찍어 보니 시작부터 10수까지 백 승률이 51~53%로 안정적이었다. 원인은 엔진이 아니라 화면 쪽에 있었다. 새 국면의 분석이 오기 전 값이 없을 때 막대를 50%로 되돌려서, 수마다 50%로 갔다가 돌아오며 흔들려 보였다.'],
    ['선택·근거', '분석이 올 때까지 직전 값을 유지하도록 고쳤다. "원래 그런가?"라는 질문에 AI가 추측으로 답하지 않고 값을 측정해 원인을 가려냈다.'],
  ]),
  H2('4.4 나와 AI의 역할'),
  TCap('표 7. 역할 분담'),
  T(['나(개발자)', '생성형 AI(Claude Code)'], [
    ['기획과 기능 범위 결정\n(학습·대국·평가·추천, 저장·복기 추가)', '허깅페이스·npm·PyPI 자료 조사, 데이터 분포 집계'],
    ['후보 중 최종 선택\n(서버 없는 구조, 수 평가 시안 승인 등)', '후보와 장단점 정리, 설계서 초안'],
    ['사용해 보고 고칠 점 지시\n("체스판이 작다", "소리를 착!착!")', '코드 작성(TypeScript·Python), 모델 변환과 검증'],
    ['기능 덜어 내기\n("사람이라면" 추천, "내 수준" 설정 제거)', '앱 안의 브라우저로 직접 눌러 보며 확인, 수치 측정'],
    ['계정 로그인, 공개 저장소 생성 승인', '빌드·배포·커밋 명령 실행, 개발기록 작성'],
  ], [4700, 4700]),
];

// ---------- 5. 검증 결과 ----------
const s5 = [
  H1('5. 검증 결과'),
  P('기능을 만들 때마다 AI가 앱 안의 브라우저로 실제로 두어 보거나, 함수에 값을 넣어 결과를 확인했다. 주요 결과는 다음과 같다.'),
  TCap('표 8. 검증 항목과 결과'),
  T(['항목', '방법', '결과'], [
    ['Maia2 변환 정확도', 'PyTorch 원본과 40개 경우 비교', '1순위 수 40/40 일치, 최대 확률 오차 0.0007'],
    ['대국 흐름', '시실리안 드래곤으로 6수 대국', '1~5수는 오프닝 책, 6수부터 Maia2로 전환, 오프닝 이름 표시'],
    ['수 평가 판정', '판정 함수에 10가지 경우 입력', '모두 기대한 등급. 레갈의 메이트 기보에서 5.Nxe5 "탁월한 수", 5...Bxd1 "블런더"(그림 6)'],
    ['퍼즐', '미들게임·포크·입문 1번 풀기', '상대 응수 자동 진행, 정답 처리, 진도 저장'],
    ['오프닝 따라 두기', '이탈리안 게임에서 일부러 틀리기', '오답을 되돌리고 정답 방향 화살표 표시'],
    ['저장·PGN', '스콜라 메이트 PGN 가져오기', '분석 후 저장, 내보낸 PGN에 "?? {블런더. 최선의 수는 Qe7}" 주석'],
    ['효과음', 'OfflineAudioContext로 렌더링해 측정', '이동 35ms, 잡기 37ms, 소리 찢어짐 없음'],
    ['제출본·배포', '소스 zip을 다른 폴더에서 빌드, 로그인 없이 앱 접속', 'npm ci·npm run build 성공, 앱 응답 200(공개 상태)'],
  ], [1900, 3100, 4400]),
];

// ---------- 6. 회고 ----------
const s6 = [
  H1('6. 회고'),
  H2('6.1 잘된 점'),
  B('허깅페이스를 모델(원본과 직접 변환한 모델), 데이터셋 3종, 배포까지 폭넓게 썼고, 서버 없이 누구나 링크로 바로 써 볼 수 있는 결과물을 남겼다.'),
  B('모델의 한계(오프닝 미학습)와 배포 제약(무료 계정)을 만났을 때, 다른 데이터와 다른 구조로 우회해 핵심 기능을 지켰다.'),
  H2('6.2 한계와 개선할 점'),
  B('**등급 일부는 근사치다.** 탁월한 수, 훌륭한 수, 놓친 기회는 chess.com이 계산식을 공개하지 않아 비슷한 규칙으로 만들었다.'),
  B('**첫 접속이 느릴 수 있다.** AI 대국을 처음 열 때 모델 43MB를 받는다. 더 작은 모델이나 단계적 로딩을 검토할 수 있다.'),
  B('**기록이 기기마다 따로 남는다.** 로그인이 없어서 다른 기기와 기록을 공유할 수 없다. PGN 내보내기로 보완했다.'),
  B('**수를 말로 설명하지 못한다.** 기획 단계에서 검토한 자연어 해설(왜 실수인지 설명)은 정확도를 검증하기 어려워 넣지 않았다.'),
  B('**퍼즐 데이터를 일부만 썼다.** 전체 616만 개 중 첫 파일(205만 개)에서 골랐다. 조합마다 최대 50개라 많이 풀면 부족할 수 있다.'),
  H2('6.3 배운 점'),
  P('첫째, AI의 가정도 틀릴 수 있다. 무료 Docker Space를 쓸 수 있다는 가정이 배포 단계에서 틀렸다. 정책·요금처럼 바뀌는 정보는 실제로 시험해 봐야 한다.'),
  P('둘째, AI 모델 하나로 모든 기능을 해결하려 하지 않고 **정확성이 필요한 곳은 엔진에, 사람다움이 필요한 곳은 학습된 모델에** 맡기는 것이 더 좋은 결과를 냈다. 생성형 AI는 조사·비교·검증까지 함께하는 동료처럼 쓸 수 있었지만, 무엇을 만들고 뺄지와 결과가 맞는지는 끝까지 사람이 판단해야 한다는 것을 배웠다.'),
];

// ---------- 문서 ----------
const doc = new Document({
  creator: '김경수', title: 'Only My Chess 개발 보고서', description: 'AI를 이용한 소프트웨어 개발 개인 과제 보고서',
  styles: {
    default: { document: { run: { font: { ascii: FONT, eastAsia: FONT, hAnsi: FONT, cs: FONT }, size: 21, color: INK } } },
    paragraphStyles: [
      { id: 'Heading1', name: 'Heading 1', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: { ascii: FONT, eastAsia: FONT, hAnsi: FONT }, size: 32, bold: true, color: INK },
        paragraph: { spacing: { before: 120, after: 200 }, keepNext: true, outlineLevel: 0,
          border: { bottom: { style: BorderStyle.SINGLE, size: 8, color: TEAL, space: 6 } } } },
      { id: 'Heading2', name: 'Heading 2', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: { ascii: FONT, eastAsia: FONT, hAnsi: FONT }, size: 26, bold: true, color: TEAL },
        paragraph: { spacing: { before: 300, after: 120 }, keepNext: true, outlineLevel: 1 } },
      { id: 'Heading3', name: 'Heading 3', basedOn: 'Normal', next: 'Normal', quickFormat: true,
        run: { font: { ascii: FONT, eastAsia: FONT, hAnsi: FONT }, size: 22, bold: true, color: INK },
        paragraph: { spacing: { before: 220, after: 100 }, keepNext: true, outlineLevel: 2 } },
    ],
  },
  numbering: { config: [
    { reference: 'bul', levels: [
      { level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 400, hanging: 260 } } } },
      { level: 1, format: LevelFormat.BULLET, text: '–', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 800, hanging: 260 } } } },
    ] },
    { reference: 'num', levels: [
      { level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 420, hanging: 300 } } } },
    ] },
    { reference: 'num2', levels: [
      { level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { paragraph: { indent: { left: 420, hanging: 300 } } } },
    ] },
  ] },
  features: { updateFields: true },
  sections: [{
    properties: { titlePage: true, page: { size: { width: 11906, height: 16838 }, margin: { top: 1300, bottom: 1300, left: 1247, right: 1247, header: 600, footer: 600 } } },
    headers: {
      default: new Header({ children: [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: 'Only My Chess · AI를 이용한 소프트웨어 개발 보고서', size: 16, color: SUB })] })] }),
      first: new Header({ children: [new Paragraph({ children: [] })] }),
    },
    footers: {
      default: new Footer({ children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ children: [PageNumber.CURRENT], size: 18, color: SUB })] })] }),
      first: new Footer({ children: [new Paragraph({ children: [] })] }),
    },
    children: [...cover, ...toc, ...s1, ...s2, ...s3, ...s4, ...s5, ...s6],
  }],
});

Packer.toBuffer(doc).then((buf) => { fs.writeFileSync(OUT, buf); console.log('wrote', OUT, buf.length); });
