import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'

import {
  StaffAuthError,
  closePantryTime,
  getStaffView,
  getVolunteerCalendar,
  logVolunteerShift,
  removeVolunteerShift,
  reopenPantryTime,
} from '../api'
import type { CalendarDay, CalendarSlot, VolunteerCalendar } from '../types'

export function VolunteerCalendar() {
  const [week, setWeek] = useState<string | undefined>(undefined)
  const [calendar, setCalendar] = useState<VolunteerCalendar | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const [assignee, setAssignee] = useState('')

  useEffect(() => {
    let cancelled = false
    setLoading(true)
    getVolunteerCalendar(week)
      .then((data) => {
        if (!cancelled) {
          setCalendar(data)
          setError(null)
        }
      })
      .catch((caught) => {
        if (!cancelled) {
          setError(caught instanceof Error ? caught.message : 'Could not load the calendar.')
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
  }, [week])

  async function reload() {
    const data = await getVolunteerCalendar(calendar?.week_start ?? week)
    setCalendar(data)
  }

  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setError(null)
    try {
      await action()
      await reload()
    } catch (caught) {
      if (caught instanceof StaffAuthError) {
        setError('Sign in with a volunteer account to change the calendar.')
      } else {
        setError(caught instanceof Error ? caught.message : 'That change could not be saved.')
      }
    } finally {
      setBusy(false)
    }
  }

  const days = calendar?.days ?? []
  const times = Array.from(new Set(days.flatMap((day) => day.slots.map((slot) => slot.start)))).sort()
  const staffView = getStaffView()
  const viewer = staffView === 'student' ? null : (calendar?.viewer ?? null)
  const isAdmin = Boolean(viewer?.is_admin)
  const showAdminTools = staffView === 'admin' && isAdmin

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h3 className="section-title text-xl">Volunteer calendar</h3>
          <p className="mt-1 max-w-2xl text-sm text-pantry-muted">
            Fall Hours 2026, in 30-minute blocks. Volunteers log their own time.
            An admin can close the pantry or add a shift someone forgot.
          </p>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold ring-1 ring-stone-200 hover:bg-stone-50"
            onClick={() => setWeek(shiftWeek(calendar?.week_start, -7))}
            disabled={!calendar || busy}
          >
            Previous
          </button>
          <button
            type="button"
            className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold ring-1 ring-stone-200 hover:bg-stone-50"
            onClick={() => setWeek(todayIso())}
            disabled={!calendar || busy}
          >
            Today
          </button>
          <button
            type="button"
            className="rounded-full bg-white px-3 py-1.5 text-sm font-semibold ring-1 ring-stone-200 hover:bg-stone-50"
            onClick={() => setWeek(shiftWeek(calendar?.week_start, 7))}
            disabled={!calendar || busy}
          >
            Next
          </button>
        </div>
      </div>

      {calendar && !viewer ? (
        <p className="text-sm text-pantry-muted">
          <Link to="/login?role=volunteer" className="font-semibold text-pantry-leaf">
            Sign in
          </Link>{' '}
          with a volunteer account to log your time.
        </p>
      ) : null}

      {showAdminTools ? (
        <label className="block max-w-md text-sm font-semibold">
          Closure note
          <input
            value={note}
            onChange={(event) => setNote(event.target.value)}
            placeholder="Optional, such as a holiday"
            className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-normal"
          />
        </label>
      ) : null}

      {error ? (
        <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          {error}
        </p>
      ) : null}
      {loading && !calendar ? <p className="text-pantry-muted">Loading calendar…</p> : null}

      {calendar ? (
        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white">
          <div
            className="grid min-w-[760px]"
            style={{ gridTemplateColumns: `4.5rem repeat(${days.length}, minmax(0, 1fr))` }}
          >
            <div className="border-b border-stone-400 p-2" />
            {days.map((day) => (
              <div
                key={day.date}
                className={`border-b border-l border-stone-400 p-2 ${
                  day.slots.length === 0 || day.closed ? 'bg-stone-200' : ''
                }`}
              >
                <p className="text-sm font-semibold">{formatDay(day.date)}</p>
                {day.slots.length === 0 ? (
                  <p className="text-xs text-pantry-muted">Closed</p>
                ) : null}
                {day.closed && day.closure_note ? (
                  <p className="text-xs text-pantry-muted">{day.closure_note}</p>
                ) : null}
                {showAdminTools && !day.closed && day.slots.length > 0 ? (
                  <button
                    type="button"
                    disabled={busy}
                    className="mt-1 text-xs font-semibold text-pantry-leaf"
                    onClick={() => {
                      void run(() => closePantryTime({ date: day.date, note }))
                    }}
                  >
                    Close day
                  </button>
                ) : null}
                {showAdminTools && day.closed && day.closure_id ? (
                  <button
                    type="button"
                    disabled={busy}
                    className="mt-1 text-xs font-semibold text-pantry-leaf"
                    onClick={() => {
                      void run(() => reopenPantryTime(day.closure_id as number))
                    }}
                  >
                    Reopen day
                  </button>
                ) : null}
              </div>
            ))}
            {times.map((start) => (
              <TimeRow
                key={start}
                start={start}
                days={days}
                viewerName={viewer?.username ?? null}
                isStaff={Boolean(viewer?.is_staff) && staffView !== 'admin'}
                isAdmin={isAdmin}
                showAdminTools={showAdminTools}
                busy={busy}
                staff={calendar.staff}
                assignee={assignee}
                onAssignee={setAssignee}
                onSignUp={(day, slot) => {
                  void run(() => logVolunteerShift({ date: day.date, start: slot.start }))
                }}
                onRemove={(id) => {
                  void run(() => removeVolunteerShift(id))
                }}
                onClose={(day, slot) => {
                  void run(() =>
                    closePantryTime({
                      date: day.date,
                      start: slot.start,
                      end: plusThirty(slot.start),
                      note,
                    }),
                  )
                }}
                onReopen={(id) => {
                  void run(() => reopenPantryTime(id))
                }}
                onAssign={(day, slot) => {
                  const userId = Number(assignee)
                  if (!userId) {
                    setError('Choose a staff account to add.')
                    return
                  }
                  void run(() =>
                    logVolunteerShift({ date: day.date, start: slot.start, user_id: userId }),
                  )
                }}
              />
            ))}
          </div>
        </div>
      ) : null}

      {viewer && calendar?.hours ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-5">
          <h3 className="font-bold">Hours logged</h3>
          <p className="mt-1 text-sm text-pantry-muted">
            Each logged block counts as 0.5 hours after it has ended. Shifts still
            ahead stay scheduled.
          </p>
          <p className="mt-3 text-sm">
            <span className="font-semibold">{viewer.username}</span>: {formatHours(calendar.hours.mine.worked)}{' '}
            worked, {formatHours(calendar.hours.mine.scheduled)} scheduled
          </p>
          {showAdminTools && calendar.hours.volunteers ? (
            <ul className="mt-3 space-y-1 text-sm">
              {calendar.hours.volunteers.map((person) => (
                <li key={person.username}>
                  <span className="font-semibold">{person.username}</span>: {formatHours(person.worked)}{' '}
                  worked, {formatHours(person.scheduled)} scheduled
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

function TimeRow({
  start,
  days,
  viewerName,
  isStaff,
  isAdmin,
  showAdminTools,
  busy,
  staff,
  assignee,
  onAssignee,
  onSignUp,
  onRemove,
  onClose,
  onReopen,
  onAssign,
}: {
  start: string
  days: CalendarDay[]
  viewerName: string | null
  isStaff: boolean
  isAdmin: boolean
  showAdminTools: boolean
  busy: boolean
  staff: { id: number; username: string }[]
  assignee: string
  onAssignee: (value: string) => void
  onSignUp: (day: CalendarDay, slot: CalendarSlot) => void
  onRemove: (id: number) => void
  onClose: (day: CalendarDay, slot: CalendarSlot) => void
  onReopen: (id: number) => void
  onAssign: (day: CalendarDay, slot: CalendarSlot) => void
}) {
  return (
    <>
      <div className="border-t border-stone-400 p-2 text-xs font-semibold text-pantry-muted">
        {formatClock(start)}
      </div>
      {days.map((day) => {
        const slot = day.slots.find((item) => item.start === start)
        const closed = !slot || slot.closed
        return (
          <div
            key={`${day.date}-${start}`}
            className={`border-t border-l border-stone-400 p-2 text-xs ${closed ? 'bg-stone-200' : ''}`}
          >
            {slot ? (
              <SlotCell
                day={day}
                slot={slot}
                viewerName={viewerName}
                isStaff={isStaff}
                isAdmin={isAdmin}
                showAdminTools={showAdminTools}
                busy={busy}
                staff={staff}
                assignee={assignee}
                onAssignee={onAssignee}
                onSignUp={onSignUp}
                onRemove={onRemove}
                onClose={onClose}
                onReopen={onReopen}
                onAssign={onAssign}
              />
            ) : null}
          </div>
        )
      })}
    </>
  )
}

function SlotCell({
  day,
  slot,
  viewerName,
  isStaff,
  isAdmin,
  showAdminTools,
  busy,
  staff,
  assignee,
  onAssignee,
  onSignUp,
  onRemove,
  onClose,
  onReopen,
  onAssign,
}: {
  day: CalendarDay
  slot: CalendarSlot
  viewerName: string | null
  isStaff: boolean
  isAdmin: boolean
  showAdminTools: boolean
  busy: boolean
  staff: { id: number; username: string }[]
  assignee: string
  onAssignee: (value: string) => void
  onSignUp: (day: CalendarDay, slot: CalendarSlot) => void
  onRemove: (id: number) => void
  onClose: (day: CalendarDay, slot: CalendarSlot) => void
  onReopen: (id: number) => void
  onAssign: (day: CalendarDay, slot: CalendarSlot) => void
}) {
  const mine = slot.shifts.find((shift) => shift.username === viewerName)
  if (slot.closed) {
    return (
      <div>
        <p className="font-semibold text-pantry-muted">Closed</p>
        {slot.closure_note ? <p className="text-pantry-muted">{slot.closure_note}</p> : null}
        {showAdminTools && slot.closure_id && !slot.closure_all_day ? (
          <button
            type="button"
            disabled={busy}
            className="mt-1 font-semibold text-pantry-leaf"
            onClick={() => onReopen(slot.closure_id as number)}
          >
            Reopen
          </button>
        ) : null}
      </div>
    )
  }
  return (
    <div className="space-y-1">
      {slot.shifts.map((shift) => (
        <p key={shift.id} className="font-semibold">
          {shift.username}
          {shift.username === viewerName ? (
            <button
              type="button"
              disabled={busy}
              className="ml-1 font-semibold text-pantry-leaf"
              onClick={() => onRemove(shift.id)}
            >
              Remove
            </button>
          ) : null}
          {showAdminTools && shift.username !== viewerName ? (
            <button
              type="button"
              disabled={busy}
              className="ml-1 font-semibold text-pantry-leaf"
              onClick={() => onRemove(shift.id)}
            >
              Remove
            </button>
          ) : null}
        </p>
      ))}
      {isStaff && !mine ? (
        <button
          type="button"
          disabled={busy}
          className="font-semibold text-pantry-leaf"
          onClick={() => onSignUp(day, slot)}
        >
          Sign up
        </button>
      ) : null}
      {showAdminTools ? (
        <button
          type="button"
          disabled={busy}
          className="font-semibold text-pantry-ink"
          onClick={() => onClose(day, slot)}
        >
          Close
        </button>
      ) : null}
      {showAdminTools ? (
        <div className="flex gap-1">
          <select
            value={assignee}
            onChange={(event) => onAssignee(event.target.value)}
            className="min-w-0 flex-1 rounded-lg border border-stone-300 bg-white px-1 py-0.5"
          >
            <option value="">Add someone</option>
            {staff.map((person) => (
              <option key={person.id} value={person.id}>
                {person.username}
              </option>
            ))}
          </select>
          <button
            type="button"
            disabled={busy || assignee === ''}
            className="font-semibold text-pantry-leaf disabled:text-stone-300"
            onClick={() => onAssign(day, slot)}
          >
            Add
          </button>
        </div>
      ) : null}
    </div>
  )
}

function todayIso() {
  const date = new Date()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

function shiftWeek(weekStart: string | undefined, days: number) {
  if (!weekStart) {
    return undefined
  }
  return addDays(weekStart, days)
}

function addDays(iso: string, days: number) {
  const [year, month, day] = iso.split('-').map(Number)
  const date = new Date(year, month - 1, day)
  date.setDate(date.getDate() + days)
  const monthText = String(date.getMonth() + 1).padStart(2, '0')
  const dayText = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${monthText}-${dayText}`
}

function formatDay(iso: string) {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  })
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

function plusThirty(start: string) {
  const [hourText, minuteText] = start.split(':')
  const total = Number(hourText) * 60 + Number(minuteText) + 30
  const hour = Math.floor(total / 60)
  const minute = total % 60
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}:00`
}

function formatHours(value: number) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1)
}
