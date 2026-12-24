/* Copies the contact address and says so. Without clipboard access it selects the address instead. */
(function () {
  'use strict';
  var b = document.getElementById('copy'), a = document.getElementById('mail'), said = document.getElementById('copied'), label = b.querySelector('span'), t; b.hidden = false;
  function tell(ok) { b.classList.toggle('done', ok); label.textContent = ok ? 'Copied' : 'Selected. Press Ctrl+C or Cmd+C'; said.textContent = ok ? 'Address copied: contact@atlaslegis.com' : 'Address selected. Press Control C or Command C to copy it.'; clearTimeout(t); t = setTimeout(function () { b.classList.remove('done'); label.textContent = 'Copy address'; said.textContent = ''; }, 3200); }
  function select() { var r = document.createRange(), s = getSelection(); r.selectNodeContents(a); s.removeAllRanges(); s.addRange(r); tell(false); }
  b.addEventListener('click', function () { if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText('contact@atlaslegis.com').then(function () { tell(true); }, select); else select(); });
})();
