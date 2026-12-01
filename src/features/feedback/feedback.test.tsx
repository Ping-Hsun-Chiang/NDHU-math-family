import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'

import * as feedbackApi from '@/features/feedback/api'
import * as publicApi from '@/features/public/api'
import { ME } from '@/test/fixtures'
import { renderRoute } from '@/test/render'

vi.mock('@/features/feedback/api', () => ({ submitFeedback: vi.fn() }))
vi.mock('@/features/public/api', async (importOriginal) => ({
  ...(await importOriginal<typeof publicApi>()),
  fetchMember: vi.fn(),
  fetchMembers: vi.fn(),
}))

beforeEach(() => {
  vi.mocked(feedbackApi.submitFeedback).mockResolvedValue()
  vi.mocked(publicApi.fetchMember).mockResolvedValue(ME)
})

describe('FeedbackPage', () => {
  it('prefills the member from the profile link and sends the message', async () => {
    const user = userEvent.setup()
    renderRoute(`/feedback?member=${ME.id}`)
    expect(await screen.findByText(/已選擇/)).toHaveTextContent('林本人')

    await user.type(screen.getByLabelText('留言內容'), '應該是 112 級')
    await user.type(screen.getByLabelText('聯絡方式（選填）'), 'me@example.test')
    await user.click(screen.getByRole('button', { name: '送出留言' }))

    await waitFor(() => {
      expect(feedbackApi.submitFeedback).toHaveBeenCalledWith({
        senderName: '',
        contact: 'me@example.test',
        memberId: ME.id,
        message: '應該是 112 級',
      })
    })
    expect(await screen.findByText('已收到你的留言，謝謝！')).toBeVisible()
  })

  it('requires a message', async () => {
    const user = userEvent.setup()
    renderRoute('/feedback')
    await user.click(await screen.findByRole('button', { name: '送出留言' }))
    expect(screen.getByText('請填寫留言內容')).toBeVisible()
    expect(feedbackApi.submitFeedback).not.toHaveBeenCalled()
  })

  it('shows a friendly message when rate limited', async () => {
    vi.mocked(feedbackApi.submitFeedback).mockRejectedValue({ message: 'FEEDBACK_RATE_LIMIT' })
    const user = userEvent.setup()
    renderRoute('/feedback')
    await user.type(await screen.findByLabelText('留言內容'), '測試')
    await user.click(screen.getByRole('button', { name: '送出留言' }))
    expect(await screen.findByText('目前留言太多，請稍後再試。')).toBeVisible()
  })
})
