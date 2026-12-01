import { useEffect } from 'react'

const SITE = 'Kiraya'

/** Sets the document title and description for the current page. */
export function usePageMeta(title: string | null, description?: string) {
  useEffect(() => {
    document.title = title ? `${title} | ${SITE}` : `${SITE}: rent agreement checker`
    if (description) document.querySelector('meta[name="description"]')?.setAttribute('content', description)
  }, [title, description])
}
