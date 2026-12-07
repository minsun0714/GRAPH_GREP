const data = {
  idem: {
    name: '멱등성',
    quote: '중복 요청이 들어와도 안전하도록 멱등성을 보장해 주세요.',
    context: '결제 API · 코드 리뷰',
    question: '결제 버튼을 두 번 눌러도 한 번만 결제되게 하려면?',
    answer:
      '같은 결제 요청을 구분하는 키를 두고, 이미 처리한 요청이라면 이전 결과를 돌려줄 수 있어요.',
    definition: '같은 작업을 여러 번 실행해도 한 번 실행했을 때와 같은 결과를 유지하는 성질입니다.',
    related: ['중복 요청', '재시도', '트랜잭션'],
    second: '실패한 요청을 재시도할 때도 같은 키를 써야 해?',
  },
  lock: {
    name: '낙관적 잠금',
    quote: '수정 충돌이 드문 구간이라 낙관적 잠금을 검토해 보면 좋겠어요.',
    context: '재고 관리 · 설계 회의',
    question: '두 사람이 같은 재고를 동시에 수정하면 어떻게 돼?',
    answer:
      '읽었던 버전과 현재 버전을 비교해요. 버전이 달라졌다면 수정 충돌로 판단하고 다시 읽거나 재시도하도록 처리해요.',
    definition:
      '충돌이 드물다고 가정하고, 데이터를 변경할 때 버전 등을 확인해 충돌을 감지하는 방식입니다.',
    related: ['동시성 제어', '버전 관리', '재시도'],
    second: '그럼 비관적 잠금은 언제 쓰는 게 좋아?',
  },
  loop: {
    name: '이벤트 루프',
    quote: '이 작업이 이벤트 루프를 오래 막고 있어서 응답이 느려지는 것 같아요.',
    context: '응답 지연 · 장애 회고',
    question: '비동기 코드인데 왜 다른 요청까지 느려지는 거야?',
    answer:
      '비동기로 시작했더라도 콜백에서 오래 계산하면 실행 스레드를 점유해요. 그동안 다른 콜백의 실행도 늦어질 수 있어요.',
    definition:
      '실행할 작업을 조율하며, 준비된 콜백을 실행할 수 있도록 반복해서 처리하는 구조입니다.',
    related: ['콜 스택', '작업 큐', '비동기 처리'],
    second: '무거운 계산은 어디로 옮겨야 할까?',
  },
}
Object.assign(data, {
  rag: {
    name: 'RAG',
    quote: '우리 서비스 문서를 AI 답변에 반영하려면?',
    question: '사내 문서를 모델에 전부 학습시켜야 해?',
    answer:
      '먼저 질문과 관련된 문서를 검색하고, 찾은 내용을 질문과 함께 모델에 전달할 수 있어요. 모델의 학습 내용을 바꾸는 대신 답변할 때 참고할 근거를 주는 방식이에요.',
    definition: '외부 자료를 검색해 얻은 내용을 생성 모델의 답변에 활용하는 방식입니다.',
    related: ['임베딩', '벡터 검색', '청킹'],
    second: '문서를 찾았는데도 답변이 틀리면 뭘 확인해야 해?',
  },
  embedding: {
    name: '임베딩',
    quote: '단어가 달라도 비슷한 문서를 찾으려면?',
    question: '키워드 검색이랑 뭐가 다른 거야?',
    answer:
      '텍스트를 숫자 벡터로 표현하고 벡터 사이의 유사도를 비교해요. 같은 단어가 없어도 의미가 가까운 문서를 찾는 데 활용할 수 있어요.',
    definition:
      '텍스트 등의 데이터를 숫자 벡터로 표현하는 방법입니다. 검색에서는 벡터의 유사도를 관련성의 단서로 사용합니다.',
    related: ['벡터 검색', '코사인 유사도', 'RAG'],
    second: '모델을 바꾸면 기존 문서도 다시 임베딩해야 해?',
  },
  tools: {
    name: '도구 호출',
    quote: 'AI가 답변을 넘어 우리 API도 쓰게 하려면?',
    question: '모델이 직접 서버 함수를 실행하는 거야?',
    answer:
      '모델은 호출할 함수와 인자를 제안해요. 애플리케이션이 권한과 인자를 검증한 뒤 실행하고, 결과를 모델에 돌려줘요.',
    definition:
      '모델이 애플리케이션에 제공된 도구의 호출을 요청하고, 실행 결과를 응답에 활용하는 흐름입니다.',
    related: ['함수 스키마', '인자 검증', 'AI 에이전트'],
    second: '삭제 같은 작업은 어디에서 승인을 받아야 해?',
  },
  cache: {
    name: '캐시 무효화',
    quote: '수정했는데 왜 이전 값이 계속 나오지?',
    question: 'DB를 수정했는데 캐시도 같이 지워야 해?',
    answer:
      '캐시에 이전 값이 남아 있다면 읽는 쪽은 그 값을 계속 받을 수 있어요. 변경 시 삭제하거나 갱신할지, 만료를 기다릴지 일관성 요구에 맞춰 정해요.',
    definition:
      '원본이 바뀌었거나 유효 기간이 지난 캐시 데이터를 더 이상 사용하지 않도록 처리하는 것입니다.',
    related: ['TTL', '일관성', '캐시 어사이드'],
    second: '캐시를 지운 직후 요청이 몰리면 어떻게 돼?',
  },
  index: {
    name: '인덱스',
    quote: '데이터가 늘면서 이 조회만 느려졌네.',
    question: 'WHERE에 쓰는 컬럼은 전부 인덱스를 걸면 돼?',
    answer:
      '조회 조건과 실행 계획부터 살펴보는 게 좋아요. 인덱스는 읽기를 도울 수 있지만 저장 공간을 차지하고 쓰기 작업에도 유지 비용이 들어요.',
    definition: '데이터의 위치를 효율적으로 찾기 위한 보조 자료구조입니다.',
    related: ['실행 계획', '복합 인덱스', 'B-tree'],
    second: '복합 인덱스에서는 컬럼 순서가 왜 중요해?',
  },
  closure: {
    name: '클로저',
    quote: '콜백에서 왜 이전 상태 값이 나오지?',
    question: '함수가 만들어질 때 값을 기억하는 거야?',
    answer:
      '함수는 자신이 만들어진 렉시컬 환경에 접근할 수 있어요. React의 콜백이 이전 렌더의 환경을 참조하면 그 렌더에서의 상태 값을 읽을 수 있어요.',
    definition: '함수와 그 함수가 선언된 렉시컬 환경의 조합입니다.',
    related: ['스코프', '렉시컬 환경', '오래된 클로저'],
    second: '콜백의 의존성을 바꾸면 왜 해결되는 거야?',
  },
  back: {
    name: '백프레셔',
    quote: '이벤트가 들어오는 속도를 못 따라가겠어.',
    question: '일단 큐에 계속 쌓아두면 되는 거 아냐?',
    answer:
      '처리량보다 입력이 계속 많으면 큐와 대기 시간이 커져요. 소비자의 처리 능력에 맞춰 생산 속도를 늦추거나 입력을 제한하는 전략이 필요해요.',
    definition:
      '소비자가 처리할 수 있는 양에 맞춰 상류의 데이터 생산이나 전달을 조절하는 메커니즘입니다.',
    related: ['버퍼', '스트림', '흐름 제어'],
    second: '입력을 줄일 수 없는 시스템에서는 어떻게 해?',
  },
})
const order = [
  'rag',
  'embedding',
  'tools',
  'idem',
  'lock',
  'loop',
  'cache',
  'index',
  'closure',
  'back',
]
data.idem.quote = '재시도해도 결제가 중복되면 안 되는데.'
data.lock.quote = '동시에 수정하면 덮어쓰는 문제는 없을까?'
data.loop.quote = '비동기인데 왜 다른 요청도 느려지지?'
let selected = 'rag',
  stage = 'chat'
const svg = (type) =>
  `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${{ left: 'M14 6l-6 6 6 6', right: 'M10 6l6 6-6 6', arrow: 'M5 12h14M13 6l6 6-6 6', check: 'M5 12l4 4L19 6', logo: 'M5 6l13 6-13 6M5 6v12M3 6h4M16 12h4M3 18h4' }[type]}"/></svg>`
const app = document.querySelector('#app')
app.innerHTML = `<header><a class="brand" href="b.html">${svg('logo')}GraphGrep</a><span>개발자를 위한 키워드 학습</span><a href="#start">내 키워드로 시작하기 ${svg('arrow')}</a></header><main><section class="intro"><h1>나중에 알아보려던 키워드.</h1><p>궁금한 개발 개념을 AI에게 묻고, 대화에서 배운 내용을 모아두세요.</p></section><section class="keywords" aria-label="학습 키워드 예시" aria-roledescription="캐러셀"><div class="carousel-head"><p>업무에서 만난 키워드를 골라보세요.</p><div class="arrows"><button id="prev" aria-label="이전 키워드 보기">${svg('left')}</button><button id="next" aria-label="다음 키워드 보기">${svg('right')}</button></div></div><div class="rail">${order.map((id) => `<button class="keyword" data-key="${id}" aria-pressed="${id === selected}"><span class="keyword-title">${data[id].name}<span class="chosen">${svg('check')}</span></span><span class="situation">${data[id].quote}</span></button>`).join('')}</div></section><section class="example" aria-label="선택한 키워드의 학습 예시"><div class="example-head"><h2 id="topic"></h2><span>학습 예시</span></div><div id="content"></div></section><form id="start"><label for="keyword-input">알아보려다 미뤄둔 키워드가 있나요?</label><div class="input-row"><input id="keyword-input" placeholder="미뤄둔 키워드를 입력하세요" required maxlength="120"><button aria-label="입력한 키워드로 시작하기">${svg('arrow')}</button></div><p role="status">디자인 시안입니다. 예시를 탐색할 수 있으며 실제 질문은 전송되지 않아요.</p></form></main><footer>GraphGrep <span>키워드에서 시작하는 개발자의 학습</span></footer>`
const examples = {
  rag: {
    context: '사내 문서 검색을 붙이는 중',
    evidence: '질문: 휴가 신청은 어디서 하나요?\n검색된 문서: 인사 가이드 / 휴가 신청 절차',
    note: '문서를 수정했을 때 검색 대상에도 반영되는지 확인한다. 검색 결과가 없을 때의 응답도 따로 정한다.',
    labels: ['검색에 활용', '의미를 표현', '문서를 분할'],
    relations: [
      '벡터 검색으로 질문과 관련된 문서 조각을 찾을 수 있습니다. 키워드 검색을 함께 쓰는 방식도 있습니다.',
      '임베딩은 질문과 문서를 벡터로 표현해 의미 기반 검색에 활용됩니다.',
      '청킹은 긴 문서를 검색 가능한 조각으로 나눕니다. 조각의 경계가 검색 결과에 영향을 줍니다.',
    ],
    chain: true,
  },
  embedding: {
    context: '검색어와 문서의 표현이 다를 때',
    evidence: '검색어  “비밀번호를 잊었어요”\n문서명  “계정 접근 복구 안내”',
    note: '표현이 달라도 의미가 가까운 문서를 찾는 데 활용한다. 유사도가 높다고 정답 문서인 것은 아니다.',
    labels: ['검색에 활용', '유사도 측정', '검색 결과 활용'],
    relations: [
      '벡터 검색은 임베딩 사이의 유사도를 기준으로 가까운 항목을 찾습니다.',
      '코사인 유사도는 두 벡터 방향의 유사성을 측정합니다.',
      'RAG에서는 검색된 자료를 답변의 근거로 전달할 수 있습니다.',
    ],
  },
  tools: {
    context: 'AI에 주문 조회 기능을 연결하는 중',
    evidence:
      '도구 요청: get_order({ orderId: "A-104" })\n서버 처리: 권한 확인 → 주문 조회 → 결과 반환',
    note: '도구 실행은 애플리케이션의 책임이다. 모델이 보낸 인자를 검증하고 사용자 권한을 확인한다.',
    labels: ['입력 정의', '실행 전 확인', '행동에 활용'],
    relations: [
      '함수 스키마는 모델에 도구의 목적과 입력 형식을 알립니다.',
      '모델이 만든 인자도 신뢰 경계 밖의 입력입니다. 실행 전에 유효성과 권한을 확인해야 합니다.',
      '에이전트는 도구 결과를 바탕으로 다음 작업을 결정할 수 있습니다.',
    ],
  },
  idem: {
    context: '결제 요청이 타임아웃 난 뒤',
    evidence:
      'POST /payments   key: order-104\nPOST /payments   key: order-104  // 같은 요청 재시도',
    note: '같은 요청을 식별하는 키를 사용한다. 중복 확인과 결과 기록 사이의 경쟁 조건도 처리해야 한다.',
    labels: ['중복 처리 방지', '안전성 확보', '원자성에 활용'],
    relations: [
      '같은 요청이 여러 번 들어와도 의도한 효과가 중복되지 않도록 처리합니다.',
      '네트워크 실패 뒤 재시도해도 부작용이 중복되지 않게 설계합니다.',
      '중복 확인과 처리 결과 기록을 원자적으로 묶는 데 트랜잭션을 활용할 수 있습니다.',
    ],
  },
  lock: {
    context: '두 관리자가 같은 재고를 수정할 때',
    evidence:
      'UPDATE stock SET quantity = 9, version = 8\nWHERE id = 42 AND version = 7;\n-- 변경된 행이 0개라면 버전 충돌 확인',
    note: '저장 시점에 읽었던 버전과 비교한다. 충돌이 나면 최신 값을 읽어 재시도하거나 사용자에게 알린다.',
    labels: ['충돌 제어', '변경 감지', '충돌 후 처리'],
    relations: [
      '낙관적 잠금은 동시 수정의 충돌을 감지하는 동시성 제어 방식입니다.',
      '버전 값을 비교해 읽은 뒤 다른 변경이 있었는지 감지할 수 있습니다.',
      '충돌 후에는 최신 상태를 확인하고 재시도 여부를 결정합니다.',
    ],
  },
  loop: {
    context: 'Node.js 요청 처리 중 응답이 밀릴 때',
    evidence:
      'setTimeout(() => console.log("ready"), 0);\nheavyCalculation(); // 동기 계산이 오래 걸리는 경우',
    note: '비동기 API를 사용해도 동기 계산 자체가 사라지지는 않는다. 오래 걸리는 계산을 실행 스레드에서 분리할지 검토한다.',
    labels: ['실행 대기', '콜백 조율', '실행 시점 조정'],
    relations: [
      '실행 중인 동기 작업이 끝나야 다른 콜백을 실행할 수 있습니다.',
      '준비된 작업은 런타임의 큐와 단계에 따라 실행됩니다.',
      '비동기 작업이 완료되어도 콜백의 실제 실행은 스레드가 사용 가능해질 때 이루어집니다.',
    ],
  },
  cache: {
    context: '프로필을 수정했는데 이전 이름이 보일 때',
    evidence: 'DB     user:42 → 새 이름\nCache  user:42 → 이전 이름',
    note: '데이터 변경 뒤 캐시를 삭제할지 갱신할지 정한다. 원본과 캐시 사이의 시간차를 어디까지 허용할지도 결정한다.',
    labels: ['만료 기준', '불일치 관리', '읽기 전략'],
    relations: [
      'TTL은 캐시가 유효한 시간을 제한합니다. 즉시 최신성을 보장하지는 않습니다.',
      '원본과 캐시가 다른 값을 반환하는 기간을 어떻게 다룰지 결정해야 합니다.',
      '캐시 어사이드에서는 캐시에 없으면 원본에서 읽고 캐시를 채웁니다.',
    ],
  },
  index: {
    context: '주문 목록 조회가 느려졌을 때',
    evidence: 'SELECT * FROM orders\nWHERE user_id = 42 ORDER BY created_at DESC;',
    note: '조건과 정렬을 함께 보고 실행 계획으로 확인한다. 인덱스를 추가하면 쓰기 비용과 저장 공간도 늘어난다.',
    labels: ['효과 확인', '조건 조합', '구조로 사용'],
    relations: [
      '실행 계획에서 어떤 접근 경로가 선택되는지 확인합니다.',
      '여러 컬럼을 함께 인덱싱할 때 컬럼 순서가 활용 방식에 영향을 줍니다.',
      'B-tree 계열 구조는 범위 검색과 정렬된 접근을 지원하는 데 사용됩니다.',
    ],
  },
  closure: {
    context: 'React 타이머에서 count가 바뀌지 않을 때',
    evidence:
      'useEffect(() => {\n  const id = setInterval(() => console.log(count), 1000);\n  return () => clearInterval(id);\n}, []);',
    note: '이 콜백은 처음 렌더의 환경을 참조한다. 필요한 값과 효과의 수명에 맞춰 의존성이나 구현 방식을 검토한다.',
    labels: ['접근 범위', '환경 참조', '이전 값 참조'],
    relations: [
      '스코프는 식별자에 접근할 수 있는 범위를 정합니다.',
      '클로저는 함수가 선언된 렉시컬 환경에 접근합니다.',
      '이전 렌더에서 만든 콜백이 당시 상태를 참조하면 오래된 값을 읽을 수 있습니다.',
    ],
  },
  back: {
    context: '이벤트 소비자가 입력 속도를 못 따라갈 때',
    evidence: '입력  1,000건/초\n처리    600건/초\n차이    400건/초가 계속 쌓임 (예시)',
    note: '버퍼를 늘리는 것만으로 지속적인 처리량 차이를 해결할 수 없다. 생산 속도 조절이나 입력 제한 정책을 정한다.',
    labels: ['대기량 제한', '처리 속도 조율', '생산량 제어'],
    relations: [
      '버퍼는 일시적 속도 차이를 흡수하지만 지속적인 과부하를 해결하지 못합니다.',
      '스트림의 소비자가 처리 가능한 만큼 데이터를 받도록 조율할 수 있습니다.',
      '상류로 신호를 보내 생산량을 조절하는 흐름 제어가 필요할 수 있습니다.',
    ],
  },
}
data.rag.related = ['벡터 검색', '임베딩', '청킹']
const escapeHtml = (value) =>
  value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;')

function update() {
  const d = data[selected],
    ex = examples[selected]
  document.querySelector('#topic').textContent = d.name
  document
    .querySelectorAll('[data-key]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.key === selected))
  const positions = ex.chain
    ? [
        [52, 22],
        [83, 22],
        [72, 78],
      ]
    : [
        [73, 16],
        [78, 50],
        [73, 84],
      ]
  const root = ex.chain ? [20, 50] : [19, 50]
  const paths = ex.chain
    ? 'M120 140L312 62L498 62M120 140L432 218'
    : 'M114 140L438 45M114 140L468 140M114 140L438 235'
  document.querySelector('#content').innerHTML =
    `<p class="case-context">${ex.context}</p><nav class="view-switch" aria-label="학습 예시 화면">${[
      ['chat', '대화'],
      ['wiki', '위키'],
      ['graph', '그래프'],
    ]
      .map(
        ([id, name]) => `<button data-stage="${id}" aria-pressed="${stage === id}">${name}</button>`
      )
      .join(
        ''
      )}</nav><div class="single-view">${stage === 'chat' ? `<div class="chat"><p class="question">${d.question}</p><pre class="evidence ${['lock','closure','loop','index','idem','tools'].includes(selected)?'code-evidence':'text-evidence'}">${escapeHtml(ex.evidence)}</pre><div class="answer"><span>GraphGrep</span><p>${d.answer}</p></div><p class="next-prompt">이어서 궁금한 점<span>${d.second}</span></p></div>` : stage === 'wiki' ? `<article class="wiki"><h3>${d.name}</h3><p class="definition">${d.definition}</p><h4>이번 대화의 정리</h4><p>${ex.note}</p><button class="origin" data-stage="chat">원래 질문 보기</button></article>` : `<div class="graph"><svg viewBox="0 0 600 280" preserveAspectRatio="none" aria-hidden="true"><path d="${paths}"/></svg><button style="left:${root[0]}%;top:${root[1]}%" class="root" data-node="${d.name}">${d.name}</button>${d.related.map((n, i) => `<button style="left:${positions[i][0]}%;top:${positions[i][1]}%" data-node="${n}">${n}</button><span class="edge-label" style="left:${ex.chain ? [35, 69, 43][i] : 48}%;top:${ex.chain ? [32, 10, 68][i] : [29, 45, 69][i]}%">${ex.labels[i]}</span>`).join('')}</div><p class="graph-detail" role="status">${ex.relations[0]}</p>`}</div>`
}
const rail = document.querySelector('.rail'),
  reduced = matchMedia('(prefers-reduced-motion: reduce)')
function bounds() {
  document.querySelector('#prev').disabled = rail.scrollLeft < 2
  document.querySelector('#next').disabled =
    rail.scrollLeft >= rail.scrollWidth - rail.clientWidth - 2
}
function move(dir) {
  rail.scrollBy({
    left: dir * (rail.querySelector('.keyword').offsetWidth + 16),
    behavior: reduced.matches ? 'instant' : 'smooth',
  })
}
document.querySelector('#prev').onclick = () => move(-1)
document.querySelector('#next').onclick = () => move(1)
rail.addEventListener('scroll', bounds)
addEventListener('resize', bounds)
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.key) {
    selected = b.dataset.key
    update()
  }
  if (b.dataset.stage) {
    stage = b.dataset.stage
    update()
    document.querySelector(`[data-stage="${stage}"]`).focus({ preventScroll: true })
  }
  if (b.dataset.node) {
    document.querySelector('.graph-detail').textContent =
      b.dataset.node === data[selected].name
        ? data[selected].definition
        : examples[selected].relations[data[selected].related.indexOf(b.dataset.node)]
  }
})
rail.addEventListener('keydown', (e) => {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return
  e.preventDefault()
  const buttons = [...rail.children],
    i = buttons.indexOf(document.activeElement)
  const next =
    e.key === 'Home'
      ? 0
      : e.key === 'End'
        ? buttons.length - 1
        : Math.max(0, Math.min(buttons.length - 1, i + (e.key === 'ArrowRight' ? 1 : -1)))
  buttons[next].focus({ preventScroll: true })
  rail.scrollTo({
    left: buttons[next].offsetLeft - rail.offsetLeft,
    behavior: reduced.matches ? 'instant' : 'smooth',
  })
})
document.querySelector('form').onsubmit = (e) => {
  e.preventDefault()
  document.querySelector('#start p').textContent =
    `“${document.querySelector('input').value.trim()}”로 시작하는 시안입니다. 실제 제품에서는 질문을 보존한 채 로그인으로 이어집니다.`
}
update()
bounds()
