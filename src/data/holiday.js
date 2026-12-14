// ── Holiday ordering ──
// Defaults for the /holiday page. The live values come from the Firestore doc
// config/holiday (editable on /admin); this is the fallback when that doc
// doesn't exist yet.
//
// NOTE: functions/holidayDefaults.js holds a copy of these defaults for the
// placeHolidayOrder Cloud Function. Keep the two in sync.

export const HOLIDAY_TIME_SLOTS = [
  '1:00 PM', '1:30 PM',
  '2:00 PM', '2:30 PM',
  '3:00 PM', '3:30 PM',
  '4:00 PM', '4:30 PM',
  '5:00 PM', '5:30 PM',
  '6:00 PM', '6:30 PM',
  '7:00 PM', '7:30 PM',
  '8:00 PM',
]

// Cutoffs are evaluated on the calendar date in Winnipeg.
export const STORE_TIME_ZONE = 'America/Winnipeg'

// Maximum units of each item accepted per holiday day, until the admin sets one.
export const DEFAULT_LIMIT_PER_DAY = 10

// Today's date (YYYY-MM-DD) in the store's time zone.
export function todayInStoreZone(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: STORE_TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

// A group of dates is open for booking through the end of its cutoff day.
export function isGroupOpen(group, now = new Date()) {
  return Boolean(group.cutoff) && todayInStoreZone(now) <= group.cutoff
}

// Sorted list of dates that can still be booked, or [] if holiday ordering is
// switched off or every cutoff has passed.
export function getOpenHolidayDates(holiday, now = new Date()) {
  if (!holiday?.enabled) return []
  const dates = (holiday.dateGroups || [])
    .filter((g) => isGroupOpen(g, now))
    .flatMap((g) => g.dates || [])
  return [...new Set(dates)].sort()
}

// Every holiday date, including ones whose booking cutoff has passed. On these
// days we only serve holiday orders, so regular checkout must not offer them.
// Empty when holiday ordering is switched off.
export function getHolidayBlockedDates(holiday) {
  if (!holiday?.enabled) return []
  return [...new Set((holiday.dateGroups || []).flatMap((g) => g.dates || []))]
}

export function formatHolidayDate(dateStr, options = { weekday: 'long', month: 'short', day: 'numeric' }) {
  const d = new Date(`${dateStr}T00:00:00`)
  if (isNaN(d.getTime())) return dateStr
  return d.toLocaleDateString('en-US', options)
}

export function buildDefaultHolidayConfig(now = new Date()) {
  // Jan 1 belongs to the season that started the previous December.
  const year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()
  return {
    enabled: true,
    title: 'Holiday Orders',
    note: 'Pre-order your holiday suya. Limited quantities available each day.',
    items: [
      {
        id: 'holiday-family-gathering-plates',
        name: 'Family Gathering — 3 Plates',
        description: '3 plates of beef suya + complimentary pop can',
        price: 50,
        emoji: '🍢',
        image: '/small-gathering.jpg',
        spiceLevel: true,
        available: true,
        limitPerDay: DEFAULT_LIMIT_PER_DAY,
      },
      {
        id: 'holiday-family-gathering-tray',
        name: 'Family Gathering — Family Tray',
        description: 'Family tray of beef suya + complimentary non-alcoholic wine',
        price: 100,
        emoji: '🍽',
        image: '/family-gathering.jpg',
        spiceLevel: true,
        available: true,
        limitPerDay: DEFAULT_LIMIT_PER_DAY,
      },
      {
        id: 'holiday-celebration-package',
        name: 'Celebration Package',
        description:
          'Family combo: family tray of beef suya + 8 masa + 6 zobo + 1 complimentary non-alcoholic wine',
        price: 140,
        emoji: '🎉',
        image: '/celebration-package.jpg',
        spiceLevel: true,
        available: true,
        limitPerDay: DEFAULT_LIMIT_PER_DAY,
      },
    ],
    dateGroups: [
      {
        dates: [`${year}-12-24`, `${year}-12-25`, `${year}-12-26`],
        cutoff: `${year}-12-22`,
      },
      {
        dates: [`${year}-12-31`, `${year + 1}-01-01`],
        cutoff: `${year}-12-29`,
      },
    ],
  }
}
