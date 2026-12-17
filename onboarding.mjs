document.addEventListener('submit', (event) => {
  const form = event.target;
  const message = form.dataset.busy;
  if (!message) return;
  const button = form.querySelector('button');
  form.setAttribute('aria-busy','true');
  const label = button.textContent;
  button.textContent = message;
  button.disabled = true;
  // Recover the control if the browser leaves the form on screen after a failed navigation.
  window.setTimeout(() => {
    form.removeAttribute('aria-busy');
    button.textContent = label;
    button.disabled = false;
  }, 8000);
});

window.addEventListener('pageshow', (event) => {
  if (event.persisted) window.location.reload();
});

if (document.querySelector('[data-first-load]')) window.location.replace('/?load=1');
