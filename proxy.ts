import { safeWorkspacePath } from '@/hooks/wiki/navigation'
import { auth } from '@/lib/auth'
import { NextResponse } from 'next/server'

const PUBLIC_PAGES = new Set(['/', '/login'])

// auth(callback) wraps our function and injects req.auth (session | null)
export const proxy = auth(function (req) {
  const { pathname } = req.nextUrl

  // API routes handle their own auth checks
  if (pathname.startsWith('/api/')) return NextResponse.next()

  // Redirect unauthenticated users from protected pages
  if (!req.auth && !PUBLIC_PAGES.has(pathname)) {
    const login = new URL('/login', req.url)
    const destination = safeWorkspacePath(`${pathname}${req.nextUrl.search}`)
    if (destination) {
      login.searchParams.set('intent', 'restore')
      login.searchParams.set('returnTo', destination)
    }
    return NextResponse.redirect(login)
  }

  return NextResponse.next()
})

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|public/).*)'],
}
