import { lazy, Suspense, useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import AccountModal from './components/AccountModal';
import CartDrawer from './components/CartDrawer';
import CheckoutModal from './components/CheckoutModal';
import Footer from './components/Footer';
import Header from './components/Header';
import Notices from './components/Notices';
import ProductModal from './components/ProductModal';
import EventHost from './events/EventHost';
import Home from './pages/Home';

const Products = lazy(() => import('./pages/Products'));
const Category = lazy(() => import('./pages/Category'));
const Secure = lazy(() => import('./pages/Secure'));
const About = lazy(() => import('./pages/About'));
const PaymentResult = lazy(() => import('./pages/PaymentResult'));
const NotFound = lazy(() => import('./pages/NotFound'));

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <div className="top"><span>ارسال رایگان برای خریدهای بالای ۲ میلیون تومان</span><span>بازگشت کالا تا ۷ روز</span></div>
      <Header />
      <main>
        <Suspense fallback={null}>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/products" element={<Products />} />
            <Route path="/category/:slug" element={<Category />} />
            <Route path="/secure" element={<Secure />} />
            <Route path="/about" element={<About />} />
            <Route path="/payment/result" element={<PaymentResult />} />
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </main>
      <Footer />
      <ProductModal />
      <CartDrawer />
      <CheckoutModal />
      <AccountModal />
      <Notices />
      <EventHost />
    </>
  );
}
