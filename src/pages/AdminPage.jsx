import { useState, useEffect } from 'react'
import { doc, setDoc, collection, onSnapshot } from 'firebase/firestore'
import { db } from '../firebase'
import { useConfig } from '../context/ConfigContext'
import { menuCategories as fallbackMenu } from '../data/menu'
import { buildDefaultHolidayConfig, DEFAULT_LIMIT_PER_DAY, formatHolidayDate } from '../data/holiday'
import {
  LoginForm,
  useAuthUser,
  signOutUser,
  isAdminEmail,
} from './auth'
import './AdminPage.css'

function EventModePanel() {
  const { eventMode, menuCategories } = useConfig()

  // Local editable copy; seeded from live config and kept in sync when it changes.
  const [name, setName] = useState(eventMode.name)
  const [location, setLocation] = useState(eventMode.location)
  const [note, setNote] = useState(eventMode.note)
  const [itemIds, setItemIds] = useState(eventMode.itemIds)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState('')

  // Re-seed the form whenever the live config changes (e.g. another device).
  useEffect(() => {
    setName(eventMode.name)
    setLocation(eventMode.location)
    setNote(eventMode.note)
    setItemIds(eventMode.itemIds)
  }, [eventMode.name, eventMode.location, eventMode.note, eventMode.itemIds])

  async function saveConfig(next) {
    setSaving(true)
    setSavedMsg('')
    try {
      await setDoc(
        doc(db, 'config', 'app'),
        { eventMode: { enabled: eventMode.enabled, name, location, note, itemIds, ...next } },
        { merge: true }
      )
      setSavedMsg('Saved.')
      setTimeout(() => setSavedMsg(''), 2500)
    } catch (err) {
      console.error('Failed to save config:', err)
      setSavedMsg('Save failed — check your access.')
    } finally {
      setSaving(false)
    }
  }

  function toggleItem(id) {
    setItemIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  return (
    <section className={`event-panel ${eventMode.enabled ? 'on' : ''}`}>
      <div className="event-panel-head">
        <div>
          <h2>Event Mode</h2>
          <p className="event-panel-status">
            {eventMode.enabled
              ? `ON — the site is showing ${eventMode.name || 'the event'}.`
              : 'OFF — the site is in regular ordering mode.'}
          </p>
        </div>
        <button
          className={`event-switch ${eventMode.enabled ? 'on' : ''}`}
          onClick={() => saveConfig({ enabled: !eventMode.enabled })}
          disabled={saving}
          role="switch"
          aria-checked={eventMode.enabled}
          aria-label="Toggle event mode"
        >
          <span className="event-switch-knob" />
        </button>
      </div>

      <div className="event-panel-fields">
        <label className="admin-field">
          <span>Event name</span>
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Naija Tradefest" />
        </label>
        <label className="admin-field">
          <span>Event pickup location</span>
          <input value={location} onChange={(e) => setLocation(e.target.value)} placeholder="Venue name & address" />
        </label>
        <label className="admin-field">
          <span>Pickup note (shown at checkout)</span>
          <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Pick up at our booth as soon as your order is ready." />
        </label>
      </div>

      <div className="event-items">
        <span className="event-items-label">Items available at the event</span>
        {menuCategories.map((cat) => (
          <div key={cat.id} className="event-items-group">
            <span className="event-items-group-name">{cat.name}</span>
            {cat.items.map((item) => (
              <label key={item.id} className="event-item-check">
                <input
                  type="checkbox"
                  checked={itemIds.includes(item.id)}
                  onChange={() => toggleItem(item.id)}
                />
                <span>{item.name} — ${item.price.toFixed(2)}</span>
              </label>
            ))}
          </div>
        ))}
      </div>

      <div className="event-panel-foot">
        <button className="admin-btn-primary" onClick={() => saveConfig()} disabled={saving}>
          {saving ? 'Saving…' : 'Save event settings'}
        </button>
        {savedMsg && <span className="event-saved-msg">{savedMsg}</span>}
      </div>
    </section>
  )
}

function MenuEditor() {
  const { menuCategories } = useConfig()

  const [draft, setDraft] = useState(menuCategories)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  const [dirty, setDirty] = useState(false)

  // Re-seed the editable draft from live config unless there are unsaved edits.
  useEffect(() => {
    if (!dirty) setDraft(menuCategories)
  }, [menuCategories, dirty])

  function updateItem(catId, itemId, field, value) {
    setDirty(true)
    setDraft((cats) =>
      cats.map((cat) =>
        cat.id !== catId
          ? cat
          : {
              ...cat,
              items: cat.items.map((item) =>
                item.id !== itemId ? item : { ...item, [field]: value }
              ),
            }
      )
    )
  }

  function addItem(catId) {
    setDirty(true)
    setDraft((cats) =>
      cats.map((cat) =>
        cat.id !== catId
          ? cat
          : {
              ...cat,
              items: [
                ...cat.items,
                {
                  id: `item-${Date.now()}`,
                  name: '',
                  description: '',
                  price: 0,
                  emoji: '🍽️',
                  image: '/menu-item.jpg',
                  available: true,
                  spiceLevel: false,
                },
              ],
            }
      )
    )
  }

  function removeItem(catId, itemId) {
    if (!window.confirm('Remove this item from the menu?')) return
    setDirty(true)
    setDraft((cats) =>
      cats.map((cat) =>
        cat.id !== catId ? cat : { ...cat, items: cat.items.filter((i) => i.id !== itemId) }
      )
    )
  }

  function moveCategory(catId, dir) {
    setDirty(true)
    setDraft((cats) => {
      const i = cats.findIndex((c) => c.id === catId)
      const j = i + dir
      if (i < 0 || j < 0 || j >= cats.length) return cats
      const next = [...cats]
      ;[next[i], next[j]] = [next[j], next[i]]
      return next
    })
  }

  function addCategory() {
    const name = window.prompt('New category name?')?.trim()
    if (!name) return
    setDirty(true)
    setDraft((cats) => [...cats, { id: `cat-${Date.now()}`, name, items: [] }])
  }

  async function save() {
    setSaving(true)
    setMsg('')
    // Drop blank items (added but never named) and empty categories.
    // Normalize: ensure price is a number and availability is a boolean.
    const menu = draft
      .map((cat) => ({
        ...cat,
        items: cat.items
          .filter((item) => (item.name || '').trim())
          .map((item) => ({
            ...item,
            price: Number(item.price) || 0,
            available: item.available !== false,
            spiceLevel: item.spiceLevel === true,
          })),
      }))
      .filter((cat) => cat.items.length > 0)
    try {
      await setDoc(doc(db, 'config', 'app'), { menu }, { merge: true })
      setDirty(false)
      setMsg('Menu saved.')
      setTimeout(() => setMsg(''), 2500)
    } catch (err) {
      console.error('Failed to save menu:', err)
      setMsg('Save failed — check your access.')
    } finally {
      setSaving(false)
    }
  }

  function seedFromFallback() {
    // Loads the bundled menu.js into the editor as a starting point.
    setDraft(fallbackMenu)
    setDirty(true)
    setMsg('Loaded bundled menu — review, then Save to publish.')
  }

  return (
    <section className="menu-editor">
      <div className="menu-editor-head">
        <div>
          <h2>Menu</h2>
          <p className="event-panel-status">Edit names, descriptions, prices, and availability. Changes go live on Save — no redeploy needed.</p>
        </div>
        <button className="admin-btn-ghost" onClick={seedFromFallback} disabled={saving}>
          Load bundled menu
        </button>
      </div>

      {draft.map((cat, catIndex) => (
        <div key={cat.id} className="menu-editor-group">
          <span className="event-items-group-name">
            {cat.name}{' '}
            <button
              type="button"
              className="admin-btn-ghost"
              onClick={() => moveCategory(cat.id, -1)}
              disabled={catIndex === 0}
              aria-label={`Move ${cat.name} up`}
            >
              ↑
            </button>{' '}
            <button
              type="button"
              className="admin-btn-ghost"
              onClick={() => moveCategory(cat.id, 1)}
              disabled={catIndex === draft.length - 1}
              aria-label={`Move ${cat.name} down`}
            >
              ↓
            </button>
          </span>
          {cat.items.map((item) => (
            <div key={item.id} className={`menu-editor-item ${item.available === false ? 'unavailable' : ''}`}>
              <div className="menu-editor-row">
                <input
                  className="menu-editor-name"
                  value={item.name}
                  onChange={(e) => updateItem(cat.id, item.id, 'name', e.target.value)}
                  placeholder="Item name"
                />
                <div className="menu-editor-price">
                  <span>$</span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={item.price}
                    onChange={(e) => updateItem(cat.id, item.id, 'price', e.target.value)}
                  />
                </div>
              </div>
              <input
                className="menu-editor-desc"
                value={item.description || ''}
                onChange={(e) => updateItem(cat.id, item.id, 'description', e.target.value)}
                placeholder="Description"
              />
              <input
                className="menu-editor-desc"
                value={item.image || ''}
                onChange={(e) => updateItem(cat.id, item.id, 'image', e.target.value)}
                placeholder="Image path, e.g. /kilishi.jpg"
              />
              <div className="menu-editor-toggles">
                <label className="menu-editor-avail">
                  <input
                    type="checkbox"
                    checked={item.available !== false}
                    onChange={(e) => updateItem(cat.id, item.id, 'available', e.target.checked)}
                  />
                  <span>Available</span>
                </label>
                <label className="menu-editor-avail">
                  <input
                    type="checkbox"
                    checked={item.spiceLevel === true}
                    onChange={(e) => updateItem(cat.id, item.id, 'spiceLevel', e.target.checked)}
                  />
                  <span>🌶️ Customer picks spice level</span>
                </label>
                <button
                  type="button"
                  className="admin-btn-ghost"
                  onClick={() => removeItem(cat.id, item.id)}
                >
                  Remove
                </button>
              </div>
            </div>
          ))}
          <button type="button" className="admin-btn-ghost" onClick={() => addItem(cat.id)}>
            + Add item to {cat.name}
          </button>
        </div>
      ))}

      <button type="button" className="admin-btn-ghost" onClick={addCategory}>
        + Add category
      </button>

      <div className="event-panel-foot">
        <button className="admin-btn-primary" onClick={save} disabled={saving || !dirty}>
          {saving ? 'Saving…' : 'Save menu'}
        </button>
        {msg && <span className="event-saved-msg">{msg}</span>}
      </div>
    </section>
  )
}

function HolidayPanel() {
  const { holiday } = useConfig()
  const [draft, setDraft] = useState(holiday)
  const [dirty, setDirty] = useState(false)
  const [saving, setSaving] = useState(false)
  const [msg, setMsg] = useState('')
  // Units booked per date: { [YYYY-MM-DD]: { [itemId]: number } }
  const [booked, setBooked] = useState({})

  useEffect(() => {
    if (!dirty) setDraft(holiday)
  }, [holiday, dirty])

  useEffect(() => {
    return onSnapshot(
      collection(db, 'holidayCounts'),
      (snap) => setBooked(Object.fromEntries(snap.docs.map((d) => [d.id, d.data().counts || {}]))),
      (err) => console.error('Failed to load holiday counts:', err)
    )
  }, [])

  function change(updater) {
    setDirty(true)
    setDraft(updater)
  }

  function updateItem(id, field, value) {
    change((d) => ({ ...d, items: d.items.map((i) => (i.id === id ? { ...i, [field]: value } : i)) }))
  }

  function addItem() {
    change((d) => ({
      ...d,
      items: [
        ...d.items,
        {
          id: `holiday-item-${Date.now()}`,
          name: '',
          description: '',
          price: 0,
          emoji: '🍽',
          image: '/menu-item.jpg',
          spiceLevel: true,
          available: true,
          limitPerDay: DEFAULT_LIMIT_PER_DAY,
        },
      ],
    }))
  }

  function removeItem(id) {
    if (!window.confirm('Remove this holiday item?')) return
    change((d) => ({ ...d, items: d.items.filter((i) => i.id !== id) }))
  }

  function updateGroup(index, field, value) {
    change((d) => ({
      ...d,
      dateGroups: d.dateGroups.map((g, i) => (i === index ? { ...g, [field]: value } : g)),
    }))
  }

  async function save() {
    const dateRe = /^\d{4}-\d{2}-\d{2}$/
    const dateGroups = draft.dateGroups.map((g) => ({
      dates: (g.datesText !== undefined ? g.datesText.split(',') : g.dates || [])
        .map((x) => x.trim())
        .filter(Boolean),
      cutoff: (g.cutoff || '').trim(),
    }))
    const badDate = dateGroups.some(
      (g) => !dateRe.test(g.cutoff) || g.dates.length === 0 || g.dates.some((x) => !dateRe.test(x))
    )
    if (badDate) {
      setMsg('Dates must look like 2026-12-24, and every group needs a cutoff date.')
      return
    }
    setSaving(true)
    setMsg('')
    const items = draft.items
      .filter((i) => (i.name || '').trim())
      .map((i) => ({
        ...i,
        price: Number(i.price) || 0,
        limitPerDay: Math.max(0, Math.floor(Number(i.limitPerDay) || 0)),
        available: i.available !== false,
        spiceLevel: i.spiceLevel === true,
      }))
    try {
      await setDoc(doc(db, 'config', 'holiday'), {
        enabled: draft.enabled !== false,
        title: draft.title || '',
        note: draft.note || '',
        items,
        dateGroups,
      })
      setDirty(false)
      setMsg('Holiday settings saved.')
      setTimeout(() => setMsg(''), 2500)
    } catch (err) {
      console.error('Failed to save holiday config:', err)
      setMsg('Save failed — check your access.')
    } finally {
      setSaving(false)
    }
  }

  const bookedDates = Object.keys(booked).sort()

  return (
    <section className="menu-editor">
      <div className="menu-editor-head">
        <div>
          <h2>Holiday Orders</h2>
          <p className="event-panel-status">
            Items and dates for the /holiday page. The limit is units per item per day.
          </p>
        </div>
        <button
          className="admin-btn-ghost"
          onClick={() => { setDraft(buildDefaultHolidayConfig()); setDirty(true); setMsg('Loaded defaults — review, then Save.') }}
          disabled={saving}
        >
          Load defaults
        </button>
      </div>

      <label className="menu-editor-avail">
        <input
          type="checkbox"
          checked={draft.enabled !== false}
          onChange={(e) => change((d) => ({ ...d, enabled: e.target.checked }))}
        />
        <span>Holiday ordering is on</span>
      </label>
      <input
        className="menu-editor-desc"
        value={draft.title || ''}
        onChange={(e) => change((d) => ({ ...d, title: e.target.value }))}
        placeholder="Page title"
      />
      <input
        className="menu-editor-desc"
        value={draft.note || ''}
        onChange={(e) => change((d) => ({ ...d, note: e.target.value }))}
        placeholder="Note shown under the title"
      />

      <div className="menu-editor-group">
        <span className="event-items-group-name">Dates and booking cutoffs</span>
        {draft.dateGroups.map((g, index) => (
          <div key={index} className="menu-editor-item">
            <input
              className="menu-editor-desc"
              value={g.datesText ?? (g.dates || []).join(', ')}
              onChange={(e) => updateGroup(index, 'datesText', e.target.value)}
              placeholder="Order dates, comma separated: 2026-12-24, 2026-12-25"
            />
            <label className="menu-editor-avail">
              <span>Last day to book</span>
              <input
                type="date"
                value={g.cutoff || ''}
                onChange={(e) => updateGroup(index, 'cutoff', e.target.value)}
              />
            </label>
            <button
              type="button"
              className="admin-btn-ghost"
              onClick={() => change((d) => ({ ...d, dateGroups: d.dateGroups.filter((_, i) => i !== index) }))}
            >
              Remove group
            </button>
          </div>
        ))}
        <button
          type="button"
          className="admin-btn-ghost"
          onClick={() => change((d) => ({ ...d, dateGroups: [...d.dateGroups, { dates: [], cutoff: '' }] }))}
        >
          + Add date group
        </button>
      </div>

      <div className="menu-editor-group">
        <span className="event-items-group-name">Items</span>
        {draft.items.map((item) => (
          <div key={item.id} className={`menu-editor-item ${item.available === false ? 'unavailable' : ''}`}>
            <div className="menu-editor-row">
              <input
                className="menu-editor-name"
                value={item.name}
                onChange={(e) => updateItem(item.id, 'name', e.target.value)}
                placeholder="Item name"
              />
              <div className="menu-editor-price">
                <span>$</span>
                <input
                  type="number" step="0.01" min="0" value={item.price}
                  onChange={(e) => updateItem(item.id, 'price', e.target.value)}
                />
              </div>
            </div>
            <input
              className="menu-editor-desc"
              value={item.description || ''}
              onChange={(e) => updateItem(item.id, 'description', e.target.value)}
              placeholder="Description"
            />
            <input
              className="menu-editor-desc"
              value={item.image || ''}
              onChange={(e) => updateItem(item.id, 'image', e.target.value)}
              placeholder="Image path, e.g. /holiday-tray.jpg"
            />
            <div className="menu-editor-toggles">
              <label className="menu-editor-avail">
                <span>Limit per day</span>
                <input
                  type="number" min="0" step="1" value={item.limitPerDay ?? 0}
                  onChange={(e) => updateItem(item.id, 'limitPerDay', e.target.value)}
                />
              </label>
              <label className="menu-editor-avail">
                <input
                  type="checkbox" checked={item.available !== false}
                  onChange={(e) => updateItem(item.id, 'available', e.target.checked)}
                />
                <span>Available</span>
              </label>
              <label className="menu-editor-avail">
                <input
                  type="checkbox" checked={item.spiceLevel === true}
                  onChange={(e) => updateItem(item.id, 'spiceLevel', e.target.checked)}
                />
                <span>🌶 Customer picks spice level</span>
              </label>
              <button type="button" className="admin-btn-ghost" onClick={() => removeItem(item.id)}>
                Remove
              </button>
            </div>
          </div>
        ))}
        <button type="button" className="admin-btn-ghost" onClick={addItem}>+ Add holiday item</button>
      </div>

      <div className="menu-editor-group">
        <span className="event-items-group-name">Booked so far</span>
        {bookedDates.length === 0 && <p className="event-panel-status">No holiday orders yet.</p>}
        {bookedDates.map((date) => (
          <p key={date} className="event-panel-status">
            <strong>{formatHolidayDate(date)}:</strong>{' '}
            {draft.items
              .map((i) => `${i.name} ${booked[date][i.id] || 0}/${i.limitPerDay ?? 0}`)
              .join(' · ')}
          </p>
        ))}
      </div>

      <div className="event-panel-foot">
        <button className="admin-btn-primary" onClick={save} disabled={saving || !dirty}>
          {saving ? 'Saving…' : 'Save holiday settings'}
        </button>
        {msg && <span className="event-saved-msg">{msg}</span>}
      </div>
    </section>
  )
}

function AdminDashboard({ user }) {
  return (
    <div className="admin-dashboard">
      <header className="admin-header">
        <h1>Store Settings</h1>
        <div className="admin-header-right">
          <span className="admin-user">{user.email}</span>
          <button className="admin-btn-ghost" onClick={signOutUser}>
            Sign out
          </button>
        </div>
      </header>

      <EventModePanel />
      <HolidayPanel />
      <MenuEditor />
    </div>
  )
}

export default function AdminPage() {
  const { user, loading } = useAuthUser()

  if (loading) {
    return <div className="admin-loading">Loading…</div>
  }

  if (!user) {
    return <LoginForm title="Arewa Suya — Admin Login" />
  }

  // Store configuration is admin-only. A non-admin (e.g. the server account)
  // that logs in here is told they don't have access.
  if (!isAdminEmail(user)) {
    return (
      <div className="admin-login">
        <div className="admin-login-card">
          <h1 className="admin-login-title">No access</h1>
          <p className="admin-login-error">
            This account isn&apos;t authorized for store settings. Use the admin account,
            or go to the orders page instead.
          </p>
          <button className="admin-btn-ghost" onClick={signOutUser}>
            Sign out
          </button>
        </div>
      </div>
    )
  }

  return <AdminDashboard user={user} />
}
