// Shared header: shows the credit balance.
// The balance is a plain <span> with NO test id and NO role, on purpose:
// tests have to find it by its visible text.
export async function refreshCredits() {
  const el = document.querySelector('.credits');
  if (!el) return;
  const res = await fetch('/api/balance');
  const { credits } = await res.json();
  el.textContent = `Credits: ${credits}`;
}

export function header() {
  const h = document.createElement('header');
  h.innerHTML = `
    <a class="brand" href="/">Demo Label Cropper</a>
    <nav><a href="/">Upload</a> &nbsp; <a href="/pricing">Pricing</a></nav>
    <span class="credits">Credits: …</span>`;
  document.body.prepend(h);
  refreshCredits();
}
