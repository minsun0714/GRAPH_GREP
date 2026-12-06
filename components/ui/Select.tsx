'use client'
import { useId } from 'react'
import * as SelectPrimitive from '@radix-ui/react-select'

export type SelectOption = { value: string; label: string; disabled?: boolean }
export type SelectProps = {
  portalContainer?: HTMLElement | null
  id?: string
  name?: string
  label: string
  value: string
  options: readonly SelectOption[]
  onValueChange: (value: string) => void
  placeholder?: string
  disabled?: boolean
  required?: boolean
  error?: string
  description?: string
  emptyLabel?: string
  allowClear?: boolean
  clearLabel?: string
  className?: string
}
function Chevron({ up = false }: { up?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={up ? 'rotate-180' : ''}
    >
      <path d="m6 9 6 6 6-6" />
    </svg>
  )
}
export default function Select({
  portalContainer,
  id,
  name,
  label,
  value,
  options,
  onValueChange,
  placeholder = '선택해 주세요',
  disabled = false,
  required = false,
  error,
  description,
  emptyLabel = '선택 가능한 항목이 없어요',
  allowClear = false,
  clearLabel = '선택 해제',
  className = '',
}: SelectProps) {
  const generatedId = useId()
  const triggerId = id ?? generatedId
  const helpId = `${triggerId}-help`
  const clearValue = `${generatedId}-clear`
  const items = options.filter((option) => option.value !== '')
  const empty = items.length === 0
  const help = error || description
  return (
    <div className={`min-w-0 ${className}`}>
      <label htmlFor={triggerId} className="mb-2 block text-sm font-medium text-[var(--gg-muted)]">
        {label}
        {required && <span aria-hidden="true"> *</span>}
      </label>
      <SelectPrimitive.Root
        name={name}
        value={value}
        onValueChange={(next) => onValueChange(next === clearValue ? '' : next)}
        disabled={disabled || empty}
        required={required}
      >
        <SelectPrimitive.Trigger
          id={triggerId}
          aria-invalid={Boolean(error)}
          aria-describedby={help ? helpId : undefined}
          className={`group flex min-h-12 w-full items-center gap-3 rounded-lg border bg-white px-4 py-3 text-base text-[var(--gg-text)] transition-colors hover:border-[var(--gg-accent)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--gg-accent)] disabled:cursor-not-allowed disabled:bg-[var(--gg-ground)] disabled:text-[var(--gg-muted)] data-[placeholder]:text-[var(--gg-muted)] data-[state=open]:border-[var(--gg-accent)] motion-reduce:transition-none ${error ? 'border-[#a33c36]' : 'border-[var(--gg-border)]'}`}
        >
          <span className="min-w-0 flex-1 truncate text-left">
            <SelectPrimitive.Value placeholder={empty ? emptyLabel : placeholder} />
          </span>
          <SelectPrimitive.Icon className="shrink-0 text-[var(--gg-muted)] transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none">
            <Chevron />
          </SelectPrimitive.Icon>
        </SelectPrimitive.Trigger>
        <SelectPrimitive.Portal container={portalContainer ?? undefined}>
          <SelectPrimitive.Content
            position="popper"
            sideOffset={6}
            collisionPadding={12}
            collisionBoundary={portalContainer ?? undefined}
            align="start"
            className="gg-system z-50 max-h-[min(20rem,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border border-[var(--gg-border)] bg-white p-1 text-[var(--gg-text)]"
          >
            <SelectPrimitive.ScrollUpButton className="flex h-8 items-center justify-center bg-white text-[var(--gg-muted)]">
              <Chevron up />
            </SelectPrimitive.ScrollUpButton>
            <SelectPrimitive.Viewport>
              {allowClear && !required && <SelectItem value={clearValue} label={clearLabel} />}
              {items.map((option) => (
                <SelectItem key={option.value} {...option} />
              ))}
            </SelectPrimitive.Viewport>
            <SelectPrimitive.ScrollDownButton className="flex h-8 items-center justify-center bg-white text-[var(--gg-muted)]">
              <Chevron />
            </SelectPrimitive.ScrollDownButton>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
      {help && (
        <p
          id={helpId}
          role={error ? 'alert' : undefined}
          className={`mt-2 text-sm leading-6 ${error ? 'text-[#a33c36]' : 'text-[var(--gg-muted)]'}`}
        >
          {help}
        </p>
      )}
    </div>
  )
}
function SelectItem({ value, label, disabled }: SelectOption) {
  return (
    <SelectPrimitive.Item
      value={value}
      disabled={disabled}
      textValue={label}
      className="relative flex min-h-11 cursor-pointer items-center rounded-lg py-3 pr-10 pl-3 text-sm leading-6 wrap-anywhere whitespace-normal outline-none! select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[highlighted]:bg-[var(--gg-ground)] data-[highlighted]:outline-none data-[state=checked]:bg-[var(--gg-selection)] data-[state=checked]:font-medium data-[state=checked]:text-[var(--gg-accent)]"
    >
      <SelectPrimitive.ItemText>{label}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="absolute right-3 flex items-center text-[var(--gg-accent)]">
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
      </SelectPrimitive.ItemIndicator>
    </SelectPrimitive.Item>
  )
}
