import Link from 'next/link'
import GoogleLoginButton from './GoogleLoginButton'

type LoginScreenProps = { isSend: boolean; hasOAuthError: boolean; destination?: string }
export default function LoginScreen({ isSend, hasOAuthError, destination }: LoginScreenProps) {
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
          <h2 className="font-semibold">질문은 그대로 이어갈 수 있어요</h2>
          <p id="auth-notice" className="mt-2 text-sm leading-7 text-[var(--gg-muted)]">
            {isSend
              ? 'Google 로그인 후 작성한 질문을 한 번 전송하고 답변을 이어가요.'
              : 'Google 로그인 후 질문만 복원해요. 전송 버튼을 누르기 전에는 보내지 않아요.'}
          </p>
        </div>
        <GoogleLoginButton
          hasOAuthError={hasOAuthError}
          isSend={isSend}
          destination={destination}
        />
        <Link
          href="/"
          className="mt-4 flex min-h-12 items-center justify-center rounded-lg border border-[var(--gg-border)] px-4 font-medium text-[var(--gg-muted)] hover:bg-white"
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
