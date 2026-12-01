import '@testing-library/jest-dom/vitest'
import { cleanup, configure } from '@testing-library/react'
import { afterEach, vi } from 'vitest'

// jsdom does not implement scrolling; React Router's ScrollRestoration calls it.
Object.defineProperty(window, 'scrollTo', { value: vi.fn(), writable: true })

// Browser APIs used by Radix UI (select, checkbox) that jsdom lacks.
globalThis.ResizeObserver = vi.fn(function ResizeObserverStub() {
  return { observe: vi.fn(), unobserve: vi.fn(), disconnect: vi.fn() }
})
Element.prototype.hasPointerCapture = () => false
Element.prototype.releasePointerCapture = () => undefined
Element.prototype.scrollIntoView = () => undefined

// Lazy routes can take over a second to load when every test file runs in parallel.
configure({ asyncUtilTimeout: 3000 })

afterEach(() => {
  cleanup()
})
