// Public, synthetic example only. Never mixed with personal wiki data.
export const example = {
  question: '브라우저에 주소를 입력하면 어떤 일이 일어나나요?',
  introduction:
    'HTTPS로 웹 페이지를 여는 과정을 따라가 볼게요. 여기서는 TCP를 사용하는 HTTP/1.1과 HTTP/2를 기준으로 설명합니다.',
  concepts: [
    {
      id: 'dns',
      name: 'DNS',
      heading: '도메인 이름에서 IP 주소로',
      content:
        '브라우저는 먼저 캐시를 확인하고, 필요한 경우 DNS 조회로 도메인에 해당하는 IP 주소를 찾습니다. 사람이 읽는 주소를 서버에 접근할 수 있는 주소로 바꾸는 과정이에요.',
      code: 'example.com → IP 주소',
      x: 25,
      y: 22,
    },
    {
      id: 'tcp',
      name: 'TCP',
      heading: '데이터를 주고받을 연결 만들기',
      content:
        'IP 주소를 찾으면 서버와 TCP 연결을 맺습니다. 3-way handshake로 연결을 준비하고, 순서가 바뀌거나 빠진 데이터를 확인해 안정적으로 전달합니다.',
      code: 'SYN → SYN-ACK → ACK',
      x: 72,
      y: 40,
    },
    {
      id: 'tls',
      name: 'TLS',
      heading: '연결을 암호화하고 서버 확인하기',
      content:
        'HTTPS에서는 TLS 핸드셰이크로 서버 인증서를 확인하고 암호화에 사용할 키를 합의합니다. 이후 HTTP 요청과 응답을 암호화해 전달합니다.',
      code: 'HTTPS = HTTP over TLS',
      x: 27,
      y: 62,
    },
    {
      id: 'http',
      name: 'HTTP',
      heading: '문서를 요청하고 응답 받기',
      content:
        '브라우저는 HTTP 요청을 보내고 서버는 상태 코드와 응답 본문을 반환합니다. 브라우저는 HTML을 해석하고 필요한 CSS, JavaScript, 이미지를 요청해 화면을 그립니다. HTTP/3는 TCP 대신 QUIC을 사용합니다.',
      code: 'GET / HTTP/1.1',
      x: 72,
      y: 82,
    },
  ],
  edges: [
    { source: 'dns', target: 'tcp', label: '주소 확인 후 연결' },
    { source: 'tcp', target: 'tls', label: '연결 위에서 암호화' },
    { source: 'tls', target: 'http', label: '요청·응답 보호' },
  ],
} as const
export type ExampleConcept = (typeof example.concepts)[number]
