'use client'
import { useState } from 'react'
import * as Select from '@radix-ui/react-select'
import { useTopics, useTopicFilter } from '@/hooks/useTopics'

type Topic = { id: string; name: string }
/** Topics stay in place while background classification adds new ones. */
export default function TopicSelect({
  dark = false,
  className = '',
}: {
  dark?: boolean
  className?: string
}) {
  const topics = useTopics()
  const { selected, select } = useTopicFilter()
  const data = topics.data?.data
  const [ordered, setOrdered] = useState<Topic[]>(data ?? [])
  const [source, setSource] = useState(data)
  if (source !== data) {
    setSource(data)
    const current = new Map((data ?? []).map((topic) => [topic.id, topic]))
    setOrdered([
      ...ordered.filter((topic) => current.has(topic.id)).map((topic) => current.get(topic.id)!),
      ...(data ?? []).filter((topic) => !ordered.some((old) => old.id === topic.id)),
    ])
  }
  if (!ordered.length && !selected) return null
  const all = '__all_topics__'
  const items = [{ id: all, name: '전체 주제' }, ...ordered]
  // Keep an unknown URL filter visible and clearable while its label is unavailable.
  if (selected && !ordered.some((topic) => topic.id === selected))
    items.push({ id: selected, name: '선택한 주제' })
  return (
    <nav
      aria-label="주제별 보기"
      className={`${className} min-w-0 ${dark ? 'w-48 max-w-full' : 'w-full'}`}
    >
      <Select.Root
        value={selected || all}
        onValueChange={(value) => select(value === all ? '' : value)}
      >
        <Select.Trigger
          aria-label="주제 선택"
          className={`flex min-h-11 w-full items-center justify-between gap-3 rounded-lg border px-3 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 ${dark ? 'bg-gg-canvas border-white/20 text-white/90 hover:border-white/40 focus-visible:outline-white' : 'border-gg-border text-gg-text focus-visible:outline-gg-accent hover:border-gg-accent bg-gg-surface'}`}
        >
          <span className="min-w-0 truncate text-left">
            <Select.Value />
          </span>
          <Select.Icon className="shrink-0">
            <Chevron />
          </Select.Icon>
        </Select.Trigger>
        <Select.Portal>
          <Select.Content
            position="popper"
            align="start"
            sideOffset={6}
            collisionPadding={12}
            className={`gg-system z-50 max-h-[min(20rem,var(--radix-select-content-available-height))] w-[max(14rem,var(--radix-select-trigger-width))] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl p-1 shadow-lg ${dark ? 'bg-gg-surface text-white' : 'text-gg-text bg-gg-surface'}`}
          >
            <Select.ScrollUpButton className="flex h-7 items-center justify-center">
              <span className="rotate-180">
                <Chevron />
              </span>
            </Select.ScrollUpButton>
            <Select.Viewport>
              {items.map((topic) => (
                <Select.Item
                  key={topic.id}
                  value={topic.id}
                  textValue={topic.name}
                  className={`relative flex min-h-11 cursor-pointer items-center rounded-lg py-2 pr-9 pl-3 text-sm outline-none! data-[state=checked]:font-semibold ${dark ? 'data-[highlighted]:bg-white/10' : 'data-[highlighted]:bg-gg-ground'}`}
                >
                  <Select.ItemText>
                    <span className="wrap-anywhere">{topic.name}</span>
                  </Select.ItemText>
                  <Select.ItemIndicator className="absolute right-3">
                    <svg
                      aria-hidden="true"
                      width="16"
                      height="16"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="m5 12 4 4L19 6" />
                    </svg>
                  </Select.ItemIndicator>
                </Select.Item>
              ))}
            </Select.Viewport>
            <Select.ScrollDownButton className="flex h-7 items-center justify-center">
              <Chevron />
            </Select.ScrollDownButton>
          </Select.Content>
        </Select.Portal>
      </Select.Root>
    </nav>
  )
}
function Chevron() {
  return (
    <svg
      aria-hidden="true"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}
