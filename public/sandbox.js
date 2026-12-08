// Fake gateway page. It shows the order and lets you pick the outcome.
// The server then redirects back to /pricing/return with a signed URL.
const order = new URLSearchParams(location.search).get('order') ?? '';
document.getElementById('order-field').value = order;

const res = await fetch(`/api/sandbox/order?order=${encodeURIComponent(order)}`);
const data = await res.json();
document.getElementById('order-line').textContent = res.ok
  ? `Order ${data.orderId}: ${data.name}, ${data.credits} credits, ₹${data.priceInr}`
  : 'Unknown order.';
