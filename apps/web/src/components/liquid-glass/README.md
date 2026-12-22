Liquid glass by Bilal Abdullah Gürşen (https://github.com/bilalgursen/liquid-glass, MIT, see LICENSE).
Only the core is here: engine, dom-snapshot, glass-layer and glass-lens. It draws with WebGL2 on this
device and makes no network requests. Without WebGL2 the plain CSS look stays.

Two changes:
- glass-lens also accepts options marked `data-glass-option`, so the menu can use the lens while its
  items stay plain buttons.
- engine skips software renderers (no GPU). Drawn in software it froze the page for
  seconds, so those computers get the CSS look.
