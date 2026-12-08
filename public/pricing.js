import { header } from '/common.js';

header();

const spinner = document.getElementById('redirecting');
const error = document.getElementById('pricing-error');

for (const button of document.querySelectorAll('button[data-pack]')) {
  button.addEventListener('click', async () => {
    error.textContent = '';
    spinner.hidden = false;
    document.querySelectorAll('button[data-pack]').forEach((b) => (b.disabled = true));
    try {
      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ pack: button.dataset.pack }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not start the payment.');
      location.assign(data.redirect);
    } catch (err) {
      error.textContent = err.message;
      spinner.hidden = true;
      document.querySelectorAll('button[data-pack]').forEach((b) => (b.disabled = false));
    }
  });
}
