import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { auth } from '@/lib/auth'
import { prisma } from '@/lib/db'
import { DRAFT_COOKIE } from '@/lib/draft-token'

function isSameOrigin(req: Request): boolean {
  const origin = req.headers.get('origin')
  if (!origin) return false
  const url = new URL(req.url)
  return origin === `${url.protocol}//${url.host}`
}

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }

  return NextResponse.json(
    {
      data: {
        id: session.user.id,
        name: session.user.name ?? null,
        image: session.user.image ?? null,
      },
    },
    { headers: { 'Cache-Control': 'no-store' } }
  )
}

export async function DELETE(req: Request) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: '잘못된 요청', code: 'VALIDATION_ERROR' }, { status: 400 })
  }

  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: '인증 필요', code: 'UNAUTHENTICATED' }, { status: 401 })
  }

  try {
    await prisma.user.delete({ where: { id: session.user.id } })

    const cookieStore = await cookies()
    cookieStore.delete('authjs.session-token')
    cookieStore.delete('__Secure-authjs.session-token')
    cookieStore.delete('authjs.csrf-token')
    cookieStore.delete(DRAFT_COOKIE)

    return new Response(null, { status: 204 })
  } catch {
    return NextResponse.json({ error: '서버 오류', code: 'INTERNAL_ERROR' }, { status: 500 })
  }
}
