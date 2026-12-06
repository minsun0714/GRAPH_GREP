export default function WikiIndex() {
  return (
    <section
      tabIndex={-1}
      className="flex min-h-0 flex-1 flex-col items-center justify-center px-8 text-center"
    >
      <h2 className="text-xl font-semibold">읽을 위키를 선택해 주세요</h2>
      <p className="mt-3 text-sm leading-7 text-[var(--gg-muted)]">
        왼쪽에서 위키를 찾고, 이곳에서 이어서 읽으세요.
      </p>
    </section>
  )
}
