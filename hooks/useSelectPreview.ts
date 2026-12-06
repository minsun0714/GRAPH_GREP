'use client'
import { useState } from 'react'
export function useSelectPreview() {
  const [value, setValue] = useState('')
  const [requiredValue, setRequiredValue] = useState('')
  return { value, handleChange: setValue, requiredValue, handleRequiredChange: setRequiredValue }
}
