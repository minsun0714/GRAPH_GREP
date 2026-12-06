'use client'
import { useWikiReader } from './useWikiReader'
import { useWikiNavigation } from './useWikiNavigation'
import { wikiApiAdapter } from './wiki/apiAdapter'
import type { WikiSelection } from './wiki/contracts'
export function useWikiCreateAction(selection: WikiSelection) {
  const model = useWikiReader(selection, wikiApiAdapter)
  const navigation = useWikiNavigation()
  const ongoing = model.job?.status === 'pending' || model.job?.status === 'running'
  async function handleCreate() {
    if (ongoing || model.wiki) {
      navigation.handleOpen(selection)
      return
    }
    const job = await model.handleGenerate()
    if (job) navigation.handleOpen(selection)
  }
  return {
    handleCreate,
    ongoing,
    busy: model.busy,
    error: model.error,
    failed: model.job?.status === 'failed',
  }
}
