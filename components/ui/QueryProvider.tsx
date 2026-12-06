'use client'
import { useState, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { createQueryClient } from '@/lib/query/client'

type QueryProviderProps = { children: ReactNode }
export default function QueryProvider({ children }: QueryProviderProps) {
  const [client] = useState(createQueryClient)
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>
}
