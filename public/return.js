import { header, refreshCredits } from '/common.js';

header();

// The page never trusts the URL by itself. It asks the server to check the
// signature (HMAC of order id + status) before it shows success.
const params = new URLSearchParams(location.search);
const ok = document.getElementById('payment-ok');
const error = document.getElementById('payment-error');

const res = await fetch(`/api/payments/verify?${new URLSearchParams({
  order: params.get('order') ?? '',
  status: params.get('status') ?? '',
  sig: params.get('sig') ?? '',
})}`);
const data = await res.json();
document.getElementById('checking').hidden = true;

if (!res.ok) {
  error.textContent = data.error ?? 'Could not check the payment.';
} else if (data.status === 'success' && data.added > 0) {
  ok.textContent = `Payment successful. ${data.added} credits added for order ${data.orderId}.`;
  ok.hidden = false;
} else if (data.status === 'success') {
  // A reload of the same link: the credits for this order were added before, so nothing is added now.
  ok.textContent = `Payment successful. The credits for order ${data.orderId} were already added.`;
  ok.hidden = false;
} else {
  error.textContent = `Payment failed for order ${data.orderId}. No credits were added.`;
}
refreshCredits();
