/**
 * Razorpay's own payment window, for adding money to the shipping wallet (11 Dec 2026). Card numbers and UPI PINs are typed
 * into Razorpay's frame, never into our page. What it hands back is not proof: the server checks it. The script is fetched
 * only when somebody presses Pay.
 */
const SRC = 'https://checkout.razorpay.com/v1/checkout.js';
let loading = null;
function load() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  loading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = SRC; s.async = true;
    s.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('unavailable')));
    s.onerror = () => { loading = null; s.remove(); reject(new Error('unavailable')); };
    document.head.appendChild(s);
  });
  return loading;
}
/** Resolves with what Razorpay hands back when paid. Rejects { dismissed } when closed, { unavailable } when it cannot open. */
export async function openCheckout(options) {
  let Razorpay;
  try { Razorpay = await load(); } catch { throw { unavailable: true }; }
  return new Promise((resolve, reject) => {
    try {
      const w = new Razorpay({ ...options, handler: resolve, modal: { ondismiss: () => reject({ dismissed: true }), confirm_close: true, escape: false } });
      w.open();
    } catch { reject({ unavailable: true }); }
  });
}
