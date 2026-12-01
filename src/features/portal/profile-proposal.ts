import type { MyMember } from '@/features/auth/api'
import type { ProfileProposal } from '@/features/portal/request-api'

export interface FormState {
  name: string
  studentYear: string
  familyId: string
  introduction: string
  showPhoto: boolean
  showIntroduction: boolean
  photoPath: string | null
}

/** Only fields that differ from the official data are sent. */
export function buildProposal(member: MyMember, form: FormState): ProfileProposal {
  const proposal: ProfileProposal = {}
  const name = form.name.trim()
  if (name !== member.name) proposal.name = name
  const year = Number(form.studentYear)
  if (year !== member.student_year) proposal.student_year = year
  if (form.familyId !== member.family_id) proposal.family_id = form.familyId
  const intro = form.introduction.trim() || null
  if (intro !== member.introduction) proposal.introduction = intro
  if (form.showPhoto !== member.show_photo) proposal.show_photo = form.showPhoto
  if (form.showIntroduction !== member.show_introduction) {
    proposal.show_introduction = form.showIntroduction
  }
  if (form.photoPath !== member.photo_url) proposal.photo_url = form.photoPath
  return proposal
}
