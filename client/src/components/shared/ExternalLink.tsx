import type { MouseEvent, ReactNode } from 'react'
import { usePlatform } from '../../forge/Platform'

/**
 * A link out of ImpactMesh (to Jira, Confluence …).
 *
 * Inside Forge the app runs in a sandboxed iframe that blocks `target="_blank"`,
 * so clicks go through the bridge's router instead. The href stays real either
 * way, so the link still reads, copies and middle-clicks like a link.
 */
export function ExternalLink({ href, className, children, title }: { href: string; className?: string; children: ReactNode; title?: string }) {
  const { forge, openExternal } = usePlatform()
  const onClick = (e: MouseEvent<HTMLAnchorElement>) => {
    if (!forge) return
    e.preventDefault()
    openExternal(href)
  }
  return (
    <a href={href} target="_blank" rel="noreferrer" onClick={onClick} className={className} title={title}>
      {children}
    </a>
  )
}
