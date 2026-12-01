import { screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as api from '@/features/public/api'
import { FAMILY_A, ME } from '@/test/fixtures'
import { renderRoute } from '@/test/render'

vi.mock('@/features/public/api', async (importOriginal) => {
  const original = await importOriginal<typeof api>()
  return {
    ...original,
    fetchStats: vi.fn(),
    fetchFamilies: vi.fn(),
    fetchLatestMembers: vi.fn(),
    fetchMembers: vi.fn(),
    fetchMember: vi.fn(),
    fetchMemberRelations: vi.fn(),
    fetchFamilyGraph: vi.fn(),
    fetchPhotoUrls: vi.fn(),
  }
})

beforeEach(() => {
  vi.mocked(api.fetchStats).mockResolvedValue({
    familyCount: 1,
    memberCount: 4,
    yearCount: 3,
    yearMin: 110,
    yearMax: 112,
    relationshipCount: 3,
  })
  vi.mocked(api.fetchFamilies).mockResolvedValue([FAMILY_A])
  vi.mocked(api.fetchLatestMembers).mockResolvedValue([ME])
  vi.mocked(api.fetchMembers).mockResolvedValue({
    members: [ME],
    total: 1,
    page: 1,
    pageSize: 24,
  })
  vi.mocked(api.fetchMember).mockResolvedValue(null)
  vi.mocked(api.fetchMemberRelations).mockResolvedValue({ seniors: [], juniors: [] })
  vi.mocked(api.fetchFamilyGraph).mockResolvedValue({ members: [], relationships: [] })
  vi.mocked(api.fetchPhotoUrls).mockResolvedValue({})
})

describe('routes', () => {
  it('renders the home page inside the app shell', async () => {
    renderRoute('/')
    expect(await screen.findByRole('heading', { level: 1, name: '東華應數家族族譜' })).toBeVisible()
    expect(screen.getByRole('navigation', { name: '主要導覽' })).toBeInTheDocument()
    expect(screen.getByRole('contentinfo')).toBeInTheDocument()
  })

  it.each([
    ['/families', '家族'],
    ['/members', '系友名錄'],
    ['/login', '系友登入'],
  ])('lazy-loads %s', async (path, heading) => {
    renderRoute(path)
    expect(await screen.findByRole('heading', { level: 1, name: heading })).toBeVisible()
  })

  it('sends signed-out visitors from the portal to the login page', async () => {
    const { router } = renderRoute('/portal')
    expect(await screen.findByRole('heading', { level: 1, name: '系友登入' })).toBeVisible()
    expect(router.state.location.pathname).toBe('/login')
    expect(router.state.location.search).toBe('?next=%2Fportal')
  })

  it('sends signed-out visitors from the admin area to the login page', async () => {
    const { router } = renderRoute('/admin/reviews')
    expect(await screen.findByRole('heading', { level: 1, name: '系友登入' })).toBeVisible()
    expect(router.state.location.search).toBe('?next=%2Fadmin%2Freviews')
  })

  it('shows not-found state for an unknown member', async () => {
    renderRoute('/members/a0000000-0000-4000-8000-0000000000ff')
    expect(await screen.findByText('找不到這位系友')).toBeVisible()
  })

  it('shows a 404 page for unknown paths', async () => {
    renderRoute('/does-not-exist')
    expect(await screen.findByRole('heading', { name: '找不到這個頁面' })).toBeVisible()
  })

  it('marks the active navigation link', async () => {
    renderRoute('/members')
    await screen.findByRole('heading', { level: 1, name: '系友名錄' })
    const nav = screen.getByRole('navigation', { name: '主要導覽' })
    expect(nav.querySelector('[aria-current="page"]')).toHaveTextContent('系友名錄')
  })
})
