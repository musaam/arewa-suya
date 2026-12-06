import { useState, useEffect, useMemo } from 'react'
import { doc, onSnapshot } from 'firebase/firestore'
import { httpsCallable } from 'firebase/functions'
import { db, functions } from '../firebase'
import { useConfig } from '../context/ConfigContext'
import { SPICE_LEVELS, DEFAULT_SPICE_LEVEL } from '../data/menu'
import { HOLIDAY_TIME_SLOTS, getOpenHolidayDates, formatHolidayDate } from '../data/holiday'
import { PICKUP_ADDRESS } from './CartPage'
import './MenuPage.css'
import './CartPage.css'
import './HolidayPage.css'

const DELIVERY_FEE = 5
// Show "Only N left" once stock is at or below this many units.
const LOW_STOCK_THRESHOLD = 3

function formatPhone(value) {
  const digits = value.replace(/\D/g, '').slice(0, 10)
  if (digits.length < 4) return digits
  if (digits.length < 7) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`
  return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
}

export default function HolidayPage({ onComplete }) {
  const { holiday } = useConfig()
  const openDates = useMemo(() => getOpenHolidayDates(holiday), [holiday])

  const [orderDate, setOrderDate] = useState('')
  const [orderTime, setOrderTime] = useState('')
  const [deliveryMethod, setDeliveryMethod] = useState('pickup')
  const [address, setAddress] = useState('')
  const [customer, setCustomer] = useState({ name: '', email: '', phone: '' })
  // Cart lines: { [`${itemId}::${spice}`]: { id, spiceLevel, quantity } }
  const [lines, setLines] = useState({})
  const [spiceByItem, setSpiceByItem] = useState({})
  // Units already booked for the selected date: { [itemId]: number }
  const [booked, setBooked] = useState({})
  const [errors, setErrors] = useState({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState('')

  const items = useMemo(
    () => (holiday.items || []).filter((i) => i.available !== false),
    [holiday.items]
  )
  const itemById = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])), [items])

  // Drop a selected date that is no longer offered (e.g. cutoff passed).
  useEffect(() => {
    if (orderDate && !openDates.includes(orderDate)) setOrderDate('')
  }, [orderDate, openDates])

  // Live booked counts for the selected date.
  useEffect(() => {
    setBooked({})
    if (!orderDate) return undefined
    return onSnapshot(
      doc(db, 'holidayCounts', orderDate),
      (snap) => setBooked(snap.exists() ? snap.data().counts || {} : {}),
      (err) => console.error('Failed to load holiday availability:', err)
    )
  }, [orderDate])

  const remainingFor = (item) => Math.max(0, (Number(item.limitPerDay) || 0) - (booked[item.id] || 0))

  const qtyInCart = (itemId) =>
    Object.values(lines)
      .filter((l) => l.id === itemId)
      .reduce((sum, l) => sum + l.quantity, 0)

  // If availability drops (another customer ordered, or the date changed),
  // trim cart quantities so they never exceed what is left.
  useEffect(() => {
    setLines((prev) => {
      const used = {}
      let changed = false
      const next = {}
      for (const [key, line] of Object.entries(prev)) {
        const item = itemById[line.id]
        if (!item) { changed = true; continue }
        const left = Math.max(0, remainingFor(item) - (used[line.id] || 0))
        const qty = Math.min(line.quantity, left)
        if (qty !== line.quantity) changed = true
        used[line.id] = (used[line.id] || 0) + qty
        if (qty > 0) next[key] = { ...line, quantity: qty }
      }
      return changed ? next : prev
    })
    // remainingFor depends on booked and items.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [booked, itemById])

  const selectedSpice = (item) => spiceByItem[item.id] || DEFAULT_SPICE_LEVEL

  function addLine(item) {
    if (!orderDate || qtyInCart(item.id) >= remainingFor(item)) return
    const spiceLevel = item.spiceLevel ? selectedSpice(item) : ''
    const key = `${item.id}::${spiceLevel}`
    setLines((prev) => ({
      ...prev,
      [key]: { id: item.id, spiceLevel, quantity: (prev[key]?.quantity || 0) + 1 },
    }))
  }

  function changeLine(key, delta) {
    setLines((prev) => {
      const line = prev[key]
      if (!line) return prev
      const item = itemById[line.id]
      const qty = line.quantity + delta
      if (qty <= 0) {
        const { [key]: _removed, ...rest } = prev
        return rest
      }
      if (delta > 0 && qtyInCart(line.id) >= remainingFor(item)) return prev
      return { ...prev, [key]: { ...line, quantity: qty } }
    })
  }

  const lineList = Object.entries(lines).map(([key, line]) => ({
    key,
    ...line,
    item: itemById[line.id],
  }))
  const subtotal = lineList.reduce((sum, l) => sum + l.item.price * l.quantity, 0)
  const deliveryFee = deliveryMethod === 'delivery' && address.trim() ? DELIVERY_FEE : 0
  const total = subtotal + deliveryFee

  function validate() {
    const e = {}
    if (!orderDate) e.orderDate = 'Please select a date'
    if (!orderTime) e.orderTime = 'Please select a time'
    if (lineList.length === 0) e.items = 'Please add at least one item'
    if (!customer.name.trim()) e.name = 'Please enter your name'
    if (!customer.email.trim()) e.email = 'Please enter your email'
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email.trim())) e.email = 'Please enter a valid email address'
    if (customer.phone.trim() && !/^(\+?1[\s\-.]?)?\(?\d{3}\)?[\s\-.]?\d{3}[\s\-.]?\d{4}$/.test(customer.phone.trim())) {
      e.phone = 'Please enter a valid phone number (e.g. 416-555-1234)'
    }
    if (deliveryMethod === 'delivery' && !address.trim()) e.address = 'Please enter your delivery address'
    setErrors(e)
    return Object.keys(e).length === 0
  }

  async function handlePlaceOrder() {
    if (submitting || !validate()) return
    setSubmitting(true)
    setSubmitError('')
    try {
      const placeHolidayOrder = httpsCallable(functions, 'placeHolidayOrder')
      const result = await placeHolidayOrder({
        customer: {
          name: customer.name.trim(),
          email: customer.email.trim(),
          phone: customer.phone.trim(),
        },
        deliveryMethod,
        address: deliveryMethod === 'delivery' ? address.trim() : '',
        orderDate,
        orderTime,
        items: lineList.map((l) => ({ id: l.id, spiceLevel: l.spiceLevel, quantity: l.quantity })),
      })
      onComplete(result.data.order)
    } catch (err) {
      console.error('Holiday order failed:', err)
      // The function returns plain-language messages for sold-out/closed cases.
      setSubmitError(
        err?.code === 'functions/failed-precondition' || err?.code === 'functions/invalid-argument'
          ? err.message
          : 'We could not place your order. Please try again.'
      )
    } finally {
      setSubmitting(false)
    }
  }

  const clearError = (field) => errors[field] && setErrors((p) => ({ ...p, [field]: '' }))

  if (openDates.length === 0) {
    return (
      <div className="holiday-page">
        <div className="holiday-closed">
          <h1>{holiday.title || 'Holiday Orders'}</h1>
          <p>Holiday ordering is closed. Check the regular menu for weekend orders.</p>
        </div>
      </div>
    )
  }

  return (
    <div className="holiday-page">
      <div className="holiday-content">
        <header className="holiday-header">
          <h1>{holiday.title || 'Holiday Orders'}</h1>
          {holiday.note && <p>{holiday.note}</p>}
        </header>

        <section className="holiday-section">
          <h2>1. Choose your date</h2>
          <div className={`form-field ${errors.orderDate ? 'has-error' : ''}`}>
            <label htmlFor="holiday-date">Pickup / delivery date</label>
            <select
              id="holiday-date"
              value={orderDate}
              onChange={(e) => { setOrderDate(e.target.value); clearError('orderDate') }}
            >
              <option value="">Select a date</option>
              {openDates.map((d) => (
                <option key={d} value={d}>{formatHolidayDate(d, { weekday: 'long', month: 'short', day: 'numeric' })}</option>
              ))}
            </select>
            {errors.orderDate && <span className="field-error">{errors.orderDate}</span>}
          </div>
        </section>

        <section className="holiday-section">
          <h2>2. Choose your items</h2>
          {!orderDate && <p className="holiday-hint">Select a date to see what is available.</p>}
          {errors.items && <span className="field-error">{errors.items}</span>}
          <div className="holiday-items">
            {items.map((item) => {
              const left = orderDate ? remainingFor(item) : null
              const soldOut = left === 0
              const inCart = qtyInCart(item.id)
              const canAdd = orderDate && !soldOut && inCart < left
              return (
                <div key={item.id} className={`holiday-card ${soldOut ? 'sold-out' : ''}`}>
                  <img src={item.image} alt={item.name} className="holiday-card-img" loading="lazy" />
                  <div className="holiday-card-body">
                    <h3 className="menu-item-name">{item.name}</h3>
                    <p className="menu-item-desc">{item.description}</p>
                    {soldOut && <span className="holiday-badge sold">Sold out</span>}
                    {!soldOut && left !== null && left <= LOW_STOCK_THRESHOLD && (
                      <span className="holiday-badge low">Only {left} left</span>
                    )}
                    {item.spiceLevel && !soldOut && (
                      <div className="spice-selector" role="radiogroup" aria-label={`Spice level for ${item.name}`}>
                        <span className="spice-selector-label">🌶 Spice level</span>
                        <div className="spice-options">
                          {SPICE_LEVELS.map((level) => (
                            <button
                              key={level}
                              type="button"
                              role="radio"
                              aria-checked={selectedSpice(item) === level}
                              className={`spice-option ${selectedSpice(item) === level ? 'selected' : ''}`}
                              onClick={() => setSpiceByItem((p) => ({ ...p, [item.id]: level }))}
                            >
                              {level}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="holiday-card-action">
                    <span className="menu-item-price">${Number(item.price).toFixed(2)}</span>
                    <button
                      type="button"
                      className="menu-item-add-btn"
                      onClick={() => addLine(item)}
                      disabled={!canAdd}
                      aria-label={`Add ${item.name} to order`}
                    >
                      +
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        </section>

        {lineList.length > 0 && (
          <section className="holiday-section">
            <h2>Your order</h2>
            {lineList.map((l) => (
              <div key={l.key} className="holiday-line">
                <div className="holiday-line-info">
                  <span>{l.item.name}</span>
                  {l.spiceLevel && <span className="cart-item-spice">🌶 {l.spiceLevel}</span>}
                </div>
                <div className="menu-item-stepper" role="group" aria-label={`Quantity for ${l.item.name}`}>
                  <button className="menu-item-stepper-btn" onClick={() => changeLine(l.key, -1)} aria-label="Decrease quantity">−</button>
                  <span className="menu-item-stepper-value" aria-live="polite">{l.quantity}</span>
                  <button className="menu-item-stepper-btn" onClick={() => changeLine(l.key, 1)} aria-label="Increase quantity">+</button>
                </div>
                <span className="holiday-line-total">${(l.item.price * l.quantity).toFixed(2)}</span>
              </div>
            ))}
          </section>
        )}

        <section className="holiday-section">
          <h2>3. Your details</h2>
          <div className={`form-field ${errors.name ? 'has-error' : ''}`}>
            <label htmlFor="holiday-name">Name</label>
            <input
              id="holiday-name"
              type="text"
              value={customer.name}
              onChange={(e) => { setCustomer((p) => ({ ...p, name: e.target.value })); clearError('name') }}
              autoComplete="given-name"
            />
            {errors.name && <span className="field-error">{errors.name}</span>}
          </div>
          <div className={`form-field ${errors.email ? 'has-error' : ''}`}>
            <label htmlFor="holiday-email">Email</label>
            <input
              id="holiday-email"
              type="email"
              value={customer.email}
              onChange={(e) => { setCustomer((p) => ({ ...p, email: e.target.value })); clearError('email') }}
              autoComplete="email"
            />
            {errors.email && <span className="field-error">{errors.email}</span>}
          </div>
          <div className={`form-field ${errors.phone ? 'has-error' : ''}`}>
            <label htmlFor="holiday-phone">Phone Number <span className="field-optional">(optional)</span></label>
            <input
              id="holiday-phone"
              type="tel"
              placeholder="(416) 555-1234"
              value={customer.phone}
              onChange={(e) => { setCustomer((p) => ({ ...p, phone: formatPhone(e.target.value) })); clearError('phone') }}
              autoComplete="tel"
            />
            {errors.phone && <span className="field-error">{errors.phone}</span>}
          </div>
        </section>

        <section className="holiday-section">
          <h2>4. Pickup or delivery</h2>
          <div className="delivery-toggle">
            <button type="button" className={`toggle-btn ${deliveryMethod === 'pickup' ? 'active' : ''}`} onClick={() => setDeliveryMethod('pickup')}>
              Pickup
            </button>
            <button type="button" className={`toggle-btn ${deliveryMethod === 'delivery' ? 'active' : ''}`} onClick={() => setDeliveryMethod('delivery')}>
              Delivery
            </button>
          </div>
          {deliveryMethod === 'pickup' ? (
            <div className="pickup-address">
              <span className="pickup-address-label">📍 Pickup Location</span>
              <span className="pickup-address-value">{PICKUP_ADDRESS}</span>
            </div>
          ) : (
            <div className={`form-field ${errors.address ? 'has-error' : ''}`}>
              <label htmlFor="holiday-address">Delivery Address</label>
              <textarea
                id="holiday-address"
                rows={3}
                placeholder="Street address, unit/apt, city, postal code"
                value={address}
                onChange={(e) => { setAddress(e.target.value); clearError('address') }}
                autoComplete="street-address"
              />
              {errors.address && <span className="field-error">{errors.address}</span>}
              {address.trim() && <p className="delivery-note">A ${DELIVERY_FEE.toFixed(2)} delivery fee has been added to your order.</p>}
            </div>
          )}
          <div className={`form-field ${errors.orderTime ? 'has-error' : ''}`}>
            <label htmlFor="holiday-time">Time</label>
            <select
              id="holiday-time"
              value={orderTime}
              onChange={(e) => { setOrderTime(e.target.value); clearError('orderTime') }}
            >
              <option value="">Select a time</option>
              {HOLIDAY_TIME_SLOTS.map((slot) => <option key={slot} value={slot}>{slot}</option>)}
            </select>
            {errors.orderTime && <span className="field-error">{errors.orderTime}</span>}
          </div>
        </section>

        <section className="holiday-section order-summary">
          <h2>Order Summary</h2>
          <div className="summary-line"><span>Subtotal</span><span>${subtotal.toFixed(2)}</span></div>
          {deliveryFee > 0 && (
            <div className="summary-line"><span>Delivery Fee</span><span>${deliveryFee.toFixed(2)}</span></div>
          )}
          <div className="summary-line total"><span>Total</span><span>${total.toFixed(2)}</span></div>
          {submitError && <p className="field-error holiday-submit-error" role="alert">{submitError}</p>}
          <button className="btn-primary checkout-btn" onClick={handlePlaceOrder} disabled={submitting}>
            {submitting ? 'Placing order…' : 'Place Order'}
          </button>
        </section>
      </div>
    </div>
  )
}
