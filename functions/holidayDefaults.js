// Fallback holiday config used when the Firestore doc config/holiday does not
// exist. Copy of src/data/holiday.js (buildDefaultHolidayConfig). Keep in sync.

const DEFAULT_LIMIT_PER_DAY = 10

const TIME_SLOTS = [
  '1:00 PM', '1:30 PM', '2:00 PM', '2:30 PM', '3:00 PM', '3:30 PM',
  '4:00 PM', '4:30 PM', '5:00 PM', '5:30 PM', '6:00 PM', '6:30 PM',
  '7:00 PM', '7:30 PM', '8:00 PM',
]

const SPICE_LEVELS = ['Mild', 'Medium', 'Hot', 'Extra Hot']

function buildDefaultHolidayConfig(now = new Date()) {
  const year = now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear()
  return {
    enabled: true,
    items: [
      {
        id: 'holiday-family-gathering-plates',
        name: 'Family Gathering — 3 Plates',
        price: 50,
        emoji: '🍢',
        spiceLevel: true,
        available: true,
        limitPerDay: DEFAULT_LIMIT_PER_DAY,
      },
      {
        id: 'holiday-family-gathering-tray',
        name: 'Family Gathering — Family Tray',
        price: 100,
        emoji: '🍽',
        spiceLevel: true,
        available: true,
        limitPerDay: DEFAULT_LIMIT_PER_DAY,
      },
      {
        id: 'holiday-celebration-package',
        name: 'Celebration Package',
        price: 140,
        emoji: '🎉',
        spiceLevel: true,
        available: true,
        limitPerDay: DEFAULT_LIMIT_PER_DAY,
      },
    ],
    dateGroups: [
      { dates: [`${year}-12-24`, `${year}-12-25`, `${year}-12-26`], cutoff: `${year}-12-22` },
      { dates: [`${year}-12-31`, `${year + 1}-01-01`], cutoff: `${year}-12-29` },
    ],
  }
}

module.exports = { buildDefaultHolidayConfig, TIME_SLOTS, SPICE_LEVELS }
