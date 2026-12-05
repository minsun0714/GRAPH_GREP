import Link from 'next/link'
import Button from '@/components/ui/Button'

type LoginScreenProps = { isSend: boolean }
export default function LoginScreen({ isSend }: LoginScreenProps) {
  return (
    <main className="gg-system flex min-h-dvh flex-col bg-[var(--gg-ground)] px-6 text-[var(--gg-text)]">
      <header className="mx-auto w-full max-w-7xl py-6">
        <Link href="/" className="text-xl font-bold">
          GraphGrep.
        </Link>
      </header>
      <section className="mx-auto my-auto w-full max-w-md py-12">
        <h1 className="text-2xl leading-snug font-semibold">
          {isSend ? '질문을 이어가려면 로그인해 주세요' : '배운 내용을 내 지식으로 모으세요'}
        </h1>
        <p className="mt-5 leading-8 text-[var(--gg-muted)]">
          로그인하면 대화와 연결된 개념을 나만의 공간에 쌓을 수 있어요.
        </p>
        <div className="my-8 border-y border-[var(--gg-border)] py-6">
          <h2 className="font-semibold">로그인 연결을 준비하고 있어요</h2>
          <p id="auth-notice" className="mt-2 text-sm leading-7 text-[var(--gg-muted)]">
            현재는 체험 화면만 제공해요. 실제 Google 인증과 질문 전송은 아직 지원하지 않아요.
            체험에서 작성한 질문은 이 탭에 임시 보관돼요.
          </p>
        </div>
        <Button
          disabled
          aria-describedby="auth-notice"
          className="min-h-12 w-full"
          variant="secondary"
        >
          Google로 계속하기 · 준비 중
        </Button>
        <Link
          href="/"
          className="mt-4 flex min-h-12 items-center justify-center rounded-lg bg-[var(--gg-accent)] px-4 font-semibold text-white hover:bg-[var(--gg-accent-hover)]"
        >
          체험으로 돌아가기
        </Link>
        <p className="mt-5 text-center text-sm text-[var(--gg-muted)]">
          돌아가도 질문은 전송되지 않아요.
        </p>
      </section>
    </main>
  )
}
