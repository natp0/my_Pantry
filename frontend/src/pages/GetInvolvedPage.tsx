import { useState, type FormEvent } from 'react'

import { VolunteerCalendar } from '../components/VolunteerCalendar'

const FAQS: { question: string; answer: string[] }[] = [
  {
    question: 'How do I sign up to be a volunteer?',
    answer: [
      'Please email fieldandfork@ufl.edu to inquire about current volunteer opportunities.',
    ],
  },
  {
    question: 'What is the expected commitment to the pantry?',
    answer: [
      'Volunteers must commit to one shift per week for the entire semester. Volunteer shifts are one to two hours long and are available throughout the week.',
    ],
  },
  {
    question: 'Do I have to be a UF student?',
    answer: ['The Hitchcock Field & Fork Pantry accepts any volunteer that is 18 years or older.'],
  },
  {
    question: 'What should I wear to volunteer?',
    answer: [
      'Volunteers are required to wear closed-toed shoes and encouraged to wear comfortable clothes. If you have a food safety certification and will be handling food, please also bring a hair tie if you have long hair.',
    ],
  },
  {
    question: 'What will I be doing as a volunteer?',
    answer: [
      "Volunteers can help in the Pantry's storefront operations as greeters or operate a checkout station (FERPA training is required for the checkout role). Volunteers will also stock shelves, receive inventory, sort and label items, repackage bulk items for distribution, and help keep the Pantry tidy.",
    ],
  },
  {
    question: 'Do I need to wear a mask?',
    answer: ['We do not require you or any Pantry guests to wear a mask.'],
  },
  {
    question: 'Can I receive volunteer hours?',
    answer: [
      "Yes! Whether you're volunteering for an organization, a fraternity or sorority, for your major, or for community service, we're happy to sign for you.",
    ],
  },
  {
    question: 'How does volunteer training work?',
    answer: [
      "We'll overview the history, purpose and operations of the Pantry to prepare you for any questions guests may have. A staff member will also complete hands-on training with you for each of the different tasks you can help with.",
      'Volunteers will work side-by-side with our staff members and current volunteers who will help teach you the different tasks relevant to the shift.',
    ],
  },
]

export function GetInvolvedPage() {
  return (
    <section className="space-y-8">
      <div>
        <h2 className="section-title text-3xl">Volunteer</h2>
        <p className="mt-3 text-pantry-muted">
          Just two hours of volunteer work with the Hitchcock Field & Fork Pantry
          generates a direct impact on the food security of the University of
          Florida campus. When you give your time, you're directly contributing to
          the livelihood of the campus community. From sorting non-perishable goods
          to processing fresh produce from the Field & Fork Farm and Gardens, our
          volunteers directly impact our community's well-being.
        </p>
      </div>

      <article className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <h3 className="section-title text-xl">Individual volunteering</h3>
        <p className="mt-2 text-sm text-pantry-muted">
          Please email{' '}
          <a className="font-semibold text-pantry-leaf" href="mailto:fieldandfork@ufl.edu">
            fieldandfork@ufl.edu
          </a>{' '}
          to inquire about current volunteer opportunities.
        </p>
        <VolunteerEmailForm />
      </article>

      <VolunteerCalendar />

      <div className="space-y-3">
        <h3 className="section-title text-xl">Frequently asked questions</h3>
        {FAQS.map((item) => (
          <details
            key={item.question}
            className="rounded-xl border border-stone-200 bg-white px-4 py-3"
          >
            <summary className="cursor-pointer font-semibold">{item.question}</summary>
            <div className="mt-2 space-y-2 text-sm text-pantry-muted">
              {item.answer.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </div>
          </details>
        ))}
      </div>
    </section>
  )
}

const fieldClass =
  'mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm font-normal normal-case tracking-normal text-pantry-ink'

function VolunteerEmailForm() {
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')

  function onSubmit(event: FormEvent) {
    event.preventDefault()
    const subject = `Volunteer inquiry from ${name.trim()}`
    const body = `${message.trim()}\n\n${name.trim()}\n${email.trim()}`
    window.location.href = `mailto:fieldandfork@ufl.edu?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
  }

  return (
    <form
      onSubmit={onSubmit}
      className="mt-4 space-y-3 border-t border-stone-200 pt-4"
    >
      <label className="block text-sm font-semibold normal-case tracking-normal">
        Name
        <input
          className={fieldClass}
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="name"
          required
        />
      </label>
      <label className="block text-sm font-semibold normal-case tracking-normal">
        Your email
        <input
          type="email"
          className={fieldClass}
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          required
        />
      </label>
      <label className="block text-sm font-semibold normal-case tracking-normal">
        Message
        <textarea
          className={fieldClass}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          rows={4}
          required
        />
      </label>
      <button
        type="submit"
        className="rounded-full bg-pantry-coral px-4 py-2 text-sm font-semibold normal-case tracking-normal text-white hover:bg-pantry-coral-dark"
      >
        Send email
      </button>
    </form>
  )
}
