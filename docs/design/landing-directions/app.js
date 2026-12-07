const configs = {
  library: {
    name: '편집자의 서재',
    title: '대화를 펼치면,<br>나만의 지식이<br><em>남습니다.</em>',
    label: '대화에서 시작하는 기술 지식의 서재',
    desc: 'AI와 나눈 기술 대화를 개념 그래프와 위키로.<br> 다시 읽고 싶은 지식만 골라, 당신의 서재에 남기세요.',
  },
  map: {
    name: '개념의 노선도',
    title: '배운 개념 사이에<br><em>길을 만드세요.</em>',
    label: '흩어진 기술 개념을 하나의 지도로',
    desc: 'AI와 대화하고, 개념 사이의 연결을 발견하세요.<br> 선택한 개념은 내 그래프와 위키에 함께 남습니다.',
  },
  bench: {
    name: '연구자의 작업대',
    title: '대화의 다음은,<br><em>연결된 지식.</em>',
    label: '질문에서 시작해, 이해로 이어지는 작업 공간',
    desc: 'AI 답변 속 개념을 연결하고, 필요한 지식을 남기세요.<br> 대화는 그래프가 되고, 다시 펼쳐 읽을 위키가 됩니다.',
  },
}
const concepts = {
  React: '컴포넌트로 사용자 인터페이스를 만드는 라이브러리입니다.',
  컴포넌트: '화면의 한 부분을 독립적으로 표현하는 UI 단위입니다.',
  상태: '컴포넌트가 기억하는 데이터입니다. 상태가 바뀌면 React는 새로운 화면을 계산합니다.',
  렌더링: '컴포넌트를 호출해 화면에 표시할 내용을 계산하는 과정입니다.',
  useState: '컴포넌트에 상태를 추가하고 업데이트하는 React Hook입니다.',
}
const points = [
  ['React', 15, 48],
  ['컴포넌트', 42, 22],
  ['상태', 45, 66],
  ['렌더링', 76, 28],
  ['useState', 80, 76],
]
const qs = new URLSearchParams(location.search)
let direction = configs[qs.get('direction')] ? qs.get('direction') : 'library',
  screen = ['landing', 'chat', 'wiki', 'graph'].includes(qs.get('screen'))
    ? qs.get('screen')
    : 'landing',
  selected = '상태'
const icon = (name) => {
  const paths = {
    menu: 'M4 6h16M4 12h16M4 18h16',
    user: 'M8 8a4 4 0 1 0 8 0a4 4 0 1 0-8 0M4 21v-2a8 8 0 0 1 16 0v2',
    exit: 'M10 4H4v16h6M13 7l5 5-5 5M8 12h12',
    graph:
      'M6 6l12 5-10 8M6 6l2 13M3 6a3 3 0 1 0 6 0a3 3 0 1 0-6 0M15 11a3 3 0 1 0 6 0a3 3 0 1 0-6 0M5 19a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
    chat: 'M4 4h16v12H9l-5 4z',
    wiki: 'M4 4h7l1 2 1-2h7v16h-7l-1 1-1-1H4zM12 6v15',
    arrow: 'M5 12h14M13 6l6 6-6 6',
  }
  return `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true">${(
    paths[name] || paths.graph
  )
    .split(/(?=M)/)
    .map((p) => `<path d="${p}"/>`)
    .join('')}</svg>`
}
const brand = () =>
  `<a class="brand" href="?direction=${direction}&screen=landing">${icon('graph')}GraphGrep<span class="brand-dot">.</span></a>`
function graph() {
  return `<div class="graph" aria-label="React 개념 연결 예시"><svg class="edges" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path d="M15 48L42 22L76 28M15 48L45 66L80 76M45 66L76 28"/></svg>${points.map(([name, x, y]) => `<button class="node ${selected === name ? 'selected' : ''}" style="--x:${x}%;--y:${y}%" data-node="${name}" aria-pressed="${selected === name}"><span class="station"></span>${name}</button>`).join('')}<span class="relation r1">구성</span><span class="relation r2">변경 시</span></div>`
}
function note() {
  return `<article class="note"><div class="eyebrow">나의 위키 <span>React · 프론트엔드</span></div><h2>${selected}<span class="note-marker">↗</span></h2><p>${concepts[selected]}</p><div class="note-foot">${icon('chat')} React의 상태와 렌더링 이해하기</div></article>`
}
function demo() {
  if (direction === 'library')
    return `<div class="library-demo"><div class="annotation">한 번의 대화에서 꺼낸 지식</div>${note()}${graph()}<small>개념을 눌러 연결된 내용을 읽어보세요.</small></div>`
  if (direction === 'map')
    return `<div class="map-demo"><div class="demo-heading"><span>React를 이해하는 다섯 개의 개념</span><small>개념을 눌러보세요 ↘</small></div><div class="map-content">${graph()}${note()}</div></div>`
  return `<div class="bench-demo"><div class="bench-tabs"><button data-stage="chat">01 대화</button><button class="active" data-stage="graph">02 연결</button><button data-stage="wiki">03 기록</button><small>예시 작업 공간</small></div><div id="bench-stage"><div class="question-strip">“상태가 바뀌면 왜 다시 렌더링돼?”</div><div class="bench-content">${graph()}${note()}</div></div></div>`
}
function landing() {
  const c = configs[direction]
  return `<div class="landing"><header>${brand()}<button class="login" data-screen="chat">예시 체험 ${icon('arrow')}</button></header><section class="hero"><div class="hero-copy"><p class="eyebrow">${c.label}</p><h1>${c.title}</h1><p class="intro">${c.desc}</p><button class="primary" data-screen="chat">질문에서 시작하기 ${icon('arrow')}</button><p class="cta-caption">먼저 아래 예시에서 연결된 지식을 살펴보세요.</p></div>${demo()}</section><section class="how"><div><p class="eyebrow">대화에서 지식으로</p><h2>복사해 두는 대신,<br>이어지는 지식으로.</h2></div><ol><li><strong>궁금한 것을 질문하세요.</strong><p>기술 개념을 AI와 대화하며 알아갑니다.</p></li><li><strong>대화의 연결을 발견하세요.</strong><p>그래프 보기를 누르면 대화 속 개념과 관계를 정리합니다.</p></li><li><strong>남길 개념만 고르세요.</strong><p>내 그래프와 위키에 함께 저장하고, 원래 대화도 다시 찾아갑니다.</p></li></ol></section><footer>${brand()}<span>질문은 지나가도, 이해는 남도록.</span></footer></div>`
}
function chatBody() {
  return `<div class="page-title"><h1>React의 상태와<br>렌더링 이해하기</h1><button aria-label="대화 관리" data-info="대화 관리 메뉴의 위치를 확인하는 시안입니다.">⋮</button></div><button class="graph-cta" data-screen="graph">${icon('graph')} 대화의 그래프 보기</button><div class="conversation"><p class="user-message">상태가 바뀌면 왜 다시 렌더링돼?</p><div class="answer"><span class="eyebrow">GraphGrep</span><p>React는 <strong>현재 상태에 맞는 화면</strong>을 보여주기 위해 컴포넌트를 다시 호출해요.</p><h3>화면을 다시 그리는 건가요?</h3><p>렌더링은 다음 화면을 <em>계산하는 과정</em>이에요. 실제 DOM에는 이전 결과와 달라진 부분만 반영해요.</p><div class="code">setCount(count + 1);<br><span>// 새 상태로 다음 화면을 계산해요.</span></div></div></div><form class="composer"><label class="sr-only" for="question">이어지는 질문</label><input id="question" placeholder="이어서 질문해 보세요"><button aria-label="예시 질문 보내기">↑</button></form>`
}
function wikiBody() {
  return `<div class="page-title"><h1>${selected}</h1><button aria-label="위키 관리" data-info="위키 관리 메뉴의 위치를 확인하는 시안입니다.">⋮</button></div><div class="wiki-meta">방금 업데이트 <button aria-label="원본 대화 보기" data-screen="chat">${icon('chat')}</button></div><div class="tags"><span>React</span><span>프론트엔드</span></div><article class="wiki-body"><p class="lead">${concepts[selected]}</p><h2>화면과 데이터를 연결하기</h2><p>사용자가 버튼을 누르거나 입력하면 상태가 달라집니다. React는 이 변화를 바탕으로 다음 화면을 계산합니다.</p><blockquote>상태는 지금의 데이터이고,<br>렌더링은 그 데이터를 화면으로 옮기는 과정입니다.</blockquote><h2>함께 이해할 개념</h2><button class="related" data-node="useState">useState <span>상태를 선언하고 변경하기 ↗</span></button><button class="related" data-node="렌더링">렌더링 <span>다음 화면 계산하기 ↗</span></button></article>`
}
function product() {
  return `<div class="product-stage"><p class="preview-caption">${configs[direction].name} · 모바일 제품 적용 시안</p><div class="phone"><header class="mobile-header"><button aria-label="목록 열기" data-list>${icon('menu')}</button>${brand()}<button aria-label="계정" data-info="디자인 시안 · 예시 계정입니다.">${icon('user')}</button><button aria-label="로그아웃" data-info="로그인하지 않은 비교용 시안입니다.">${icon('exit')}</button></header><div class="phone-scroll">${screen === 'chat' ? chatBody() : screen === 'wiki' ? wikiBody() : `<div class="page-title"><h1>내 지식의 연결</h1></div><p class="graph-sub">React · 다섯 개의 개념</p>${graph()}${note()}<button class="read-wiki" data-screen="wiki">이 개념의 위키 읽기 ${icon('arrow')}</button>`}</div><nav class="bottom-nav" aria-label="제품 메뉴">${[
    ['chat', '대화'],
    ['wiki', '내 위키'],
    ['graph', '전체 그래프'],
  ]
    .map(
      ([id, label]) =>
        `<button data-screen="${id}" ${screen === id ? 'aria-current="page"' : ''}>${icon(id)}${label}</button>`
    )
    .join(
      ''
    )}</nav></div><p class="preview-caption">색상 · 서체 · 읽기 밀도 · 탐색의 일관성을 비교해 보세요.</p></div>`
}
function render() {
  document.body.dataset.direction = direction
  document.body.dataset.screen = screen
  document.querySelector('#directions').innerHTML = Object.entries(configs)
    .map(
      ([key, c], i) =>
        `<button data-direction="${key}" aria-pressed="${direction === key}"><b>${'ABC'[i]}</b> ${c.name}</button>`
    )
    .join('')
  document.querySelector('#screen').value = screen
  document.querySelector('#app').innerHTML = screen === 'landing' ? landing() : product()
  history.replaceState(null, '', `?direction=${direction}&screen=${screen}`)
}
function go(s) {
  screen = s
  render()
  window.scrollTo(0, 0)
}
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.dataset.direction) {
    direction = b.dataset.direction
    render()
  }
  if (b.dataset.screen) go(b.dataset.screen)
  if (b.dataset.node) {
    selected = b.dataset.node
    render()
    document.querySelector(`[data-node="${selected}"]`)?.focus({ preventScroll: true })
  }
  if (b.dataset.stage) {
    document.querySelectorAll('[data-stage]').forEach((x) => x.classList.toggle('active', x === b))
    document.querySelector('#bench-stage').innerHTML =
      b.dataset.stage === 'graph'
        ? `<div class="question-strip">“상태가 바뀌면 왜 다시 렌더링돼?”</div><div class="bench-content">${graph()}${note()}</div>`
        : b.dataset.stage === 'wiki'
          ? note()
          : `<div class="stage-chat"><p class="user-message">상태가 바뀌면 왜 다시 렌더링돼?</p><h2>현재 데이터에 맞는 화면을 계산해요.</h2><p>React는 상태가 변경되면 컴포넌트를 다시 호출합니다. 이 과정이 렌더링이에요.</p><button class="primary" data-stage="graph">개념 연결 보기 →</button></div>`
  }
  if (b.hasAttribute('data-list')) {
    document.querySelector('.phone-scroll').innerHTML =
      `<div class="page-title"><h1>${screen === 'wiki' ? '내 위키' : '대화 목록'}</h1><button data-screen="${screen}" aria-label="목록 닫기">×</button></div><button class="related" data-screen="${screen}">React의 상태와 렌더링 이해하기 <span>방금 전</span></button>`
  }
  if (b.dataset.info) showToast(b.dataset.info)
})
document.querySelector('#screen').addEventListener('change', (e) => go(e.target.value))
document.addEventListener('submit', (e) => {
  e.preventDefault()
  showToast('예시 화면입니다. 질문을 전송하거나 저장하지 않아요.')
})
function showToast(message) {
  document.querySelector('.toast')?.remove()
  const t = document.createElement('div')
  t.className = 'toast'
  t.setAttribute('role', 'status')
  t.textContent = message
  document.body.append(t)
  setTimeout(() => t.remove(), 3500)
}
render()
