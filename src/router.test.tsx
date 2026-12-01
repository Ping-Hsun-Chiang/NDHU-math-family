import { render, screen } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { describe, expect, it } from 'vitest'

import { routes } from '@/router'

function renderAt(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  render(<RouterProvider router={router} />)
  return router
}

describe('routes', () => {
  it('renders the home page inside the app shell', async () => {
    renderAt('/')
    expect(await screen.findByRole('heading', { level: 1, name: '東華應數家族族譜' })).toBeVisible()
    expect(screen.getByRole('navigation', { name: '主要導覽' })).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
  })

  it.each([
    ['/families', '家族'],
    ['/tree', '家族族譜'],
    ['/tree/some-family-id', '家族族譜'],
    ['/members', '系友名錄'],
    ['/members/some-member-id', '系友資料'],
    ['/login', '系友登入'],
    ['/auth/callback', '登入驗證'],
    ['/portal', '系友中心'],
    ['/admin', '管理後台'],
  ])('lazy-loads %s', async (path, heading) => {
    renderAt(path)
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeVisible()
  })

  it('shows a 404 page for unknown paths', async () => {
    renderAt('/does-not-exist')
    expect(await screen.findByRole('heading', { name: '找不到這個頁面' })).toBeVisible()
  })

  it('marks the active navigation link', async () => {
    renderAt('/members')
    await screen.findByRole('heading', { level: 1, name: '系友名錄' })
    const nav = screen.getByRole('navigation', { name: '主要導覽' })
    const active = nav.querySelector('[aria-current="page"]')
    expect(active).toHaveTextContent('系友名錄')
  })
})
