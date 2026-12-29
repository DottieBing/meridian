import type { PitchDto, PitchStyleId } from '@meridian/shared/api-types'

export const STYLE_LABELS: Record<PitchStyleId, string> = {
  friendly: 'Friendly',
  observational: 'Something I noticed',
  direct: 'Straight to the point',
  consultative: 'Starts with a question',
}

type Recipient = PitchDto['recipients'][number]

/** Where to send it. Each link opens the person's own app with the text ready, and they press send there. */
export function openLink(r: Recipient, subject: string, body: string): { label: string; url: string } {
  switch (r.via) {
    case 'email':
      return {
        label: 'Open in Gmail',
        url: `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(r.value)}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
      }
    case 'phone':
      return { label: 'Open in WhatsApp', url: `https://wa.me/${r.value.replace(/\D/g, '')}?text=${encodeURIComponent(body)}` }
    default:
      return { label: `Open ${r.label}`, url: r.value }
  }
}

export const viaName = (r: Recipient): string => (r.via === 'phone' ? 'WhatsApp' : r.via === 'email' ? 'email' : r.label)
