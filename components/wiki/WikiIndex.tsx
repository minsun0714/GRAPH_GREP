export default function WikiIndex() {
  return (
    <section
      tabIndex={-1}
      className="flex min-h-0 flex-1 flex-col items-center justify-center px-8 text-center"
    >
      <h2 className="text-xl font-semibold">위키를 선택해 주세요</h2>
      <p className="text-gg-muted mt-3 max-w-xs text-sm leading-7">
        왼쪽 목록에서 개념을 고르면 여기에 펼쳐져요.
        <br />
        대화에서 답변이 쌓이면 위키가 채워져요.
      </p>
    </section>
  )
}
