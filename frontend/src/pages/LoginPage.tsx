import { useState, type FormEvent } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'

import { loginAdmin, loginStaff } from '../api'

type Role = 'volunteer' | 'admin'

const fieldClass =
  'mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm text-pantry-ink'

function roleFromQuery(value: string | null): Role {
  return value === 'admin' ? 'admin' : 'volunteer'
}

export function LoginPage() {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const role = roleFromQuery(params.get('role'))
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  function selectRole(next: Role) {
    const nextParams = new URLSearchParams(params)
    nextParams.set('role', next)
    setParams(nextParams, { replace: true })
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setError(null)
    try {
      const name = username.trim()
      if (role === 'admin') {
        await loginAdmin(name, password)
        window.location.assign('/admin/')
        return
      }
      await loginStaff(name, password)
      navigate('/volunteer')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not sign in.')
      setSubmitting(false)
    }
  }

  return (
    <section className="mx-auto max-w-md space-y-4">
      <div>
        <h2 className="section-title text-3xl">Staff sign in</h2>
        <p className="mt-1 text-pantry-muted">
          Choose Volunteer for shelf photos, or Admin for Django Admin. Students
          can browse the catalog without an account.
        </p>
      </div>
      <form
        onSubmit={(event) => {
          void onSubmit(event)
        }}
        className="space-y-4 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
      >
        <fieldset>
          <legend className="text-sm font-semibold">Account</legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <RoleChoice
              role="volunteer"
              selected={role === 'volunteer'}
              title="Volunteer"
              detail="Shelf photos and catalog edits"
              onSelect={() => selectRole('volunteer')}
            />
            <RoleChoice
              role="admin"
              selected={role === 'admin'}
              title="Admin"
              detail="Django Admin"
              onSelect={() => selectRole('admin')}
            />
          </div>
        </fieldset>
        <label className="block text-sm font-semibold">
          Username
          <input
            className={fieldClass}
            autoComplete="username"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            required
          />
        </label>
        <label className="block text-sm font-semibold">
          Password
          <input
            type="password"
            className={fieldClass}
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            required
          />
        </label>
        {error ? (
          <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            {error}
          </p>
        ) : null}
        <button
          type="submit"
          disabled={submitting}
          className="w-full rounded-xl bg-pantry-leaf px-3 py-2 text-sm font-semibold text-white hover:bg-pantry-leaf-dark disabled:cursor-default disabled:bg-stone-300"
        >
          {submitting ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
    </section>
  )
}

function RoleChoice({
  role,
  selected,
  title,
  detail,
  onSelect,
}: {
  role: Role
  selected: boolean
  title: string
  detail: string
  onSelect: () => void
}) {
  return (
    <label
      className={`cursor-pointer rounded-xl border px-3 py-3 ${
        selected
          ? 'border-pantry-leaf bg-pantry-leaf/10 ring-1 ring-pantry-leaf'
          : 'border-stone-200 bg-white hover:bg-stone-50'
      }`}
    >
      <input
        type="radio"
        name="role"
        value={role}
        checked={selected}
        onChange={onSelect}
        className="sr-only"
      />
      <span className="block text-sm font-semibold">{title}</span>
      <span className="mt-1 block text-xs text-pantry-muted">{detail}</span>
    </label>
  )
}
