import { RouterProvider } from 'react-router'

import { Toaster } from '@/components/ui/sonner'
import { createAppRouter } from '@/router'

const router = createAppRouter()

export default function App() {
  return (
    <>
      <RouterProvider router={router} />
      <Toaster richColors position="top-center" />
    </>
  )
}
