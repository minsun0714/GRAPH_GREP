// API_SPEC §3 공통 DTO. DB 테이블과 1:1 대응하지 않음.

export type Session = {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  activeGenerationId: string | null
  lastGenerationId: string | null // 새로고침 후 재시도용
}

export type Message = {
  id: string
  sessionId: string
  role: 'user' | 'assistant'
  content: string
  createdAt: string
}

export type GenerationStatus = 'queued' | 'streaming' | 'completed' | 'failed' | 'cancelled'

export type Generation = {
  id: string
  sessionId: string
  userMessageId: string
  assistantMessageId: string | null
  status: GenerationStatus
  errorCode: string | null
  createdAt: string
  updatedAt: string
}

export type Draft = {
  id: string
  question: string
  intent: 'send' | 'restore'
  status: 'pending' | 'sent'
  expiresAt: string
  delivery: { sessionId: string; userMessageId: string; generationId: string } | null
}

// 제품 전용 SSE 이벤트 (AI SDK UIMessageStream과 다른 포맷)
export type SseAccepted = {
  sessionId: string
  generationId: string
  userMessageId: string
}

export type SseDelta = {
  generationId: string
  seq: number
  text: string
}

// Chat completion does not extract concepts. Kept nullable for wire compatibility; currently null.
export type SseCompleted = {
  generationId: string
  assistantMessageId: string
  extractionId: string | null
}

export type SseFailed = {
  generationId: string
  code: string
  message: string
}

export type SseCancelled = {
  generationId: string
}

// ④ 개념 추출·세션 그래프

export type ExtractionStatus = 'pending' | 'running' | 'done' | 'failed'

export type Extraction = {
  id: string
  sessionId: string
  assistantMessageId: string
  status: ExtractionStatus
  errorCode: string | null
}

export type Source = {
  sessionId: string
  sessionTitle: string
  messageId: string | null
}

export type WikiTarget = {
  conceptId: string
  wikiId: string
  sectionKey: string | null
  reason: 'explicit-section' | 'session-source' | 'first-section' | 'empty-document'
}

export type GraphNode = {
  knowledgeStatus?: 'pending' | 'running' | 'failed' | 'ready'
  saved?: boolean
  id: string
  name: string
  description: string
  position: { x: number; y: number } | null
  wikiTarget: WikiTarget | null
}

export type RelationLabel =
  'extends' | 'uses' | 'implements' | 'is-a' | 'part-of' | 'requires' | 'enables'

export type GraphEdge = {
  saved?: boolean
  id: string
  source: string
  target: string
  label: RelationLabel
  direction: 'directed' | 'undirected'
  sourceType: 'extracted' | 'inferred'
}

export type Graph = {
  unprocessedCount?: number
  revision: string
  nodes: GraphNode[]
  edges: GraphEdge[]
  extractions: Extraction[]
}

export type ConceptDetail = {
  id: string
  name: string
  description: string
  sources: Source[]
  wikiTarget: WikiTarget | null
}

// ⑤ 위키

export type WikiJobStatus = 'pending' | 'running' | 'completed' | 'failed'
export type WikiJobResult = 'created' | 'updated' | 'unchanged'

export type WikiJob = {
  id: string
  conceptId: string
  sessionId: string
  status: WikiJobStatus
  result: WikiJobResult | null
  wikiId: string | null
  errorCode: string | null
}

export type WikiSummary = {
  id: string
  conceptId: string
  title: string
  updatedAt: string
}

export type WikiSectionDto = {
  id: string
  stableKey: string
  heading: string
  content: string
  order: number
  sources: Source[]
}

export type Wiki = WikiSummary & {
  tags?: { id: string; name: string }[]
  revision: string
  sections: WikiSectionDto[]
  sources: Source[]
  target: WikiTarget
  sourceState: 'available' | 'none'
}
