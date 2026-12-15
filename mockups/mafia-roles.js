/* Карти ролей «Мафії» у стилі нуар — власні SVG-ілюстрації (кремовий папір, подвійна рамка, чорний банер, силует у плямі світла).
 * MafiaCards.svg(role) → рядок <svg>. Ролі: citizen, mafia, don, sheriff, doctor, lover, maniac. */
(function () {
  'use strict';
  const INFO = {
    citizen: { name: 'МИРНИЙ', team: 'МІСТО', acc: '#8a7a5c' },
    mafia: { name: 'МАФІЯ', team: 'МАФІЯ', acc: '#b3241a' },
    don: { name: 'ДОН', team: 'МАФІЯ', acc: '#b3241a' },
    sheriff: { name: 'КОМІСАР', team: 'МІСТО', acc: '#c9a13b' },
    doctor: { name: 'ЛІКАР', team: 'МІСТО', acc: '#b3241a' },
    lover: { name: 'КОХАНКА', team: 'МІСТО', acc: '#c2185b' },
    maniac: { name: 'МАНІЯК', team: 'САМ ЗА СЕБЕ', acc: '#7d8a99' },
  };
  const K = '#141110';   // чорнило силуетів
  // плечі й голова; c — колір піджака
  const body = (c = K) => `<path d="M30 250 C34 196 70 178 125 178 C180 178 216 196 220 250 Z" fill="${c}"/>
    <path d="M104 172 h42 v18 h-42 z" fill="${K}"/><ellipse cx="125" cy="140" rx="32" ry="38" fill="${K}"/>`;
  const fedora = (band = '#3b2a1a') => `<ellipse cx="125" cy="108" rx="62" ry="12" fill="${K}"/>
    <path d="M90 108 C88 74 100 62 125 62 C150 62 162 74 160 108 Z" fill="${K}"/><path d="M110 66 q15 10 30 0" stroke="#2a2420" stroke-width="3" fill="none"/>
    <rect x="90" y="96" width="70" height="9" fill="${band}"/>`;
  const shirtTie = (tie) => `<path d="M108 180 L125 214 L142 180 Z" fill="#e9dfc8"/><path d="M121 186 L125 236 L129 186 Z" fill="${tie}"/><path d="M119 182 h12 l-2 7 h-8 z" fill="${tie}"/>`;
  const ART = {
    citizen: () => `${body('#2a2420')}<path d="M108 180 L125 206 L142 180 Z" fill="#cfc3a8"/>
      <ellipse cx="122" cy="108" rx="40" ry="10" fill="${K}"/><path d="M88 110 C86 84 104 76 128 78 C150 80 162 92 160 108 Z" fill="${K}"/><path d="M84 112 q40 -8 72 -2" stroke="#3a322a" stroke-width="4" fill="none"/>
      <g transform="rotate(-8 120 222)"><rect x="70" y="200" width="110" height="46" fill="#e9dfc8" stroke="#9a8b6c"/><rect x="78" y="207" width="56" height="7" fill="#3a322a"/>
      <g stroke="#9a8b6c" stroke-width="2"><path d="M78 221h40M78 228h40M78 235h40M126 221h46M126 228h46M126 235h46"/></g></g>`,
    mafia: () => `${body()}${shirtTie('#b3241a')}${fedora()}
      <g transform="rotate(-18 125 222)"><rect x="40" y="214" width="170" height="11" rx="2" fill="#2b2b2b"/><rect x="40" y="217" width="170" height="3" fill="#5a5a5a"/>
      <circle cx="122" cy="234" r="17" fill="#2b2b2b" stroke="#5a5a5a" stroke-width="2"/><path d="M196 214 l26 -6 l4 20 l-30 6 z" fill="#5a3a22"/><rect x="150" y="225" width="9" height="20" rx="2" fill="#5a3a22"/></g>`,
    don: () => `${body()}${shirtTie('#e9dfc8')}<path d="M117 186 q8 -8 16 0 q-8 8 -16 0z" fill="#141110"/>${fedora('#b3241a')}
      <path d="M160 206 c-10 -6 -16 4 -10 10 c-10 2 -6 16 4 12 c2 10 16 8 14 -2 c10 0 10 -14 0 -14 c2 -10 -10 -12 -12 -6z" fill="#b3241a"/><path d="M158 222 l-8 22" stroke="#2e5a2a" stroke-width="3"/>
      <rect x="140" y="156" width="40" height="7" rx="3" fill="#6b4a2a" transform="rotate(12 140 156)"/><circle cx="182" cy="166" r="3" fill="#ff8a3a"/>
      <path d="M186 160 c8 -10 -4 -16 4 -26 c6 -8 -2 -14 4 -20" stroke="#bdb3a0" stroke-width="3" fill="none" opacity=".6"/>`,
    sheriff: () => `<path d="M30 250 C34 196 70 176 125 176 C180 176 216 196 220 250 Z" fill="#3a2f24"/>
      <path d="M86 184 L125 238 L106 250 L70 196 Z M164 184 L125 238 L144 250 L180 196 Z" fill="#4b3d2e"/>
      <path d="M104 172 h42 v18 h-42 z" fill="${K}"/><ellipse cx="125" cy="140" rx="32" ry="38" fill="${K}"/>${fedora('#4b3d2e')}
      <path d="M168 200 l5 11 l12 1 l-9 8 l3 12 l-11 -6 l-11 6 l3 -12 l-9 -8 l12 -1 z" fill="#c9a13b" stroke="#8a6a1a"/>
      <circle cx="70" cy="214" r="17" fill="rgba(200,220,255,.18)" stroke="#bdb3a0" stroke-width="5"/><path d="M58 228 l-18 22" stroke="#5a3a22" stroke-width="8" stroke-linecap="round"/>`,
    doctor: () => `<path d="M30 250 C34 196 70 178 125 178 C180 178 216 196 220 250 Z" fill="#e9e3d6"/>
      <path d="M100 180 L125 230 L150 180" fill="none" stroke="#bdb3a0" stroke-width="4"/><path d="M104 172 h42 v18 h-42 z" fill="${K}"/>
      <ellipse cx="125" cy="140" rx="32" ry="38" fill="${K}"/><path d="M93 128 C92 100 104 96 125 96 C146 96 158 100 157 128 C150 112 100 112 93 128 Z" fill="${K}"/>
      <path d="M96 118 q29 -14 58 0" stroke="#bdb3a0" stroke-width="3" fill="none"/><circle cx="125" cy="108" r="11" fill="#d8d2c4" stroke="#8a8270" stroke-width="2"/><circle cx="125" cy="108" r="4" fill="#8a8270"/>
      <path d="M88 196 q-6 34 22 40" stroke="#3a3a3a" stroke-width="4" fill="none"/><circle cx="112" cy="238" r="6" fill="#8a8a8a"/>
      <rect x="150" y="206" width="52" height="40" rx="5" fill="#3a1f16"/><path d="M166 206 v-8 h20 v8" stroke="#3a1f16" stroke-width="5" fill="none"/>
      <path d="M170 218 h12 v-6 h0 M176 212 v18 M168 221 h16" stroke="#e9e3d6" stroke-width="5"/>`,
    lover: () => `<path d="M36 250 C40 200 74 182 125 182 C176 182 210 200 214 250 Z" fill="${K}"/>
      <path d="M78 150 C70 112 86 80 125 80 C164 80 180 112 172 150 C168 174 150 182 125 182 C100 182 82 174 78 150 Z" fill="${K}"/>
      <ellipse cx="125" cy="142" rx="27" ry="34" fill="#2a2320"/><path d="M114 160 q11 6 22 0 q-11 8 -22 0z" fill="#d81b60"/>
      <ellipse cx="112" cy="82" rx="58" ry="11" fill="${K}" transform="rotate(-12 112 82)"/><path d="M88 84 C90 62 108 56 126 58 C142 60 150 68 150 78 Z" fill="${K}"/>
      <path d="M78 92 C96 104 130 106 160 92 L156 134 C128 144 102 142 82 130 Z" fill="rgba(20,17,16,.55)"/><circle cx="146" cy="70" r="7" fill="#c2185b"/>
      <g fill="#efe7d6">${[0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<circle cx="${95 + i * 7.5}" cy="${196 + Math.sin(i / 8 * Math.PI) * 12}" r="3.5"/>`).join('')}</g>`,
    maniac: () => `<path d="M30 250 C34 196 70 176 125 176 C180 176 216 196 220 250 Z" fill="#1d1d22"/>
      <path d="M72 186 C70 120 88 76 125 76 C162 76 180 120 178 186 C160 176 90 176 72 186 Z" fill="#1d1d22"/>
      <path d="M98 118 C98 100 110 94 125 94 C140 94 152 100 152 118 C152 150 140 170 125 170 C110 170 98 150 98 118 Z" fill="#e8e4da"/>
      <path d="M106 124 q8 -8 16 0 q-8 6 -16 0z M128 124 q8 -8 16 0 q-8 6 -16 0z" fill="#141110"/><path d="M114 152 q11 4 22 0" stroke="#141110" stroke-width="2.5" fill="none"/>
      <path d="M122 104 v8 M118 136 l4 6 l4 -6" stroke="#b9b3a6" stroke-width="2" fill="none"/>
      <path d="M176 248 l4 -44 l9 0 l3 44 z" fill="#3a3a3a"/><path d="M180 204 L184 150 L190 204 Z" fill="#cfd6de" stroke="#8a929c"/>`,
  };
  function svg(role) {
    const r = INFO[role] || INFO.citizen, art = (ART[role] || ART.citizen)();
    const id = 'mc' + role;
    return `<svg viewBox="0 0 250 350" xmlns="http://www.w3.org/2000/svg" class="mcard">
      <defs><radialGradient id="${id}" cx="50%" cy="38%" r="65%"><stop offset="0" stop-color="#d9c9a4"/><stop offset=".55" stop-color="#8f7b58"/><stop offset="1" stop-color="#2e251a"/></radialGradient>
        <clipPath id="${id}c"><rect x="22" y="52" width="206" height="226"/></clipPath></defs>
      <rect width="250" height="350" rx="14" fill="#efe3c8"/>
      <rect x="8" y="8" width="234" height="334" rx="9" fill="none" stroke="#1d160d" stroke-width="2.5"/>
      <rect x="14" y="14" width="222" height="322" rx="6" fill="none" stroke="${r.acc}" stroke-width="1.2"/>
      <rect x="22" y="52" width="206" height="226" fill="url(#${id})"/>
      <g clip-path="url(#${id}c)" transform="translate(0 28)">${art}</g>
      <rect x="22" y="52" width="206" height="226" fill="none" stroke="#1d160d" stroke-width="2"/>
      <rect x="22" y="20" width="206" height="28" fill="#1d160d"/>
      <text x="125" y="41" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-weight="700" font-size="19" letter-spacing="5" fill="#e3c27a">${r.name}</text>
      <path d="M40 296 h170" stroke="#1d160d" stroke-width="1"/><path d="M118 296 l7 -6 l7 6 l-7 6 z" fill="${r.acc}"/>
      <text x="125" y="322" text-anchor="middle" font-family="'Courier New', monospace" font-weight="700" font-size="13" letter-spacing="3" fill="#1d160d">${r.team}</text>
      ${[[22, 296], [228, 296]].map(([x, y]) => `<path d="M${x} ${y} l6 -6 l6 6 l-6 6 z" transform="translate(${x < 125 ? 0 : -12} 0)" fill="#1d160d"/>`).join('')}
    </svg>`;
  }
  window.MafiaCards = { svg, INFO, ROLES: Object.keys(INFO) };
})();
