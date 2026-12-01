import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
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

afterEach(() => {
  cleanup()
})
