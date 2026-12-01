import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as adminApi from '@/features/admin/admin-api'
import type { MemberRow } from '@/features/admin/admin-api'
import { changedFields } from '@/features/admin/log-utils'
import * as authApi from '@/features/auth/api'
import type { MyAccount } from '@/features/auth/api'
import { FAMILY_A, ME } from '@/test/fixtures'
import { fakeSession, renderRoute } from '@/test/render'

vi.mock('@/features/auth/api', async (importOriginal) => ({
  ...(await importOriginal<typeof authApi>()),
  fetchMyAccount: vi.fn(),
}))
vi.mock('@/features/admin/admin-api', async (importOriginal) => ({
  ...(await importOriginal<typeof adminApi>()),
  fetchAdminOverview: vi.fn(),
  fetchAccounts: vi.fn(),
  fetchAllFamilies: vi.fn(),
  fetchBindingReviews: vi.fn(),
  fetchProfileReviews: vi.fn(),
  fetchRelationshipReviews: vi.fn(),
  fetchMembersByIdsAdmin: vi.fn(),
  reviewRequest: vi.fn(),
}))

const ADMIN_ID = 'c0000000-0000-4000-8000-0000000000ad'
const REQUESTER_ID = 'c0000000-0000-4000-8000-000000000002'

const ADMIN: MyAccount = {
  user_id: ADMIN_ID,
  email: 'admin@example.test',
  email_confirmed: true,
  role: 'super_admin',
  is_super_admin: true,
  is_verified_member: false,
  member: null,
}

const MEMBER_ROW: MemberRow = {
  id: ME.id,
  name: ME.name,
  student_year: 111,
  family_id: FAMILY_A.id,
  auth_user_id: REQUESTER_ID,
  photo_url: null,
  introduction: null,
  show_photo: false,
  show_introduction: false,
  is_active: true,
  version: 4,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  deleted_at: null,
}

function profileRequest(version: number): adminApi.ProfileReviewItem {
  return {
    kind: 'profile',
    id: 'req-1',
    requesterId: REQUESTER_ID,
    memberId: ME.id,
    requestType: 'name',
    currentData: { name: ME.name, version },
    proposedData: { name: '林新名' },
    reason: '改名了',
    status: 'pending',
    reviewerNote: null,
    reviewedAt: null,
    createdAt: '2026-12-01T00:00:00Z',
  }
}

beforeEach(() => {
  vi.mocked(authApi.fetchMyAccount).mockResolvedValue(ADMIN)
  vi.mocked(adminApi.fetchAdminOverview).mockResolvedValue({
    pendingBindings: 1,
    pendingProfiles: 2,
    pendingRelationships: 3,
    members: 100,
    inactiveMembers: 4,
    families: 5,
    relationships: 90,
  })
  vi.mocked(adminApi.fetchAccounts).mockResolvedValue([
    {
      user_id: REQUESTER_ID,
      email: 'me@example.test',
      email_confirmed_at: '2026-12-01T00:00:00Z',
      created_at: '2026-12-01T00:00:00Z',
      last_sign_in_at: null,
      role: 'verified_member',
      member_id: ME.id,
      member_name: ME.name,
    },
  ])
  vi.mocked(adminApi.fetchAllFamilies).mockResolvedValue([
    {
      id: FAMILY_A.id,
      name: FAMILY_A.name,
      description: null,
      is_active: true,
      created_at: '',
      updated_at: '',
    },
  ])
  vi.mocked(adminApi.fetchProfileReviews).mockResolvedValue([profileRequest(4)])
  vi.mocked(adminApi.fetchBindingReviews).mockResolvedValue([])
  vi.mocked(adminApi.fetchRelationshipReviews).mockResolvedValue([])
  vi.mocked(adminApi.fetchMembersByIdsAdmin).mockResolvedValue([MEMBER_ROW])
  vi.mocked(adminApi.reviewRequest).mockResolvedValue()
})

describe('admin area', () => {
  it('blocks signed-in users who are not super admin', async () => {
    vi.mocked(authApi.fetchMyAccount).mockResolvedValue({
      ...ADMIN,
      role: 'verified_member',
      is_super_admin: false,
    })
    renderRoute('/admin', { session: fakeSession(ADMIN_ID) })
    expect(await screen.findByText('沒有權限')).toBeVisible()
    expect(adminApi.fetchAdminOverview).not.toHaveBeenCalled()
  })

  it('shows pending counts on the overview', async () => {
    renderRoute('/admin', { session: fakeSession(ADMIN_ID) })
    expect(await screen.findByRole('heading', { name: '系統總覽' })).toBeVisible()
    expect((await screen.findByText('身分認領')).closest('a')).toHaveAttribute(
      'href',
      '/admin/reviews?tab=binding',
    )
    expect(screen.getByText('90')).toBeVisible()
  })

  it('shows requester, current data and proposal, then approves', async () => {
    const user = userEvent.setup()
    renderRoute('/admin/reviews', { session: fakeSession(ADMIN_ID) })
    expect(await screen.findByText('個人資料修改：林本人')).toBeVisible()
    expect(screen.getByText('me@example.test')).toBeVisible()
    expect(screen.getByText('林新名')).toBeVisible()
    expect(screen.getByText('申請原因：改名了')).toBeVisible()

    await user.click(screen.getByRole('button', { name: '核准' }))
    await waitFor(() => {
      expect(adminApi.reviewRequest).toHaveBeenCalledWith('profile', 'req-1', 'approve', '')
    })
  })

  it('requires a note to reject', async () => {
    const user = userEvent.setup()
    renderRoute('/admin/reviews', { session: fakeSession(ADMIN_ID) })
    await user.click(await screen.findByRole('button', { name: '拒絕' }))
    expect(screen.getByText('拒絕或退回補件時必須填寫審核備註')).toBeVisible()
    expect(adminApi.reviewRequest).not.toHaveBeenCalled()

    await user.type(screen.getByLabelText('審核備註'), '查無此人')
    await user.click(screen.getByRole('button', { name: '拒絕' }))
    await waitFor(() => {
      expect(adminApi.reviewRequest).toHaveBeenCalledWith('profile', 'req-1', 'reject', '查無此人')
    })
  })

  it('warns when official data changed after the request', async () => {
    vi.mocked(adminApi.fetchProfileReviews).mockResolvedValue([profileRequest(2)])
    renderRoute('/admin/reviews', { session: fakeSession(ADMIN_ID) })
    expect(await screen.findByText('正式資料在申請後已被修改')).toBeVisible()
  })
})

describe('changedFields', () => {
  it('ignores bookkeeping columns', () => {
    expect(
      changedFields({
        old_data: { name: 'a', version: 1, updated_at: 'x', student_year: 110 },
        new_data: { name: 'b', version: 2, updated_at: 'y', student_year: 110 },
      }),
    ).toEqual(['name'])
  })
})
