import { Construction } from 'lucide-react'

import { Badge } from '@/components/ui/badge'

interface PagePlaceholderProps {
  title: string
  description: string
  /** Development phase that will deliver this page. */
  phase: number
}

/**
 * Marks a route whose real implementation is scheduled for a later phase.
 * It intentionally shows no sample data so nothing can be mistaken for real records.
 */
export function PagePlaceholder({ title, description, phase }: PagePlaceholderProps) {
  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
      <h1 className="text-2xl font-semibold tracking-tight text-primary sm:text-3xl">{title}</h1>
      <p className="mt-2 text-muted-foreground">{description}</p>
      <div className="mt-8 flex flex-col items-center gap-3 rounded-xl border border-dashed bg-muted/40 px-6 py-16 text-center">
        <Construction className="size-8 text-muted-foreground" aria-hidden="true" />
        <p className="font-medium">此頁面建置中</p>
        <Badge variant="secondary">預計於 Phase {phase} 完成</Badge>
      </div>
    </section>
  )
}
