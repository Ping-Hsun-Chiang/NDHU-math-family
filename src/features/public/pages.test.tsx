import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as api from '@/features/public/api'
import { FAMILY_A, JUNIOR_1, JUNIOR_2, ME, SENIOR } from '@/test/fixtures'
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
    fetchPhotoUrls: vi.fn(),
  }
})

beforeEach(() => {
  vi.mocked(api.fetchStats).mockResolvedValue({
    familyCount: 3,
    memberCount: 1234,
    yearCount: 14,
    yearMin: 100,
    yearMax: 113,
    relationshipCount: 987,
  })
  vi.mocked(api.fetchFamilies).mockResolvedValue([FAMILY_A])
  vi.mocked(api.fetchLatestMembers).mockResolvedValue([ME, JUNIOR_1])
  vi.mocked(api.fetchMembers).mockResolvedValue({
    members: [ME],
    total: 30,
    page: 1,
    pageSize: 24,
  })
  vi.mocked(api.fetchMember).mockResolvedValue(ME)
  vi.mocked(api.fetchMemberRelations).mockResolvedValue({
    seniors: [SENIOR],
    juniors: [JUNIOR_1, JUNIOR_2],
  })
  vi.mocked(api.fetchPhotoUrls).mockResolvedValue({})
})

describe('HomePage', () => {
  it('shows statistics from the database', async () => {
    renderRoute('/')
    expect(await screen.findByText('1,234')).toBeVisible()
    expect(screen.getByText('987')).toBeVisible()
    expect(screen.getByText('100–113 級')).toBeVisible()
  })

  it('lists the newest members with links to their profiles', async () => {
    renderRoute('/')
    const link = await screen.findByRole('link', { name: /林本人/ })
    expect(link).toHaveAttribute('href', `/members/${ME.id}`)
  })

  it('shows an error state when data cannot load', async () => {
    vi.mocked(api.fetchStats).mockRejectedValue(new Error('network'))
    renderRoute('/')
    expect(await screen.findByText('資料載入失敗')).toBeVisible()
  })
})

describe('FamiliesPage', () => {
  it('renders family cards with counts and a tree link', async () => {
    renderRoute('/families')
    expect(await screen.findByText('數論家')).toBeVisible()
    expect(screen.getByText(/4 位成員/)).toBeVisible()
    expect(screen.getByText(/110–112 級/)).toBeVisible()
    expect(screen.getByRole('link', { name: /查看族譜/ })).toHaveAttribute(
      'href',
      `/tree/${FAMILY_A.id}`,
    )
  })
})

describe('MemberDirectoryPage', () => {
  it('passes filters from the URL to the query', async () => {
    renderRoute(`/members?q=林&year=111&family=${FAMILY_A.id}&sort=name_asc&page=2`)
    await screen.findByText('林本人')
    expect(api.fetchMembers).toHaveBeenLastCalledWith({
      search: '林',
      year: 111,
      familyId: FAMILY_A.id,
      sort: 'name_asc',
      page: 2,
      pageSize: 24,
    })
  })

  it('debounces name search into the query', async () => {
    const user = userEvent.setup()
    renderRoute('/members')
    await screen.findByText('林本人')
    await user.type(screen.getByLabelText('姓名'), '黃')
    await waitFor(() => {
      expect(api.fetchMembers).toHaveBeenLastCalledWith(expect.objectContaining({ search: '黃' }))
    })
  })

  it('paginates', async () => {
    const user = userEvent.setup()
    renderRoute('/members')
    await screen.findByText('第 1 / 2 頁', { exact: false })
    await user.click(screen.getByRole('button', { name: /下一頁/ }))
    await waitFor(() => {
      expect(api.fetchMembers).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }))
    })
  })

  it('shows an empty state', async () => {
    vi.mocked(api.fetchMembers).mockResolvedValue({
      members: [],
      total: 0,
      page: 1,
      pageSize: 24,
    })
    renderRoute('/members?q=不存在')
    expect(await screen.findByText('找不到符合條件的系友')).toBeVisible()
  })
})

describe('MemberProfilePage', () => {
  it('shows profile, multiple juniors and the tree locator', async () => {
    renderRoute(`/members/${ME.id}`)
    expect(await screen.findByRole('heading', { level: 1, name: '林本人' })).toBeVisible()
    expect(screen.getByText('111 級')).toBeVisible()
    expect(screen.getByText('大家好，我是林本人。')).toBeVisible()

    const seniors = (await screen.findByText('直屬學長姐')).closest('[data-slot="card"]')
    const juniors = screen.getByText('直屬學弟妹').closest('[data-slot="card"]')
    if (!(seniors instanceof HTMLElement) || !(juniors instanceof HTMLElement)) {
      throw new Error('relation cards not found')
    }
    expect(within(seniors).getByRole('link', { name: /陳學長/ })).toHaveAttribute(
      'href',
      `/members/${SENIOR.id}`,
    )
    expect(within(juniors).getAllByRole('link')).toHaveLength(2)
    expect(screen.getByRole('link', { name: /在族譜中查看/ })).toHaveAttribute(
      'href',
      `/tree/${FAMILY_A.id}?focus=${ME.id}`,
    )
  })

  it('handles members without known relationships', async () => {
    vi.mocked(api.fetchMemberRelations).mockResolvedValue({ seniors: [], juniors: [] })
    renderRoute(`/members/${ME.id}`)
    expect(await screen.findByText('尚未登錄直屬學長姐。')).toBeVisible()
    expect(screen.getByText('尚未登錄直屬學弟妹。')).toBeVisible()
  })
})
