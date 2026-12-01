import { useEffect } from 'react'

const EMBED_SRC = 'https://www.instagram.com/embed.js'
const PROFILE_URL = 'https://www.instagram.com/fieldandforkuf/'

declare global {
  interface Window {
    instgrm?: { Embeds: { process: () => void } }
  }
}

export function InstagramProfile() {
  useEffect(() => {
    function process() {
      window.instgrm?.Embeds.process()
    }
    const existing = document.querySelector(`script[src="${EMBED_SRC}"]`)
    if (existing) {
      process()
      return
    }
    const script = document.createElement('script')
    script.src = EMBED_SRC
    script.async = true
    script.onload = () => process()
    document.body.appendChild(script)
  }, [])

  return (
    <blockquote
      className="instagram-media instagram-full"
      data-instgrm-permalink={`${PROFILE_URL}?utm_source=ig_embed&utm_campaign=loading`}
      data-instgrm-version="14"
      style={{
        background: '#fff',
        border: 0,
        borderRadius: 3,
        margin: 0,
        padding: 0,
        width: '100%',
      }}
    >
      <a href={PROFILE_URL} target="_blank" rel="noreferrer">
        View this profile on Instagram
      </a>
    </blockquote>
  )
}
