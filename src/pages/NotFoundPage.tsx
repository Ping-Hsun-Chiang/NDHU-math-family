import { Link } from 'react-router'

import { Button } from '@/components/ui/button'

export default function NotFoundPage() {
  return (
    <section className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center justify-center gap-4 px-4 py-20 text-center">
      <p className="text-6xl font-bold text-primary">404</p>
      <h1 className="text-xl font-semibold">找不到這個頁面</h1>
      <p className="text-muted-foreground">網址可能有誤，或該頁面已被移除。</p>
      <Button asChild>
        <Link to="/">回到首頁</Link>
      </Button>
    </section>
  )
}
