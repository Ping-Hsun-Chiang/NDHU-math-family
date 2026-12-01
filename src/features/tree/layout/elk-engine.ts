import ELK from 'elkjs/lib/elk-api'
import elkWorkerUrl from 'elkjs/lib/elk-worker.min.js?url'

import type { ElkEngine } from '@/features/tree/layout/computeLayout'

let engine: ElkEngine | null = null

/**
 * ELK running inside a Web Worker so large layouts never block scrolling,
 * typing or zooming on the main thread.
 */
export function getElkEngine(): ElkEngine {
  engine ??= new ELK({
    workerFactory: () => new Worker(elkWorkerUrl),
  })
  return engine
}
