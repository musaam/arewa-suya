import { useState } from 'react'
import { BrowserRouter, Routes, Route, useNavigate, useLocation } from 'react-router-dom'
import { collection, addDoc, doc, runTransaction, serverTimestamp } from 'firebase/firestore'
import { getFunctions, httpsCallable } from 'firebase/functions'
import { db } from './firebase'
import { CartProvider, useCart } from './context/CartContext'
import { ConfigProvider } from './context/ConfigContext'
import Navbar from './components/Navbar'
import HolidayBanner from './components/HolidayBanner'
import ScrollToTop from './components/ScrollToTop'
import MenuPage from './pages/MenuPage'
import CartPage from './pages/CartPage'
import OrderConfirmationPage from './pages/OrderConfirmationPage'
import ReviewPage from './pages/ReviewPage'
import AdminPage from './pages/AdminPage'
import ServerPage from './pages/ServerPage'
import HolidayPage from './pages/HolidayPage'

function AppContent() {
  const [completedOrder, setCompletedOrder] = useState(null)
  const [orderStatus, setOrderStatus] = useState('idle')
  const { items, totalPrice, clearCart } = useCart()
  const navigate = useNavigate()
  const location = useLocation()

  const hideNavbar = location.pathname === '/confirmation' || location.pathname === '/admin' || location.pathname === '/server'

  // The holiday promo strip is a storefront element; skip it where it would be redundant or in staff views.
  const showHolidayFooter = !hideNavbar && location.pathname !== '/holiday'

  async function handleCheckout(customer, { isEvent, eventName, deliveryMethod, deliveryFee, orderDate, orderTime, address, pickupAddress }) {
    const grandTotal = totalPrice + deliveryFee

    const order = {
      customer: {
        name: customer.name.trim(),
        email: customer.email.trim(),
        phone: customer.phone.trim(),
      },
      orderType: isEvent ? 'event' : 'regular',
      eventName: isEvent ? (eventName || '') : '',
      deliveryMethod,
      deliveryFee,
      orderDate: orderDate || '',
      orderTime: orderTime || '',
      address: address || '',
      pickupAddress: pickupAddress || '',
      items: items.map((item) => ({
        id: item.id,
        name: item.name,
        emoji: item.emoji,
        spiceLevel: item.spiceLevel || '',
        price: item.price,
        quantity: item.quantity,
        subtotal: item.price * item.quantity,
      })),
      subtotal: totalPrice,
      grandTotal,
    }

    setCompletedOrder(order)
    clearCart()
    navigate('/confirmation')
    window.scrollTo({ top: 0, behavior: 'instant' })
    setOrderStatus('saving')

    try {
      // Atomically increment order counter and get the new order number
      const counterRef = doc(db, 'counters', 'orders')
      const orderNumber = await runTransaction(db, async (transaction) => {
        const counterDoc = await transaction.get(counterRef)
        const nextNumber = (counterDoc.exists() ? counterDoc.data().current : 0) + 1
        transaction.set(counterRef, { current: nextNumber })
        return nextNumber
      })

      const docRef = await addDoc(collection(db, 'orders'), {
        ...order,
        orderNumber,
        status: 'active',
        createdAt: serverTimestamp(),
      })
      setOrderStatus('saved')
      setCompletedOrder((prev) => ({ ...prev, firestoreId: docRef.id, orderNumber }))

      // Send order notification email — failure here doesn't affect the order
      try {
        const functions = getFunctions()
        const sendOrderEmail = httpsCallable(functions, 'sendOrderEmail')
        await sendOrderEmail({ order: { ...order, orderNumber } })
      } catch (emailErr) {
        console.error('Email notification failed (order still saved):', emailErr)
      }
    } catch (err) {
      console.error('Failed to save order:', err)
      setOrderStatus('error')
    }
  }

  // Holiday orders are placed by the placeHolidayOrder Cloud Function, which
  // saves the order and sends the emails. On success, show the confirmation.
  function handleHolidayComplete(order) {
    setCompletedOrder(order)
    setOrderStatus('saved')
    navigate('/confirmation')
    window.scrollTo({ top: 0, behavior: 'instant' })
  }

  return (
    <div className="app">
      <ScrollToTop />
      {!hideNavbar && <Navbar />}
      <main className="main-content">
        <Routes>
          <Route path="/" element={<MenuPage />} />
          <Route path="/order" element={<CartPage onCheckout={handleCheckout} />} />
          <Route path="/holiday" element={<HolidayPage onComplete={handleHolidayComplete} />} />
          <Route path="/reviews" element={<ReviewPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/server" element={<ServerPage />} />
          <Route
            path="/confirmation"
            element={
              <OrderConfirmationPage
                order={completedOrder}
                orderStatus={orderStatus}
                onOrderAgain={() => {
                  setOrderStatus('idle')
                  setCompletedOrder(null)
                  navigate('/')
                  window.scrollTo({ top: 0, behavior: 'instant' })
                }}
              />
            }
          />
        </Routes>
      </main>
      {showHolidayFooter && <HolidayBanner variant="footer" />}
    </div>
  )
}

export default function App() {
  return (
    <BrowserRouter>
      <ConfigProvider>
        <CartProvider>
          <AppContent />
        </CartProvider>
      </ConfigProvider>
    </BrowserRouter>
  )
}
