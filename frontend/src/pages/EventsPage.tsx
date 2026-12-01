import { useEffect, useState } from 'react'

import { getEvents } from '../api'
import { InstagramProfile } from '../components/InstagramProfile'
import type { PantryEvent } from '../types'

export function EventsPage() {
  const [events, setEvents] = useState<PantryEvent[]>([])
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    let cancelled = false
    getEvents()
      .then((data) => {
        if (!cancelled) {
          setEvents(data)
          setError(null)
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError('Could not load events. Start the Django server on port 8000 and refresh.')
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <section className="space-y-8">
      <h2 className="section-title text-3xl">Upcoming events</h2>

      {error ? <ErrorNote message={error} /> : null}
      {loading ? <p className="text-pantry-muted">Loading events…</p> : null}
      {!loading && !error && events.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-stone-300 bg-white px-6 py-12 text-center">
          <p className="font-semibold">No upcoming events yet</p>
          <p className="mt-1 text-sm text-pantry-muted">
            Admins will add events here.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4">
          {events.map((event) => (
            <li
              key={event.id}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
            >
              <h3 className="text-lg font-bold">{event.name}</h3>
              <p className="mt-1 text-sm font-semibold text-pantry-leaf">
                {formatWhen(event.date, event.start_time)}
              </p>
              <p className="mt-1 text-sm text-pantry-ink">{event.location}</p>
              {event.description ? (
                <p className="mt-3 text-sm text-pantry-muted">{event.description}</p>
              ) : null}
              {event.signup_url ? (
                <a
                  href={event.signup_url}
                  target="_blank"
                  rel="noreferrer"
                  className="mt-4 inline-block rounded-xl bg-pantry-leaf px-3 py-2 text-sm font-semibold text-white hover:bg-pantry-leaf-dark"
                >
                  Sign up
                </a>
              ) : null}
            </li>
          ))}
        </ul>
      )}

      <div>
        <p className="mb-4 text-pantry-muted">
          You can also stay updated on our events by following us at UF Field & Fork!
        </p>
        <InstagramProfile />
      </div>
    </section>
  )
}

function formatWhen(date: string, start: string) {
  const [year, month, day] = date.split('-').map(Number)
  const when = new Date(year, month - 1, day)
  const label = when.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  })
  return `${label} at ${formatClock(start)}`
}

function formatClock(value: string) {
  const [hourText, minuteText] = value.split(':')
  const hour = Number(hourText)
  const minute = Number(minuteText)
  const suffix = hour >= 12 ? 'pm' : 'am'
  const hour12 = hour % 12 || 12
  if (minute === 0) {
    return `${hour12}${suffix}`
  }
  return `${hour12}:${String(minute).padStart(2, '0')}${suffix}`
}

function ErrorNote({ message }: { message: string }) {
  return (
    <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-amber-900">
      {message}
    </p>
  )
}
