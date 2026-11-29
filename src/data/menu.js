// ── Arewa Suya Spot Menu ──
// Authentic Kano-Style Suya · 100% Halal · Winnipeg

// Default image used for all items until unique photos are provided.
const DEFAULT_ITEM_IMAGE = '/menu-item.jpg'

// Spice levels a customer can pick for grilled meat (suya) items.
// Order matters: it's the order shown in the selector, mild → hottest.
export const SPICE_LEVELS = ['Mild', 'Medium', 'Hot', 'Extra Hot']

// Default selection when a suya item is added without an explicit choice.
export const DEFAULT_SPICE_LEVEL = 'Mild'

export const menuCategories = [
  {
    id: 'suya-combos',
    name: 'Suya & Combos',
    items: [
      {
        id: 'suya-plate',
        name: 'Beef Suya Plate',
        description: 'Suya + vegetables',
        price: 20.00,
        emoji: '🍖',
        image: '/one-plate.jpg',
        spiceLevel: true,
      },
      {
        id: 'suya-plate-combo-1',
        name: 'Beef Suya Plate Combo 1',
        description: 'Suya + masa + zobo',
        price: 30.00,
        emoji: '🍖',
        image: '/one-plate.jpg',
        spiceLevel: true,
      },
      {
        id: 'suya-plate-combo-2',
        name: 'Beef Suya Plate Combo 2',
        description: 'Suya + masa',
        price: 25.00,
        emoji: '🍖',
        image: '/one-plate.jpg',
        spiceLevel: true,
      },
    ],
  },
  {
    id: 'suya-bundle',
    name: 'Suya Bundle',
    badge: 'Best Value!',
    items: [
      {
        id: 'suya-bundle-3',
        name: 'Beef Suya Bundle — 3 Plates',
        description: '3 Suya Plates — You save $10!',
        price: 50.00,
        emoji: '🍢',
        image: 'three-plates.jpg',
        spiceLevel: true,
      },
    ],
  },
  {
    id: 'family-sides',
    name: 'Family & Sides',
    items: [
      {
        id: 'family-suya-tray',
        name: 'Family Beef Suya Tray',
        description: 'Generous portion for the family',
        price: 100.00,
        emoji: '🍽️',
        image: '/family-tray.jpg',
        spiceLevel: true,
      },
      {
        id: 'family-tray-combo',
        name: 'Family Beef Suya Tray Combo',
        description: 'Suya tray + 8 masa + 6 zobo',
        price: 140.00,
        emoji: '🍽️',
        image: '/family-tray.jpg',
        spiceLevel: true,
      },
    ],
  },
  {
    id: 'packaged-meats',
    name: 'Packaged Meats',
    items: [
      {
        id: 'kilishi',
        name: 'Kilishi',
        description: 'Spiced dried beef jerky — 350 g bag',
        price: 20.00,
        emoji: '🥩',
        image: '/kilishi.jpg',
      },
    ],
  },
  {
    id: 'sides-drinks',
    name: 'Sides & Drinks',
    items: [
      {
        id: 'masa-tray',
        name: 'Masa Tray',
        description: 'Traditional rice cakes — 8 pieces',
        price: 25.00,
        emoji: '🫓',
        image: '/masa.png',
      },
      {
        id: 'masa-plate',
        name: 'Masa Plate',
        description: 'Traditional rice cakes — 4 pieces',
        price: 10.00,
        emoji: '🫓',
        image: '/masa.png',
      },
      {
        id: 'zobo',
        name: 'Zobo',
        description: 'Traditional hibiscus drink',
        price: 5.00,
        emoji: '🥤',
        image: '/zobo.jpeg',
      },
    ],
  },
]

// Flat list of all menu items (for cart/order logic)
export const allMenuItems = menuCategories.flatMap((cat) => cat.items)
