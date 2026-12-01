import { keepPreviousData, useQuery } from '@tanstack/react-query'

import {
  fetchFamilies,
  fetchFamilyGraph,
  fetchLatestMembers,
  fetchMember,
  fetchMemberRelations,
  fetchMembers,
  fetchPhotoUrls,
  fetchStats,
  type MemberQuery,
} from '@/features/public/api'

export const publicKeys = {
  all: ['public'] as const,
  stats: () => [...publicKeys.all, 'stats'] as const,
  families: () => [...publicKeys.all, 'families'] as const,
  latest: (limit: number) => [...publicKeys.all, 'latest', limit] as const,
  members: (query: MemberQuery) => [...publicKeys.all, 'members', query] as const,
  member: (id: string) => [...publicKeys.all, 'member', id] as const,
  relations: (id: string) => [...publicKeys.all, 'relations', id] as const,
  graph: (familyId: string) => [...publicKeys.all, 'graph', familyId] as const,
  photos: (paths: readonly string[]) => [...publicKeys.all, 'photos', [...paths].sort()] as const,
}

export function useStats() {
  return useQuery({ queryKey: publicKeys.stats(), queryFn: fetchStats })
}

export function useFamilies() {
  return useQuery({ queryKey: publicKeys.families(), queryFn: fetchFamilies })
}

export function useLatestMembers(limit = 8) {
  return useQuery({ queryKey: publicKeys.latest(limit), queryFn: () => fetchLatestMembers(limit) })
}

export function useMembers(query: MemberQuery) {
  return useQuery({
    queryKey: publicKeys.members(query),
    queryFn: () => fetchMembers(query),
    placeholderData: keepPreviousData,
  })
}

export function useMember(id: string) {
  return useQuery({ queryKey: publicKeys.member(id), queryFn: () => fetchMember(id) })
}

export function useMemberRelations(id: string) {
  return useQuery({ queryKey: publicKeys.relations(id), queryFn: () => fetchMemberRelations(id) })
}

export function useFamilyGraph(familyId: string | undefined) {
  return useQuery({
    queryKey: publicKeys.graph(familyId ?? ''),
    queryFn: () => fetchFamilyGraph(familyId ?? ''),
    enabled: Boolean(familyId),
  })
}

/** Signed URLs expire after an hour; refresh well before that. */
export function usePhotoUrls(paths: readonly (string | null)[]) {
  const present = paths.filter((p): p is string => Boolean(p))
  return useQuery({
    queryKey: publicKeys.photos(present),
    queryFn: () => fetchPhotoUrls(present),
    enabled: present.length > 0,
    staleTime: 45 * 60_000,
  })
}
