import { z } from 'zod'
export const graphReturnSchema = z.object({
  chosen: z.array(z.string()),
  view: z
    .object({
      positions: z.record(z.string(), z.object({ x: z.number().finite(), y: z.number().finite() })),
      viewport: z
        .object({ x: z.number().finite(), y: z.number().finite(), zoom: z.number().positive() })
        .optional(),
    })
    .optional(),
})
export const graphReturnKey = (sessionId: string) => `graphgrep:graph-return:${sessionId}`
