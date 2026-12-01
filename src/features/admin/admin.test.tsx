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
}))
vi.mock('@/features/public/api', async (importOriginal) => ({
  ...(await importOriginal<typeof publicApi>()),
  fetchMembersByIds: vi.fn(),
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

    await user.click(screen.getByRole('button', { name: '標記為已處理' }))
    await waitFor(() => {
      expect(adminApi.setFeedbackStatus).toHaveBeenCalledWith('fb-1', 'done', ADMIN_ID)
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
