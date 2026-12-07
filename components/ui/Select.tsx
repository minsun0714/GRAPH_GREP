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
      <label htmlFor={triggerId} className="text-gg-muted mb-2 block text-sm font-medium">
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
          className={`group text-gg-text hover:border-gg-accent focus-visible:outline-gg-accent disabled:bg-gg-ground disabled:text-gg-muted data-[placeholder]:text-gg-muted data-[state=open]:border-gg-accent bg-gg-surface flex min-h-12 w-full items-center gap-3 rounded-lg border px-4 py-3 text-base transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 disabled:cursor-not-allowed motion-reduce:transition-none ${error ? 'border-gg-error' : 'border-gg-border'}`}
        >
          <span className="min-w-0 flex-1 truncate text-left">
            <SelectPrimitive.Value placeholder={empty ? emptyLabel : placeholder} />
          </span>
          <SelectPrimitive.Icon className="text-gg-muted shrink-0 transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none">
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
            className="gg-system border-gg-border text-gg-text bg-gg-surface z-50 max-h-[min(20rem,var(--radix-select-content-available-height))] w-[var(--radix-select-trigger-width)] max-w-[calc(100vw-1.5rem)] overflow-hidden rounded-xl border p-1"
          >
            <SelectPrimitive.ScrollUpButton className="text-gg-muted bg-gg-surface flex h-8 items-center justify-center">
              <Chevron up />
            </SelectPrimitive.ScrollUpButton>
            <SelectPrimitive.Viewport>
              {allowClear && !required && <SelectItem value={clearValue} label={clearLabel} />}
              {items.map((option) => (
                <SelectItem key={option.value} {...option} />
              ))}
            </SelectPrimitive.Viewport>
            <SelectPrimitive.ScrollDownButton className="text-gg-muted bg-gg-surface flex h-8 items-center justify-center">
              <Chevron />
            </SelectPrimitive.ScrollDownButton>
          </SelectPrimitive.Content>
        </SelectPrimitive.Portal>
      </SelectPrimitive.Root>
      {help && (
        <p
          id={helpId}
          role={error ? 'alert' : undefined}
          className={`mt-2 text-sm leading-6 ${error ? 'text-gg-error' : 'text-gg-muted'}`}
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
      className="data-[highlighted]:bg-gg-ground data-[state=checked]:bg-gg-selection data-[state=checked]:text-gg-accent relative flex min-h-11 cursor-pointer items-center rounded-lg py-3 pr-10 pl-3 text-sm leading-6 wrap-anywhere whitespace-normal outline-none! select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-45 data-[highlighted]:outline-none data-[state=checked]:font-medium"
    >
      <SelectPrimitive.ItemText>{label}</SelectPrimitive.ItemText>
      <SelectPrimitive.ItemIndicator className="text-gg-accent absolute right-3 flex items-center">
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
