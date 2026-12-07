'use client'
import Link from 'next/link'
import Select from '@/components/ui/Select'
import { useSelectPreview } from '@/hooks/useSelectPreview'
const OPTIONS = [
  { value: 'react', label: 'React 상태와 렌더링' },
  { value: 'disabled', label: '준비 중인 대화', disabled: true },
  { value: 'network', label: '네트워크와 HTTP' },
  {
    value: 'long',
    label:
      '아주 긴 대화 제목에서도 어떤 내용을 선택하는지 끝까지 읽을 수 있도록 여러 줄로 표시하는 출처 대화',
  },
  ...Array.from({ length: 24 }, (_, index) => ({
    value: `source-${index}`,
    label: `출처 대화 ${index + 1}`,
  })),
]
export default function SelectPreview() {
  const model = useSelectPreview()
  return (
    <main className="gg-system bg-gg-surface min-h-dvh px-6 py-10 text-[var(--gg-text)]">
      <div className="mx-auto max-w-xl space-y-8">
        <Link href="/wiki" className="text-sm text-[var(--gg-accent)] underline">
          내 위키로
        </Link>
        <div>
          <h1 className="text-2xl font-semibold">Select 컴포넌트</h1>
          <p className="mt-3 text-sm leading-7 text-[var(--gg-muted)]">
            현재 제품의 v0.1 토큰을 사용하는 공통 선택 입력입니다.
          </p>
        </div>
        <Select
          label="출처 선택"
          value={model.value}
          onValueChange={model.handleChange}
          options={OPTIONS}
          allowClear
          description="방향키로 이동하고 Enter로 선택해 보세요."
        />
        <p role="status">선택 값: {model.value || '없음'}</p>
        <Select
          label="사용할 수 없는 선택"
          value="react"
          onValueChange={model.handleChange}
          options={OPTIONS}
          disabled
        />
        <Select label="출처가 없는 선택" value="" onValueChange={model.handleChange} options={[]} />
        <Select
          label="필수 출처"
          value={model.requiredValue}
          onValueChange={model.handleRequiredChange}
          options={OPTIONS}
          required
          error={model.requiredValue ? undefined : '출처를 하나 선택해 주세요.'}
        />
      </div>
    </main>
  )
}
