import Link from 'next/link'
import GoogleLoginButton from './GoogleLoginButton'

type LoginScreenProps = { isSend: boolean; hasOAuthError: boolean; destination?: string }
export default function LoginScreen({ isSend, hasOAuthError, destination }: LoginScreenProps) {
  const isWorkspaceReturn = Boolean(destination && !destination.includes('handoff='))
  let heading = '배운 내용을 내 지식으로 모으세요'
  let noticeTitle = '질문은 그대로 이어갈 수 있어요'
  let notice = 'Google 로그인 후 질문만 복원해요. 전송 버튼을 누르기 전에는 보내지 않아요.'
  if (isSend) {
    heading = '질문을 이어가려면 로그인해 주세요'
    notice = 'Google 로그인 후 작성한 질문을 한 번 전송하고 답변을 이어가요.'
  } else if (isWorkspaceReturn) {
    heading = '학습을 이어가려면 로그인해 주세요'
    noticeTitle = '로그인 후 보던 페이지로 돌아가요'
    notice =
      '위키와 그래프는 내 계정에서만 볼 수 있어요. 로그인만으로 질문 전송이나 위키 보완이 실행되지는 않아요.'
  }
  return (
    <main className="gg-system flex min-h-dvh flex-col bg-[var(--gg-ground)] px-6 text-[var(--gg-text)]">
      <header className="mx-auto w-full max-w-7xl py-6">
        <Link href="/" className="text-xl font-bold">
          GraphGrep.
        </Link>
      </header>
      <section className="mx-auto my-auto w-full max-w-md py-12">
        <h1 className="text-2xl leading-snug font-semibold">{heading}</h1>
        <p className="mt-5 leading-8 text-[var(--gg-muted)]">
          로그인하면 대화와 연결된 개념을 나만의 공간에 쌓을 수 있어요.
        </p>
        <div className="my-8 border-y border-[var(--gg-border)] py-6">
          <h2 className="font-semibold">{noticeTitle}</h2>
          <p id="auth-notice" className="mt-2 text-sm leading-7 text-[var(--gg-muted)]">
            {notice}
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
