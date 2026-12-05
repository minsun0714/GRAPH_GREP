// 테스트용 더미 환경변수. lib/auth.ts는 테스트에서 vi.mock으로 대체되므로
// 실제 Google 자격증명 없이도 모듈 로드 가능.
process.env.GOOGLE_CLIENT_ID ??= 'test-google-client-id'
process.env.GOOGLE_CLIENT_SECRET ??= 'test-google-client-secret'
process.env.AUTH_SECRET ??= 'test-auth-secret-must-be-32-chars!!'
process.env.AI_PROVIDER ??= 'openai'
process.env.AI_MODEL ??= 'gpt-4o-mini'
process.env.AI_EXTRACT_MODEL ??= 'gpt-4o-mini'
