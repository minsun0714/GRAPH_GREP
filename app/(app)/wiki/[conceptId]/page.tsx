import WikiDocument from '@/components/wiki/WikiDocument'
type WikiPageProps = { params: Promise<{ conceptId: string }> }
export default async function WikiPage({ params }: WikiPageProps) {
  const { conceptId } = await params
  return <WikiDocument conceptId={conceptId} />
}
