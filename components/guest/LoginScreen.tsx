import Link from 'next/link'
import GoogleLoginButton from './GoogleLoginButton'

type LoginScreenProps = { isSend: boolean; hasOAuthError: boolean; destination?: string }
export default function LoginScreen({ isSend, hasOAuthError, destination }: LoginScreenProps) {
  const isWorkspaceReturn = Boolean(destination && !destination.includes('handoff='))
  let heading = '배운 내용을 내 지식으로 모으세요'
  let notice = '로그인 후 대화 내용은 그대로 이어가요.'
  if (isSend) {
    heading = '질문을 이어가려면 로그인해 주세요'
    notice = '로그인 후 작성한 질문을 한 번 전송해요. 전송 전까지 아무것도 보내지 않아요.'
  } else if (isWorkspaceReturn) {
    heading = '학습을 이어가려면 로그인해 주세요'
    notice =
      '위키와 그래프는 내 계정에서만 볼 수 있어요. 로그인만으로 질문 전송이나 위키 보완은 실행되지 않아요.'
  }
  return (
    <main className="gg-system bg-gg-ground text-gg-text flex min-h-dvh flex-col px-6">
      <header className="mx-auto w-full max-w-7xl py-6">
        <Link href="/" className="text-xl leading-none font-bold">
          GraphGrep.
        </Link>
      </header>
      <section className="mx-auto my-auto w-full max-w-md py-12">
        <h1 className="text-3xl leading-tight font-semibold">{heading}</h1>
        <div className="mt-10 flex flex-col">
          <GoogleLoginButton
            hasOAuthError={hasOAuthError}
            isSend={isSend}
            destination={destination}
          />
          <p id="auth-notice" className="text-gg-muted mt-3 text-sm leading-6">
            {notice}
          </p>
        </div>
      </section>
    </main>
  )
}
