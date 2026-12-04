import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as adminApi from '@/features/admin/admin-api'
import type { FeedbackRow } from '@/features/admin/admin-api'
import { changedFields } from '@/features/admin/log-utils'
import * as authApi from '@/features/auth/api'
import * as publicApi from '@/features/public/api'
import { ME } from '@/test/fixtures'
import { fakeSession, renderRoute } from '@/test/render'

vi.mock('@/features/auth/api', async (importOriginal) => ({
  ...(await importOriginal<typeof authApi>()),
  fetchIsAdmin: vi.fn(),
}))
vi.mock('@/features/admin/admin-api', async (importOriginal) => ({
  ...(await importOriginal<typeof adminApi>()),
  fetchAdminOverview: vi.fn(),
  fetchFeedback: vi.fn(),
  setFeedbackStatus: vi.fn(),
  deleteFeedback: vi.fn(),
  fetchMemberById: vi.fn(),
  fetchAllFamilies: vi.fn(),
  fetchMemberLinks: vi.fn(),
  moveMemberFamily: vi.fn(),
  saveRelationship: vi.fn(),
  saveMember: vi.fn(),
}))
vi.mock('@/features/public/api', async (importOriginal) => ({
  ...(await importOriginal<typeof publicApi>()),
  fetchMembersByIds: vi.fn(),
  fetchMembers: vi.fn(),
}))

const ADMIN_ID = 'c0000000-0000-4000-8000-0000000000ad'

const FEEDBACK: FeedbackRow = {
  id: 'fb-1',
  sender_name: '學妹',
  contact: 'junior@example.test',
  member_id: ME.id,
  message: '林本人應該是 112 級',
  status: 'new',
  created_at: '2026-12-02T00:00:00Z',
  handled_at: null,
  handled_by: null,
}

beforeEach(() => {
  vi.mocked(authApi.fetchIsAdmin).mockResolvedValue(true)
  vi.mocked(adminApi.fetchAdminOverview).mockResolvedValue({
    newFeedback: 3,
    members: 1000,
    families: 4,
    relationships: 1025,
  })
  vi.mocked(adminApi.fetchFeedback).mockResolvedValue([FEEDBACK])
  vi.mocked(adminApi.setFeedbackStatus).mockResolvedValue()
  vi.mocked(publicApi.fetchMembersByIds).mockResolvedValue([ME])
})

describe('admin area', () => {
  it('blocks signed-in accounts that are not admins', async () => {
    vi.mocked(authApi.fetchIsAdmin).mockResolvedValue(false)
    renderRoute('/admin', { session: fakeSession(ADMIN_ID) })
    expect(await screen.findByText('沒有權限')).toBeVisible()
    expect(adminApi.fetchAdminOverview).not.toHaveBeenCalled()
  })

  it('shows counts on the overview', async () => {
    renderRoute('/admin', { session: fakeSession(ADMIN_ID) })
    expect((await screen.findByText('未處理的留言')).closest('a')).toHaveAttribute(
      'href',
      '/admin/feedback',
    )
    expect(screen.getByText('1,000')).toBeVisible()
    expect(screen.getByText('1,025')).toBeVisible()
  })

  it('lists feedback with the related member and marks it handled', async () => {
    const user = userEvent.setup()
    renderRoute('/admin/feedback', { session: fakeSession(ADMIN_ID) })
    expect(await screen.findByText('林本人應該是 112 級')).toBeVisible()
    expect(screen.getByText('junior@example.test')).toBeVisible()
    expect(await screen.findByText(/林本人（111 級・數論家）/)).toBeVisible()
    expect(screen.getByRole('link', { name: '修改此人資料' })).toHaveAttribute(
      'href',
      `/admin/members/${ME.id}`,
    )

    await user.click(screen.getByRole('button', { name: '標記為已處理' }))
    await waitFor(() => {
      expect(adminApi.setFeedbackStatus).toHaveBeenCalledWith('fb-1', 'done', ADMIN_ID)
    })
  })
})

describe('member edit page', () => {
  const FAMILIES: adminApi.FamilyRow[] = [1, 2].map((n) => ({
    id: `f0000000-0000-4000-8000-00000000000${String(n)}`,
    position: n,
    name: `第 ${String(n)} 家`,
    description: null,
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  }))
  const ROW: adminApi.MemberRow = {
    id: ME.id,
    name: ME.name,
    student_year: 111,
    family_id: FAMILIES[0]?.id ?? '',
    created_at: '2026-12-01T00:00:00Z',
    updated_at: '2026-12-01T00:00:00Z',
  }
  const PLAN: adminApi.MovePlan = {
    family: { id: FAMILIES[1]?.id ?? '', name: '第 2 家', position: 2 },
    moved: [
      { id: ME.id, name: '林本人', student_year: 111 },
      { id: 'j1', name: '黃學妹', student_year: 112 },
    ],
    removed: [
      {
        senior_id: 's1',
        senior_name: '陳學長',
        senior_year: 110,
        junior_id: ME.id,
        junior_name: '林本人',
        junior_year: 111,
      },
    ],
  }

  beforeEach(() => {
    vi.mocked(adminApi.fetchMemberById).mockResolvedValue(ROW)
    vi.mocked(adminApi.fetchAllFamilies).mockResolvedValue(FAMILIES)
    vi.mocked(adminApi.fetchMemberLinks).mockResolvedValue({
      seniors: [
        {
          relationshipId: 'e1',
          member: { id: 's1', name: '陳學長', student_year: 110, family_id: ROW.family_id },
        },
      ],
      juniors: [
        {
          relationshipId: 'e2',
          member: { id: 'j1', name: '黃學妹', student_year: 112, family_id: ROW.family_id },
        },
      ],
    })
    vi.mocked(adminApi.moveMemberFamily).mockResolvedValue(PLAN)
    vi.mocked(adminApi.saveRelationship).mockResolvedValue()
    vi.mocked(adminApi.saveMember).mockResolvedValue('new-id')
  })

  it('replaces a direct senior with another existing member', async () => {
    const user = userEvent.setup()
    const OTHER = { ...ME, id: 's2', name: '王學姊', studentYear: 110, familyId: ROW.family_id }
    vi.mocked(publicApi.fetchMembers).mockResolvedValue({
      members: [OTHER],
      total: 1,
      page: 1,
      pageSize: 8,
    })
    renderRoute(`/admin/members/${ME.id}`, { session: fakeSession(ADMIN_ID) })
    await user.click(await screen.findByRole('button', { name: '修改直屬學長姐陳學長' }))
    await user.type(screen.getByLabelText('把「陳學長」改成'), '王')
    await user.click(await screen.findByRole('option', { name: /王學姊/ }))
    await user.click(screen.getByRole('button', { name: '確認修改' }))
    await waitFor(() => {
      expect(adminApi.saveRelationship).toHaveBeenCalledWith({
        id: 'e1',
        seniorId: 's2',
        juniorId: ME.id,
      })
    })
  })

  it('creates a new member as a direct junior', async () => {
    const user = userEvent.setup()
    vi.mocked(publicApi.fetchMembers).mockResolvedValue({
      members: [],
      total: 0,
      page: 1,
      pageSize: 8,
    })
    renderRoute(`/admin/members/${ME.id}`, { session: fakeSession(ADMIN_ID) })
    await user.type(await screen.findByLabelText('新增直屬學弟妹（同家族）'), '新學弟')
    await user.click(await screen.findByRole('button', { name: '新增「新學弟」為新系友' }))
    expect(screen.getByLabelText('級別', { exact: true })).toHaveValue('112')
    await user.click(screen.getAllByRole('button', { name: '新增' }).at(-1)!)
    await waitFor(() => {
      expect(adminApi.saveMember).toHaveBeenCalledWith(undefined, {
        name: '新學弟',
        student_year: 112,
        family_id: ROW.family_id,
      })
    })
    expect(adminApi.saveRelationship).toHaveBeenCalledWith({
      id: undefined,
      seniorId: ME.id,
      juniorId: 'new-id',
    })
  })

  it('shows direct seniors and juniors', async () => {
    renderRoute(`/admin/members/${ME.id}`, { session: fakeSession(ADMIN_ID) })
    expect(await screen.findByRole('heading', { level: 1, name: '編輯：林本人' })).toBeVisible()
    expect(screen.getByRole('link', { name: /陳學長/ })).toHaveAttribute(
      'href',
      '/admin/members/s1',
    )
    expect(screen.getByRole('link', { name: /黃學妹/ })).toHaveAttribute(
      'href',
      '/admin/members/j1',
    )
  })

  it('previews a family move before applying it', async () => {
    const user = userEvent.setup()
    renderRoute(`/admin/members/${ME.id}`, { session: fakeSession(ADMIN_ID) })
    await user.click(await screen.findByRole('combobox', { name: '搬到' }))
    await user.click(await screen.findByRole('option', { name: '第 2 家' }))
    await user.click(screen.getByRole('button', { name: '預覽搬移' }))

    expect(await screen.findByText(/林本人（111 級）、黃學妹（112 級）/)).toBeVisible()
    expect(screen.getByText(/陳學長（110 級）→ 林本人/)).toBeVisible()
    expect(adminApi.moveMemberFamily).toHaveBeenLastCalledWith(ME.id, PLAN.family.id, true)

    await user.click(screen.getByRole('button', { name: '確認搬移' }))
    await waitFor(() => {
      expect(adminApi.moveMemberFamily).toHaveBeenLastCalledWith(ME.id, PLAN.family.id, false)
    })
  })
})

describe('changedFields', () => {
  it('ignores bookkeeping columns', () => {
    expect(
      changedFields({
        old_data: { name: 'a', updated_at: 'x', student_year: 110 },
        new_data: { name: 'b', updated_at: 'y', student_year: 110 },
      }),
    ).toEqual(['name'])
  })
})
