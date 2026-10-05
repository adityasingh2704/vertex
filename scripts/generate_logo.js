const fs = require('fs');
const path = require('path');

// Light Mode Logo (Black ERTEX, Purple/Violet Left Wing & Vibrant Cyan Right Wing)
const primarySvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 48" fill="none" width="200" height="48">
  <defs>
    <linearGradient id="vl_grad_light" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#5B45FF" />
      <stop offset="100%" stop-color="#4F46E5" />
    </linearGradient>
    <linearGradient id="vr_grad_light" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#00D2FF" />
      <stop offset="100%" stop-color="#06B6D4" />
    </linearGradient>
  </defs>
  <!-- Left Wing (Purple / Royal Blue) -->
  <polygon points="2,6 18,17 21,44" fill="url(#vl_grad_light)" />
  <!-- Right Wing (Cyan / Turquoise) -->
  <polygon points="25,17 41,6 23,44" fill="url(#vr_grad_light)" />
  <!-- Wordmark ERTEX (Black) -->
  <text x="39" y="42" font-family="'Inter', 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-weight="900" font-size="43" letter-spacing="-0.5px" fill="#000000">ERTEX</text>
</svg>`;

// Dark Mode Logo (Crisp White ERTEX, High-Luminosity Electric Indigo-Purple & Neon Cyan Wings)
const whiteSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 48" fill="none" width="200" height="48">
  <defs>
    <linearGradient id="vl_grad_dark" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#818CF8" />
      <stop offset="100%" stop-color="#6366F1" />
    </linearGradient>
    <linearGradient id="vr_grad_dark" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#38BDF8" />
      <stop offset="100%" stop-color="#00F0FF" />
    </linearGradient>
  </defs>
  <!-- Left Wing (Electric Indigo / Violet) -->
  <polygon points="2,6 18,17 21,44" fill="url(#vl_grad_dark)" />
  <!-- Right Wing (Luminous Neon Cyan) -->
  <polygon points="25,17 41,6 23,44" fill="url(#vr_grad_dark)" />
  <!-- Wordmark ERTEX (Crisp Pure White) -->
  <text x="39" y="42" font-family="'Inter', 'Montserrat', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif" font-weight="900" font-size="43" letter-spacing="-0.5px" fill="#FFFFFF">ERTEX</text>
</svg>`;

async function main() {
  const publicDir = path.join(__dirname, '..', 'frontend', 'public');
  const logoDir = path.join(__dirname, '..', 'LOGO');

  if (!fs.existsSync(publicDir)) fs.mkdirSync(publicDir, { recursive: true });
  if (!fs.existsSync(logoDir)) fs.mkdirSync(logoDir, { recursive: true });

  fs.writeFileSync(path.join(publicDir, 'logo.svg'), primarySvg);
  fs.writeFileSync(path.join(publicDir, 'logo-white.svg'), whiteSvg);
  fs.writeFileSync(path.join(publicDir, 'vertex-logo-dark.svg'), primarySvg);
  fs.writeFileSync(path.join(publicDir, 'vertex-logo-white.svg'), whiteSvg);
  fs.writeFileSync(path.join(logoDir, 'logo.svg'), primarySvg);
  fs.writeFileSync(path.join(logoDir, 'vertex-logo-dark.svg'), primarySvg);
  fs.writeFileSync(path.join(logoDir, 'vertex-logo-white.svg'), whiteSvg);

  console.log('Synchronized tight-kerning duo-tone VERTEX SVGs generated successfully.');
}

main();

