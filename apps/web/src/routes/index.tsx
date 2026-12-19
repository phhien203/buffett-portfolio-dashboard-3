import { createFileRoute } from '@tanstack/react-router'

import { HomePage } from '@/features/home'

// Route files stay thin: wire the URL to a feature page and prefetch its data.
export const Route = createFileRoute('/')({
  component: HomePage,
})
