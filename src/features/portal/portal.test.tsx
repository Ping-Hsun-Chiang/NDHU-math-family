import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as authApi from '@/features/auth/api'
import type { MyAccount } from '@/features/auth/api'
import * as bindingApi from '@/features/portal/binding-api'
import { buildProposal } from '@/features/portal/profile-proposal'
import * as requestApi from '@/features/portal/request-api'
import { relationshipProblem } from '@/features/portal/request-api'
import * as publicApi from '@/features/public/api'
import { FAMILY_A, JUNIOR_1, ME, SENIOR } from '@/test/fixtures'
import { fakeSession, renderRoute } from '@/test/render'

vi.mock('@/features/auth/api', async (importOriginal) => ({
  ...(await importOriginal<typeof authApi>()),
  fetchMyAccount: vi.fn(),
}))
vi.mock('@/features/portal/binding-api', async (importOriginal) => ({
  ...(await importOriginal<typeof bindingApi>()),
  fetchMyBindingRequests: vi.fn(),
  submitBindingRequest: vi.fn(),
}))
vi.mock('@/features/portal/request-api', async (importOriginal) => ({
  ...(await importOriginal<typeof requestApi>()),
  fetchMyMemberRequests: vi.fn(),
  fetchMyRelationshipRequests: vi.fn(),
  submitMemberChangeRequest: vi.fn(),
  submitRelationshipChangeRequest: vi.fn(),
}))
vi.mock('@/features/public/api', async (importOriginal) => ({
  ...(await importOriginal<typeof publicApi>()),
  fetchFamilies: vi.fn(),
  fetchMember: vi.fn(),
  fetchMemberRelations: vi.fn(),
  fetchMemberEdges: vi.fn(),
  fetchMembers: vi.fn(),
  fetchMembersByIds: vi.fn(),
  fetchPhotoUrls: vi.fn(),
}))

const MEMBER = {
  id: ME.id,
  name: ME.name,
  student_year: ME.studentYear,
  family_id: FAMILY_A.id,
  family_name: FAMILY_A.name,
  photo_url: null,
  introduction: null,
  show_photo: false,
  show_introduction: false,
  version: 3,
}

const VERIFIED: MyAccount = {
  user_id: 'c0000000-0000-4000-8000-000000000002',
  email: 'me@example.test',
  email_confirmed: true,
  role: 'verified_member',
  is_super_admin: false,
  is_verified_member: true,
  member: MEMBER,
}

const UNVERIFIED: MyAccount = {
  ...VERIFIED,
  role: null,
  is_verified_member: false,
  member: null,
}

beforeEach(() => {
  vi.mocked(publicApi.fetchFamilies).mockResolvedValue([FAMILY_A])
  vi.mocked(publicApi.fetchMember).mockResolvedValue(ME)
  vi.mocked(publicApi.fetchMemberRelations).mockResolvedValue({ seniors: [SENIOR], juniors: [] })
  vi.mocked(publicApi.fetchMemberEdges).mockResolvedValue([
    { id: 'r1', seniorId: SENIOR.id, juniorId: ME.id, familyId: FAMILY_A.id },
  ])
  vi.mocked(publicApi.fetchMembers).mockResolvedValue({
    members: [JUNIOR_1],
    total: 1,
    page: 1,
    pageSize: 8,
  })
  vi.mocked(publicApi.fetchMembersByIds).mockResolvedValue([])
  vi.mocked(publicApi.fetchPhotoUrls).mockResolvedValue({})
  vi.mocked(requestApi.fetchMyMemberRequests).mockResolvedValue([])
  vi.mocked(requestApi.fetchMyRelationshipRequests).mockResolvedValue([])
  vi.mocked(requestApi.submitMemberChangeRequest).mockResolvedValue('req-1')
  vi.mocked(requestApi.submitRelationshipChangeRequest).mockResolvedValue('req-2')
  vi.mocked(bindingApi.fetchMyBindingRequests).mockResolvedValue([])
  vi.mocked(bindingApi.submitBindingRequest).mockResolvedValue('bind-1')
})

describe('buildProposal', () => {
  it('sends only the fields that changed', () => {
    expect(
      buildProposal(MEMBER, {
        name: ' 林本人 ',
        studentYear: '112',
        familyId: FAMILY_A.id,
        introduction: '  哈囉 ',
        showPhoto: false,
        showIntroduction: true,
        photoPath: null,
      }),
    ).toEqual({ student_year: 112, introduction: '哈囉', show_introduction: true })
  })
})

describe('relationshipProblem', () => {
  it('enforces same family and earlier senior year', () => {
    expect(relationshipProblem(SENIOR, ME)).toBeNull()
    expect(relationshipProblem(JUNIOR_1, ME)).toMatch('級別必須早於')
    expect(relationshipProblem(SENIOR, { ...ME, familyId: 'other' })).toMatch('跨家族')
    expect(relationshipProblem(ME, ME)).toMatch('自己')
  })
})

describe('PortalPage', () => {
  it('shows the claim form for an unverified account', async () => {
    vi.mocked(authApi.fetchMyAccount).mockResolvedValue(UNVERIFIED)
    renderRoute('/portal', { session: fakeSession(UNVERIFIED.user_id) })
    expect(await screen.findByText('尚未驗證')).toBeVisible()
    expect(await screen.findByRole('button', { name: '送出認領申請' })).toBeVisible()
    expect(screen.queryByRole('tab', { name: '個人資料申請' })).not.toBeInTheDocument()
  })

  it('submits a profile change with only changed fields', async () => {
    vi.mocked(authApi.fetchMyAccount).mockResolvedValue(VERIFIED)
    const user = userEvent.setup()
    renderRoute('/portal', { session: fakeSession(VERIFIED.user_id) })

    expect(await screen.findByText('已驗證系友')).toBeVisible()
    const intro = await screen.findByLabelText('個人介紹')
    await user.type(intro, '我喜歡拓樸')
    await user.type(screen.getByLabelText('申請原因'), '補上介紹')
    await user.click(screen.getByRole('button', { name: '送出修改申請' }))

    await waitFor(() => {
      expect(requestApi.submitMemberChangeRequest).toHaveBeenCalledWith(
        { introduction: '我喜歡拓樸' },
        '補上介紹',
      )
    })
  })

  it('blocks a second profile request while one is pending', async () => {
    vi.mocked(authApi.fetchMyAccount).mockResolvedValue(VERIFIED)
    vi.mocked(requestApi.fetchMyMemberRequests).mockResolvedValue([
      {
        id: 'req-1',
        memberId: ME.id,
        requestType: 'name',
        currentData: { name: ME.name },
        proposedData: { name: '新名字' },
        reason: '改名',
        status: 'pending',
        reviewerNote: null,
        reviewedAt: null,
        createdAt: '2026-12-01T00:00:00Z',
      },
    ])
    renderRoute('/portal', { session: fakeSession(VERIFIED.user_id) })
    expect(await screen.findByText('已有申請審核中')).toBeVisible()
  })

  it('requests a new junior for the member', async () => {
    vi.mocked(authApi.fetchMyAccount).mockResolvedValue(VERIFIED)
    const user = userEvent.setup()
    renderRoute('/portal', { session: fakeSession(VERIFIED.user_id) })

    await user.click(await screen.findByRole('tab', { name: '直屬關係申請' }))
    await user.click(await screen.findByRole('combobox', { name: '申請項目' }))
    await user.click(await screen.findByRole('option', { name: '新增我的直屬學弟妹' }))
    await user.type(screen.getByLabelText('直屬學弟妹'), '黃')
    await user.click(await screen.findByRole('option', { name: /黃學妹/ }))
    await user.type(screen.getByLabelText('申請原因'), '112 學年抽的直屬')
    await user.click(screen.getByRole('button', { name: '送出申請' }))

    await waitFor(() => {
      expect(requestApi.submitRelationshipChangeRequest).toHaveBeenCalledWith({
        type: 'add',
        relationshipId: null,
        seniorId: ME.id,
        juniorId: JUNIOR_1.id,
        reason: '112 學年抽的直屬',
      })
    })
  })
})
