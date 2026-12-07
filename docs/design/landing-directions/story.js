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
const params = new URLSearchParams(location.search)
let mode = ['review', 'desk', 'journey'].includes(params.get('mode'))
    ? params.get('mode')
    : 'review',
  key = 'idem',
  step = 0
const app = document.querySelector('#app')
const choices = () =>
  `<div class="choices">${Object.entries(data)
    .map(
      ([id, d]) =>
        `<button data-key="${id}" aria-pressed="${key === id}">${d.name}<span>↗</span></button>`
    )
    .join('')}</div>`
const input = () =>
  `<form class="start"><label for="keyword">지금, 제대로 알고 싶은 키워드는?</label><div><input id="keyword" placeholder="예: 캐시 무효화" autocomplete="off" required><button>이 키워드 알아보기 ↗</button></div><small>비교용 시안입니다. 입력 내용은 전송되지 않아요.</small></form>`
const header = () =>
  `<header><a class="logo" href="story.html?mode=${mode}"><span class="symbol">g↗</span>GraphGrep</a><button data-start>내 키워드로 시작하기 ↗</button></header>`
function scene() {
  const d = data[key]
  return `<div class="scene"><div class="scene-meta"><span class="avatar">J</span><div>동료의 한마디<small>${d.context}</small></div><span class="dots">···</span></div><p>${d.quote.replace(d.name, `<mark>${d.name}</mark>`)}</p><div class="scene-footer"><span>↳</span> 들어봤지만, 내 말로 설명하기는 어려운 단어.</div></div>`
}
function chat() {
  const d = data[key]
  return `<div class="chat"><div class="mini-label">${d.name} 알아가기 <span>예시 대화</span></div><p class="question">${d.question}</p><div class="answer"><span class="ai-mark">g↗</span><p>${d.answer}</p></div><p class="question second">${d.second}</p><div class="next-question">질문할수록, 모르는 지점이 구체적으로.</div></div>`
}
function wiki() {
  const d = data[key]
  return `<article class="wiki"><div class="mini-label">내 위키 <span>대화에서 선택해 남긴 개념</span></div><h3>${d.name}</h3><p class="definition">${d.definition}</p><h4>업무에서는 이렇게</h4><p>${d.answer}</p><footer>↳ ${d.context}에서 시작한 대화</footer></article>`
}
function graph() {
  const d = data[key]
  return `<div class="network"><svg viewBox="0 0 600 280" preserveAspectRatio="none" aria-hidden="true"><path d="M160 140L410 48M160 140L460 140M160 140L410 232"/></svg><button class="root" style="left:27%;top:50%" data-concept="${d.name}">${d.name}</button>${d.related.map((n, i) => `<button style="left:${i === 1 ? 77 : 69}%;top:${[18, 50, 82][i]}%" data-concept="${n}">${n} ↗</button>`).join('')}</div><p class="network-detail" role="status">개념을 눌러 다음 질문을 발견해 보세요.</p>`
}
function sections() {
  return `<section class="chapter"><div class="chapter-copy"><span>01 / 질문</span><h2>내 상황에<br> 대입해서 물어보고.</h2><p>정의만 읽어서는 풀리지 않던 궁금증을<br> AI와의 대화로 좁혀가세요.</p></div>${chat()}</section><section class="chapter"><div class="chapter-copy"><span>02 / 기록</span><h2>다음에 필요할 때,<br> 다시 꺼내 읽고.</h2><p>대화에서 남길 개념을 고르면<br> 내 위키와 그래프에 함께 저장돼요.</p><div class="save-example">✓ ${data[key].name} <span>선택 저장 예시</span></div></div>${wiki()}</section><section class="chapter"><div class="chapter-copy"><span>03 / 연결</span><h2>하나를 알아가면,<br> 다음 질문이 보여요.</h2><p>연결된 개념을 따라가며<br> 이해의 범위를 넓혀보세요.</p></div><div>${graph()}</div></section>`
}
function review() {
  return `<div class="review-hero"><aside><span class="eyebrow">일하다 만난, 아직 낯선 단어</span><h1>이 말이<br> 마음에 걸렸다.</h1><p>그냥 넘겼던 키워드 하나.<br> 이번에는 제대로 알아보려고요.</p>${choices()}<a href="#story">이 키워드 따라가기 ↓</a></aside>${scene()}</div><div id="story">${sections()}</div>`
}
function desk() {
  return `<section class="desk-intro"><div><span class="eyebrow">나중에 알아봐야지, 했던 것들</span><h1>당신의 머릿속에도<br> 이런 단어들이 쌓여 있나요?</h1></div><p>업무에서 만난 키워드를 골라보세요.<br> 질문에서 시작해, 연결된 지식으로 남겨봅니다.</p></section><div class="inbox">${Object.entries(
    data
  )
    .map(
      ([id, d], i) =>
        `<button class="keyword-ticket ${key === id ? 'chosen' : ''}" data-key="${id}"><span class="ticket-top">${['CODE REVIEW', 'DESIGN MEETING', 'INCIDENT REVIEW'][i]} <span>↗</span></span><strong>${d.name}</strong><p>${d.quote}</p><span class="ticket-bottom">${key === id ? '지금 알아보는 중' : '한번 알아보고 싶었던 개념'} <span>0${i + 1}</span></span></button>`
    )
    .join(
      ''
    )}</div><section class="desk-work"><div class="work-heading"><h2>${data[key].name}<span> 알아가는 중</span></h2><div class="steps">${['질문하기', '위키로 남기기', '연결 살펴보기'].map((n, i) => `<button data-step="${i}" aria-pressed="${step === i}">${i + 1}. ${n}</button>`).join('')}</div></div><div class="work-body"><aside><span class="eyebrow">${['이런 질문에서 시작해요', '남길 개념을 선택하면', '하나의 개념에서, 다음으로'][step]}</span><p>${[data[key].question, '대화 속에서 이해한 내용을 내 위키와 그래프에 함께 남깁니다.', '다른 개념과 어떤 관계인지 살펴보며 다음 질문을 이어갑니다.'][step]}</p><button data-step="${(step + 1) % 3}">${['남긴 지식 보기', '연결된 개념 보기', '대화 다시 보기'][step]} →</button></aside><div>${[chat, wiki, graph][step]()}</div></div></section>`
}
function journey() {
  return `<section class="journey-intro"><span class="eyebrow">하나의 키워드를 알아가는 과정</span>${choices()}<p>업무에서 마주친 말이, 내 지식이 되기까지.</p></section><div class="journey-track"><section><span class="track-point">시작</span>${scene()}</section><section><span class="track-point">묻다</span><div class="track-heading"><h2>“내 상황에서는 어떻게 되는 거지?”</h2><p>단어의 뜻에서, 실제로 궁금한 질문으로.</p></div>${chat()}</section><section><span class="track-point">남기다</span><div class="track-heading"><h2>대화를 다시 뒤지지 않아도 되도록.</h2><p>남길 개념을 선택해 위키와 그래프에 함께 저장해요.</p></div>${wiki()}</section><section><span class="track-point">잇다</span><div class="track-heading"><h2>알아갈 다음 키워드가 생겼다.</h2><p>연결된 개념을 눌러 살펴보세요.</p></div>${graph()}</section></div>`
}
function render() {
  document.body.dataset.mode = mode
  document
    .querySelectorAll('[data-mode]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode))
  app.innerHTML = `<div class="shell">${header()}${{ review, desk, journey }[mode]()}${input()}<footer class="page-footer"><span>GraphGrep</span><span>질문하고. 남기고. 연결하고.</span></footer></div>`
  history.replaceState(null, '', `?mode=${mode}`)
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.mode) {
    mode = b.dataset.mode
    step = 0
    render()
    scrollTo(0, 0)
  }
  if (b.dataset.key) {
    key = b.dataset.key
    render()
    document.querySelector(`[data-key="${key}"]`)?.focus({ preventScroll: true })
  }
  if (b.dataset.step) {
    step = Number(b.dataset.step)
    render()
  }
  if (b.hasAttribute('data-start'))
    document.querySelector('.start').scrollIntoView({ behavior: 'smooth' })
  if (b.dataset.concept) {
    const d = data[key]
    b.closest('.network').nextElementSibling.textContent =
      b.dataset.concept === d.name
        ? d.definition
        : `“${b.dataset.concept}은 ${d.name}과 어떤 관계가 있을까?” 다음 대화에서 알아볼 질문이에요.`
  }
})
document.addEventListener('submit', (e) => {
  e.preventDefault()
  const f = e.target
  f.querySelector('small').textContent =
    `“${f.querySelector('input').value}”로 시작하는 예시입니다. 실제 제품에서는 입력을 보존한 채 로그인으로 이어집니다.`
})
render()
