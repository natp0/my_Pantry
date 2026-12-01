import { useLocation, NavLink, Outlet } from 'react-router-dom'

import { getStaffToken, getStaffView } from '../api'
import { useGroceryList } from '../context/GroceryContext'

const navClass = ({ isActive }: { isActive: boolean }) =>
  `rounded-full px-4 py-2 text-sm font-semibold ${
    isActive
      ? 'bg-white text-pantry-leaf shadow-sm'
      : 'text-white/90 hover:bg-white/10'
  }`

export function Layout() {
  const { items } = useGroceryList()
  // Re-check the staff session on each navigation, including View catalog.
  useLocation()
  const staffSignedIn = Boolean(getStaffToken())
  const staffView = getStaffView()
  const viewLabel = { student: 'Student view', volunteer: 'Volunteer view', admin: 'Admin view' }[
    staffView
  ]

  return (
    <div className="min-h-svh bg-pantry-paper text-pantry-ink">
      <header className="relative bg-pantry-leaf text-white">
        <p className="absolute right-3 top-1 text-[11px] font-medium uppercase tracking-wide text-white/75">
          {viewLabel}
        </p>
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <img
              src="/field-and-fork-logo.jpg"
              alt=""
              className="h-12 w-12 shrink-0 rounded-full bg-white object-cover p-0.5"
            />
            <h1 className="text-lg font-bold leading-tight">Hitchcock Field & Fork Pantry</h1>
          </div>
          <nav className="flex flex-wrap gap-2">
            <NavLink to="/" end className={navClass}>
              Catalog
            </NavLink>
            <NavLink to="/list" className={navClass}>
              Grocery list
              {items.length > 0 ? (
                <span className="ml-2 rounded-full bg-pantry-orange px-2 py-0.5 text-xs text-white">
                  {items.length}
                </span>
              ) : null}
            </NavLink>
            <NavLink to="/events" className={navClass}>
              Events
            </NavLink>
            <NavLink to="/get-involved" className={navClass}>
              Get involved
            </NavLink>
            {staffSignedIn ? (
              <NavLink to="/volunteer" className={navClass}>
                Shelf photos
              </NavLink>
            ) : (
              <NavLink to="/login" className={navClass}>
                Sign in
              </NavLink>
            )}
            {staffView === 'admin' ? (
              <a
                href="/admin/"
                className="rounded-full px-4 py-2 text-sm font-semibold text-white/90 hover:bg-white/10"
              >
                Django Admin
              </a>
            ) : null}
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>

      <footer className="border-t border-stone-200 bg-white">
        <div className="mx-auto max-w-6xl space-y-2 px-4 py-6 text-sm text-pantry-muted">
          <p>
            Fall Hours 2026: Monday 10am–3pm, Tuesday 1pm–5pm, Wednesday 1pm–5pm,
            Thursday 10am–3pm, and Friday 10am–3pm.
          </p>
          <p>
            If you take the last item of a type off the shelf, please tell the
            checkout volunteer so they can update availability.
          </p>
        </div>
      </footer>
    </div>
  )
}
