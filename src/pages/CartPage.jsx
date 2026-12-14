import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { useCart } from '../context/CartContext'
import { useConfig } from '../context/ConfigContext'
import { getHolidayBlockedDates } from '../data/holiday'
import CartItem from '../components/CartItem'
import './CartPage.css'

// Arewa Suya Spot pickup location
export const PICKUP_ADDRESS = '229 Kearney St, Winnipeg, MB'

// Persist checkout form details for the duration of the browser session so they
// survive navigating away (e.g. "Continue Shopping") and back to the cart.
const CHECKOUT_STORAGE_KEY = 'arewa-checkout-details'

function loadCheckoutDetails() {
  try {
    const raw = sessionStorage.getItem(CHECKOUT_STORAGE_KEY)
    return raw ? JSON.parse(raw) : null
  } catch {
    return null
  }
}

export function clearCheckoutDetails() {
  try {
    sessionStorage.removeItem(CHECKOUT_STORAGE_KEY)
  } catch {
    /* ignore storage errors */
  }
}

export default function CartPage({ onCheckout }) {
  const navigate = useNavigate()
  const { items, totalPrice, totalItems } = useCart()
  const { eventMode, holiday } = useConfig()
  // Holiday days are served by holiday orders only.
  const holidayBlockedDates = getHolidayBlockedDates(holiday)
  const isEvent = eventMode.enabled

  const saved = loadCheckoutDetails() || {}
  const [customer, setCustomer] = useState(saved.customer || { name: '', email: '', phone: '' })
  const [deliveryMethod, setDeliveryMethod] = useState(saved.deliveryMethod || 'pickup')
  const [orderDate, setOrderDate] = useState(saved.orderDate || '')
  const [orderTime, setOrderTime] = useState(saved.orderTime || '')
  const [address, setAddress] = useState(saved.address || '')
  const [errors, setErrors] = useState({})

  // Save form details to sessionStorage whenever they change.
  useEffect(() => {
    try {
      sessionStorage.setItem(
        CHECKOUT_STORAGE_KEY,
        JSON.stringify({ customer, deliveryMethod, orderDate, orderTime, address })
      )
    } catch {
      /* ignore storage errors (e.g. private mode quota) */
    }
  }, [customer, deliveryMethod, orderDate, orderTime, address])

  // In event mode everything is pickup at the event, with no delivery fee.
  const effectiveDeliveryMethod = isEvent ? 'pickup' : deliveryMethod
  const deliveryFee = !isEvent && deliveryMethod === 'delivery' && address.trim() ? 5.00 : 0
  const grandTotal = totalPrice + deliveryFee

  function formatPhone(value) {
    const digits = value.replace(/\D/g, '').slice(0, 10)
    if (digits.length < 4) return digits
    if (digits.length < 7) return `(${digits.slice(0, 3)}) ${digits.slice(3)}`
    return `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
  }

  function handlePhoneChange(e) {
    const formatted = formatPhone(e.target.value)
    setCustomer((p) => ({ ...p, phone: formatted }))
    if (errors.phone) setErrors((p) => ({ ...p, phone: '' }))
  }

  // Same-day orders must be placed before this hour (24h clock). After it,
  // today is no longer offered as a pickup/delivery date.
  const SAME_DAY_CUTOFF_HOUR = 13 // 1:00 PM

  function isSameDay(a, b) {
    return a.getFullYear() === b.getFullYear()
      && a.getMonth() === b.getMonth()
      && a.getDate() === b.getDate()
  }

  // Returns true if an order for `date` can no longer be placed today because
  // it's the same calendar day and we're past the 1 PM cutoff.
  function isPastSameDayCutoff(date, now = new Date()) {
    return isSameDay(date, now) && now.getHours() >= SAME_DAY_CUTOFF_HOUR
  }

  function getNextWeekendDates() {
    const dates = []
    const now = new Date()
    for (let i = 0; i < 28; i++) {
      const d = new Date(now)
      d.setDate(now.getDate() + i)
      const day = d.getDay()
      if (day !== 0 && day !== 6) continue
      // Skip today if we're past the same-day cutoff (1 PM).
      if (isPastSameDayCutoff(d, now)) continue
      // Holiday days are holiday-orders only.
      if (holidayBlockedDates.includes(formatDateValue(d))) continue
      dates.push(new Date(d))
    }
    return dates
  }

  const weekendDates = getNextWeekendDates()
  const validDateValues = weekendDates.map(formatDateValue)

  // If a previously-selected date is no longer offered (e.g. the page was open
  // past the 1 PM same-day cutoff, or a restored sessionStorage value is now in
  // the past), clear it so the dropdown doesn't show a stale/blank selection.
  useEffect(() => {
    if (orderDate && !validDateValues.includes(orderDate)) {
      setOrderDate('')
    }
    // validDateValues is derived from the current time; depending on its joined
    // form keeps this in sync without re-running every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [orderDate, validDateValues.join(',')])

  function formatDateOption(date) {
    const dayName = date.toLocaleDateString('en-US', { weekday: 'long' })
    const month = date.toLocaleDateString('en-US', { month: 'short' })
    const dayNum = date.getDate()
    return `${dayName}, ${month} ${dayNum}`
  }

  function formatDateValue(date) {
    // Use local date components (not toISOString, which converts to UTC and can
    // shift the date by a day for users in negative UTC offsets in the evening).
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, '0')
    const day = String(date.getDate()).padStart(2, '0')
    return `${year}-${month}-${day}`
  }

  const timeSlots = [
    '1:00 PM', '1:30 PM',
    '2:00 PM', '2:30 PM',
    '3:00 PM', '3:30 PM',
    '4:00 PM', '4:30 PM',
    '5:00 PM', '5:30 PM',
    '6:00 PM', '6:30 PM',
    '7:00 PM', '7:30 PM',
    '8:00 PM',
  ]

  function validate() {
    const newErrors = {}
    if (!customer.name.trim()) {
      newErrors.name = 'Please enter your name'
    }
    if (!customer.email.trim()) {
      newErrors.email = 'Please enter your email'
    } else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email.trim())) {
      newErrors.email = 'Please enter a valid email address'
    }
    if (customer.phone.trim() && !/^(\+?1[\s\-.]?)?\(?\d{3}\)?[\s\-.]?\d{3}[\s\-.]?\d{4}$/.test(customer.phone.trim())) {
      newErrors.phone = 'Please enter a valid phone number (e.g. 416-555-1234)'
    }
    if (!isEvent) {
      if (!orderDate) {
        newErrors.orderDate = 'Please select a date'
      } else if (holidayBlockedDates.includes(orderDate)) {
        newErrors.orderDate = 'That day is reserved for holiday orders. Please choose another date.'
      } else {
        // Parse the YYYY-MM-DD value as a local date and re-check the cutoff in
        // case the page was left open past 1 PM with today still selected.
        const [y, m, d] = orderDate.split('-').map(Number)
        const selected = new Date(y, m - 1, d)
        if (isPastSameDayCutoff(selected)) {
          newErrors.orderDate = 'Same-day orders must be placed before 1:00 PM. Please choose another date.'
        }
      }
      if (!orderTime) {
        newErrors.orderTime = 'Please select a time'
      }
      if (deliveryMethod === 'delivery' && !address.trim()) {
        newErrors.address = 'Please enter your delivery address'
      }
    }
    setErrors(newErrors)
    return Object.keys(newErrors).length === 0
  }

  function handlePlaceOrder() {
    if (validate()) {
      onCheckout(customer, {
        isEvent,
        eventName: isEvent ? eventMode.name : '',
        deliveryMethod: effectiveDeliveryMethod,
        deliveryFee,
        orderDate: isEvent ? '' : orderDate,
        orderTime: isEvent ? '' : orderTime,
        address: !isEvent && deliveryMethod === 'delivery' ? address.trim() : '',
        pickupAddress: isEvent ? eventMode.location : (effectiveDeliveryMethod === 'pickup' ? PICKUP_ADDRESS : ''),
      })
      // Order submitted — don't keep the details around for the next order.
      clearCheckoutDetails()
    }
  }

  if (items.length === 0) {
    return (
      <div className="cart-page">
        <div className="cart-empty">
          <h2>Your order is empty</h2>
          <p>Head back to the menu and add some items!</p>
          <button className="btn-primary" onClick={() => navigate('/')}>
            Browse Menu
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="cart-page">
      <div className="cart-content">
        <div className="cart-header">
          <h1>Your Order</h1>
          <span className="cart-item-count">{totalItems} {totalItems === 1 ? 'item' : 'items'}</span>
        </div>

        <div className="cart-layout">
          {/* Items list */}
          <div className="cart-items-list">
            {items.map((item) => (
              <CartItem key={item.lineId} item={item} />
            ))}
            <button className="add-more-btn" onClick={() => navigate('/')}>
              + Add more items
            </button>
          </div>

          {/* Right column: customer details + order summary */}
          <div className="cart-right">
            {/* Customer details */}
            <div className="customer-form">
              <h2>Your Details</h2>
              <div className={`form-field ${errors.name ? 'has-error' : ''}`}>
                <label htmlFor="customer-name">Name</label>
                <input
                  id="customer-name"
                  type="text"
                  placeholder="e.g. Alex"
                  value={customer.name}
                  onChange={(e) => {
                    setCustomer((p) => ({ ...p, name: e.target.value }))
                    if (errors.name) setErrors((p) => ({ ...p, name: '' }))
                  }}
                  autoComplete="given-name"
                />
                {errors.name && <span className="field-error">{errors.name}</span>}
              </div>
              <div className={`form-field ${errors.email ? 'has-error' : ''}`}>
                <label htmlFor="customer-email">Email</label>
                <input
                  id="customer-email"
                  type="email"
                  placeholder="e.g. alex@example.com"
                  value={customer.email}
                  onChange={(e) => {
                    setCustomer((p) => ({ ...p, email: e.target.value }))
                    if (errors.email) setErrors((p) => ({ ...p, email: '' }))
                  }}
                  autoComplete="email"
                />
                {errors.email && <span className="field-error">{errors.email}</span>}
              </div>
              <div className={`form-field ${errors.phone ? 'has-error' : ''}`}>
                <label htmlFor="customer-phone">Phone Number <span className="field-optional">(optional)</span></label>
                <input
                  id="customer-phone"
                  type="tel"
                  placeholder="(416) 555-1234"
                  value={customer.phone}
                  onChange={handlePhoneChange}
                  autoComplete="tel"
                />
                {errors.phone && <span className="field-error">{errors.phone}</span>}
              </div>
            </div>

            {/* Delivery method */}
            {isEvent ? (
              <div className="delivery-method">
                <h2>Pickup at {eventMode.name}</h2>
                <div className="pickup-address">
                  <span className="pickup-address-label">📍 Event Location</span>
                  <span className="pickup-address-value">{eventMode.location || 'See event details'}</span>
                </div>
                {eventMode.note && <p className="delivery-note">{eventMode.note}</p>}
              </div>
            ) : (
              <div className="delivery-method">
                <h2>Order Type</h2>
                <div className="delivery-toggle">
                  <button
                    className={`toggle-btn ${deliveryMethod === 'pickup' ? 'active' : ''}`}
                    onClick={() => setDeliveryMethod('pickup')}
                    type="button"
                  >
                    Pickup
                  </button>
                  <button
                    className={`toggle-btn ${deliveryMethod === 'delivery' ? 'active' : ''}`}
                    onClick={() => setDeliveryMethod('delivery')}
                    type="button"
                  >
                    Delivery
                  </button>
                </div>
                {deliveryMethod === 'delivery' && (
                  <div className={`form-field delivery-address-field ${errors.address ? 'has-error' : ''}`}>
                    <label htmlFor="delivery-address">Delivery Address</label>
                    <textarea
                      id="delivery-address"
                      placeholder="Street address, unit/apt, city, postal code"
                      value={address}
                      onChange={(e) => {
                        setAddress(e.target.value)
                        if (errors.address) setErrors((p) => ({ ...p, address: '' }))
                      }}
                      rows={3}
                      autoComplete="street-address"
                    />
                    {errors.address && <span className="field-error">{errors.address}</span>}
                  </div>
                )}

                {deliveryMethod === 'delivery' && address.trim() && (
                  <p className="delivery-note">A $5.00 delivery fee has been added to your order.</p>
                )}

                {deliveryMethod === 'pickup' && (
                  <div className="pickup-address">
                    <span className="pickup-address-label">📍 Pickup Location</span>
                    <span className="pickup-address-value">{PICKUP_ADDRESS}</span>
                  </div>
                )}
              </div>
            )}

            {/* Date & Time selection — not used in event mode (pickup is ASAP) */}
            {!isEvent && (
              <div className="datetime-section">
              <h2>{deliveryMethod === 'pickup' ? 'Pickup' : 'Delivery'} Date &amp; Time</h2>
              <p className="datetime-note">We prepare fresh suya on weekends only (Saturday &amp; Sunday).</p>
              <div className={`form-field ${errors.orderDate ? 'has-error' : ''}`}>
                <label htmlFor="order-date">Date</label>
                <select
                  id="order-date"
                  value={orderDate}
                  onChange={(e) => {
                    setOrderDate(e.target.value)
                    if (errors.orderDate) setErrors((p) => ({ ...p, orderDate: '' }))
                  }}
                >
                  <option value="">Select a date</option>
                  {weekendDates.map((date) => (
                    <option key={formatDateValue(date)} value={formatDateValue(date)}>
                      {formatDateOption(date)}
                    </option>
                  ))}
                </select>
                {errors.orderDate && <span className="field-error">{errors.orderDate}</span>}
              </div>
              <div className={`form-field ${errors.orderTime ? 'has-error' : ''}`}>
                <label htmlFor="order-time">Time</label>
                <select
                  id="order-time"
                  value={orderTime}
                  onChange={(e) => {
                    setOrderTime(e.target.value)
                    if (errors.orderTime) setErrors((p) => ({ ...p, orderTime: '' }))
                  }}
                >
                  <option value="">Select a time</option>
                  {timeSlots.map((slot) => (
                    <option key={slot} value={slot}>{slot}</option>
                  ))}
                </select>
                {errors.orderTime && <span className="field-error">{errors.orderTime}</span>}
              </div>
            </div>
            )}

            {/* Order summary */}
            <div className="order-summary">
              <h2>Order Summary</h2>
              <div className="summary-line">
                <span>Subtotal</span>
                <span>${totalPrice.toFixed(2)}</span>
              </div>
              {deliveryFee > 0 && (
                <div className="summary-line">
                  <span>Delivery Fee</span>
                  <span>${deliveryFee.toFixed(2)}</span>
                </div>
              )}
              <div className="summary-line total">
                <span>Total</span>
                <span>${grandTotal.toFixed(2)}</span>
              </div>
              <button className="btn-primary checkout-btn" onClick={handlePlaceOrder}>
                Place Order
              </button>
              <button className="btn-secondary" onClick={() => navigate('/')}>
                ← Continue Shopping
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
