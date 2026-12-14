import { Link } from 'react-router-dom'
import { useConfig } from '../context/ConfigContext'
import { getOpenHolidayDates, formatHolidayDate, isGroupOpen } from '../data/holiday'
import './HolidayBanner.css'

// "Dec 24 • 25 • 26 • 31 • Jan 1": the month is repeated only when it changes.
function formatDateList(dates) {
  let lastMonth = ''
  return dates
    .map((d) => {
      const month = formatHolidayDate(d, { month: 'short' })
      const day = formatHolidayDate(d, { day: 'numeric' })
      const label = month === lastMonth ? day : `${month} ${day}`
      lastMonth = month
      return label
    })
    .join(' • ')
}

// Promotes /holiday on the home page while any holiday date is still bookable.
// variant 'footer' is a slimmer, full-width strip for the bottom of the page.
export default function HolidayBanner({ variant = 'hero' }) {
  const { holiday } = useConfig()
  const dates = getOpenHolidayDates(holiday)
  if (dates.length === 0) return null

  // The nearest cutoff among groups that are still open.
  const cutoff = (holiday.dateGroups || [])
    .filter((g) => isGroupOpen(g))
    .map((g) => g.cutoff)
    .sort()[0]

  const orderBy = formatHolidayDate(cutoff, { weekday: 'short', month: 'short', day: 'numeric' })

  if (variant === 'footer') {
    return (
      <Link to="/holiday" className="holiday-footer">
        <strong className="holiday-footer-title">December Pre-Orders Open</strong>
        <span className="holiday-footer-dates">{formatDateList(dates)}</span>
        <span className="holiday-footer-cutoff">Order by {orderBy}</span>
        <span className="holiday-footer-cta">Order Now →</span>
      </Link>
    )
  }

  return (
    <Link to="/holiday" className="holiday-banner">
      <h2 className="holiday-banner-title">
        December
        <br />
        Pre-Orders Open
      </h2>
      <p className="holiday-banner-dates">{formatDateList(dates)}</p>
      <p className="holiday-banner-cutoff">
        Order by {orderBy}
      </p>
      <p className="holiday-banner-delivery">Pickup + Delivery in Winnipeg</p>
      <span className="holiday-banner-cta">Order Now →</span>
    </Link>
  )
}
