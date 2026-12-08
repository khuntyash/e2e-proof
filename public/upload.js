import { header } from '/common.js';

header();

const form = document.getElementById('upload-form');
const input = document.getElementById('label-file');
const spinner = document.getElementById('uploading');
const error = document.getElementById('upload-error');
const button = form.querySelector('button');

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  error.textContent = '';
  const file = input.files[0];
  if (!file) {
    error.textContent = 'Choose a file first.';
    return;
  }
  // No file-type check here on purpose: the server checks the real bytes,
  // so a renamed .txt file is also caught.
  spinner.hidden = false;
  button.disabled = true;
  try {
    const res = await fetch('/api/upload', {
      method: 'POST',
      headers: { 'x-file-name': encodeURIComponent(file.name) },
      body: file,
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error ?? 'Upload failed.');
    location.assign(`/crop?id=${encodeURIComponent(data.id)}`);
  } catch (err) {
    error.textContent = err.message;
    spinner.hidden = true;
    button.disabled = false;
  }
});
