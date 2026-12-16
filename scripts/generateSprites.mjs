import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const OUT_ISO = path.resolve('public/sprites/iso');
const OUT_UNITS = path.resolve('public/sprites/iso/units');

const INK = '#0a0d13';

function svgWrap(w, h, body) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`;
}

/**
 * 1. floor_obsidian.png (128x64) — exact 2:1 diamond tile
 */
function buildFloorObsidianSvg() {
  return svgWrap(
    128,
    64,
    `
    <defs>
      <linearGradient id="flGrad" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#353f4e"/>
        <stop offset="50%" stop-color="#29313d"/>
        <stop offset="100%" stop-color="#1e242e"/>
      </linearGradient>
      <linearGradient id="flInner" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#3e495a" stop-opacity="0.55"/>
        <stop offset="100%" stop-color="#181e27" stop-opacity="0.45"/>
      </linearGradient>
    </defs>
    <!-- Outer exact 2:1 diamond -->
    <polygon points="64,0 128,32 64,64 0,32" fill="url(#flGrad)"/>
    <!-- Subtle inner beveled slab -->
    <polygon points="64,4 120,32 64,60 8,32" fill="url(#flInner)" stroke="#121720" stroke-width="1.3"/>
    <!-- Highlight top-left bevel edge -->
    <polyline points="8,32 64,4 120,32" fill="none" stroke="#536175" stroke-width="1" stroke-opacity="0.45"/>
    <!-- Subtle carved cracks & stone wear -->
    <path d="M 42,24 L 54,28 L 59,24 M 76,38 L 87,35 L 92,39 M 50,43 L 61,46"
          fill="none" stroke="#141922" stroke-width="1.2" stroke-linecap="round" opacity="0.7"/>
    <path d="M 43,25 L 54,29" fill="none" stroke="#4c596c" stroke-width="0.7" opacity="0.45"/>
    <!-- Tiny weathered chips -->
    <polygon points="34,33 38,31 40,34 36,35" fill="#171d26" opacity="0.55"/>
    <polygon points="88,28 92,27 93,30 89,30" fill="#171d26" opacity="0.45"/>
    <!-- Subtle antique brass corner rivets -->
    <circle cx="64" cy="7.5" r="1.4" fill="#8b7346" opacity="0.7"/>
    <circle cx="64" cy="56.5" r="1.4" fill="#6b5632" opacity="0.7"/>
    <!-- Crisp outer mortar line -->
    <polygon points="64,0.6 127.4,32 64,63.4 0.6,32" fill="none" stroke="#0d1118" stroke-width="1.2"/>
  `
  );
}

/**
 * 2. wall_back.png (128x160) — tall gothic obsidian & brass isometric wall block
 * Bottom diamond base: (64,96) -> (128,128) -> (64,160) -> (0,128)
 * Wall extrusion height: 90px -> Top diamond: (64,6) -> (128,38) -> (64,70) -> (0,38)
 */
function buildWallBackSvg() {
  return svgWrap(
    128,
    160,
    `
    <defs>
      <linearGradient id="wbTop" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#3a4352"/>
        <stop offset="100%" stop-color="#222833"/>
      </linearGradient>
      <linearGradient id="wbLeft" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#303846"/>
        <stop offset="65%" stop-color="#222833"/>
        <stop offset="100%" stop-color="#171b24"/>
      </linearGradient>
      <linearGradient id="wbRight" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#222833"/>
        <stop offset="70%" stop-color="#171c25"/>
        <stop offset="100%" stop-color="#10141b"/>
      </linearGradient>
      <linearGradient id="brassV" x1="0%" y1="0%" x2="100%" y2="0%">
        <stop offset="0%" stop-color="#695531"/>
        <stop offset="45%" stop-color="#b5985a"/>
        <stop offset="100%" stop-color="#5c4928"/>
      </linearGradient>
    </defs>

    <!-- Left vertical wall face (SW-facing) -->
    <polygon points="0,38 64,70 64,160 0,128" fill="url(#wbLeft)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <!-- Right vertical wall face (SE-facing) -->
    <polygon points="64,70 128,38 128,128 64,160" fill="url(#wbRight)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>

    <!-- Gothic recessed stone panels on left face -->
    <polygon points="12,52 52,72 52,142 12,122" fill="#1a202a" stroke="#0d1117" stroke-width="1.5"/>
    <polygon points="15,56 49,73 49,138 15,121" fill="none" stroke="#8f7645" stroke-width="1.3" opacity="0.8"/>
    <!-- Stone brick courses left -->
    <line x1="15" y1="78" x2="49" y2="95" stroke="#11161e" stroke-width="1.2"/>
    <line x1="15" y1="100" x2="49" y2="117" stroke="#11161e" stroke-width="1.2"/>
    <line x1="32" y1="65" x2="32" y2="86" stroke="#11161e" stroke-width="1.1"/>

    <!-- Gothic recessed stone panels on right face -->
    <polygon points="76,72 116,52 116,122 76,142" fill="#131821" stroke="#0b0e14" stroke-width="1.5"/>
    <polygon points="79,73 113,56 113,121 79,138" fill="none" stroke="#705b33" stroke-width="1.3" opacity="0.8"/>
    <line x1="79" y1="95" x2="113" y2="78" stroke="#0c1017" stroke-width="1.2"/>
    <line x1="79" y1="117" x2="113" y2="100" stroke="#0c1017" stroke-width="1.2"/>

    <!-- Central antique brass bulkhead corner pillar -->
    <polygon points="58,67 64,70 64,160 58,157" fill="url(#brassV)" stroke="${INK}" stroke-width="1.4"/>
    <polygon points="64,70 70,67 70,157 64,160" fill="#6f5a33" stroke="${INK}" stroke-width="1.4"/>
    <!-- Base stone plinth -->
    <polygon points="0,118 64,150 64,160 0,128" fill="#191f29" stroke="${INK}" stroke-width="1.4"/>
    <polygon points="64,150 128,118 128,128 64,160" fill="#11161f" stroke="${INK}" stroke-width="1.4"/>

    <!-- Top flat beveled obsidian cap -->
    <polygon points="64,6 128,38 64,70 0,38" fill="url(#wbTop)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <!-- Brass trim band around top rim -->
    <polygon points="64,10 120,38 64,66 8,38" fill="none" stroke="#b09255" stroke-width="2.4" stroke-linejoin="round"/>
    <polygon points="64,14 112,38 64,62 16,38" fill="#1d232e" stroke="#5b4928" stroke-width="1.2"/>
    <!-- Specular catchlight along front-top corner -->
    <polyline points="4,38 64,68 124,38" fill="none" stroke="#d5b878" stroke-width="1.1" opacity="0.65"/>
  `
  );
}

/**
 * 3. wall_cutaway.png (128x96) — low ~30% foreground cutaway wall so units stay 100% visible
 * Bottom diamond base: (64,32) -> (128,64) -> (64,96) -> (0,64)
 * Height: 26px -> Top diamond: (64,6) -> (128,38) -> (64,70) -> (0,38)
 */
function buildWallCutawaySvg() {
  return svgWrap(
    128,
    96,
    `
    <defs>
      <linearGradient id="wcTop" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#313947"/>
        <stop offset="100%" stop-color="#191f28"/>
      </linearGradient>
      <linearGradient id="wcLeft" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#2b3341"/>
        <stop offset="100%" stop-color="#171c25"/>
      </linearGradient>
      <linearGradient id="wcRight" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#1f2530"/>
        <stop offset="100%" stop-color="#11151d"/>
      </linearGradient>
    </defs>

    <!-- Left low cutaway face -->
    <polygon points="0,38 64,70 64,96 0,64" fill="url(#wcLeft)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <!-- Right low cutaway face -->
    <polygon points="64,70 128,38 128,64 64,96" fill="url(#wcRight)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <!-- Subtle masonry seam -->
    <line x1="32" y1="54" x2="32" y2="80" stroke="#10141c" stroke-width="1.4"/>
    <line x1="96" y1="54" x2="96" y2="80" stroke="#0d1118" stroke-width="1.4"/>
    <!-- Brass corner notch -->
    <polygon points="60,68 64,70 64,96 60,94" fill="#8f7545" stroke="${INK}" stroke-width="1.2"/>
    <polygon points="64,70 68,68 68,94 64,96" fill="#63502d" stroke="${INK}" stroke-width="1.2"/>

    <!-- Flat beveled cutaway top -->
    <polygon points="64,6 128,38 64,70 0,38" fill="url(#wcTop)" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <!-- Crisp double antique brass cutaway rim -->
    <polygon points="64,10 120,38 64,66 8,38" fill="none" stroke="#ab8d51" stroke-width="2.2" stroke-linejoin="round"/>
    <polygon points="64,14 112,38 64,62 16,38" fill="#151a23" stroke="#4f4024" stroke-width="1.1"/>
  `
  );
}

/**
 * 4. cover_barricade.png (128x96) — waist-high carved stone tactical cover barricade block
 * Centered inside base diamond (64,32)-(128,64)-(64,96)-(0,64)
 */
function buildCoverBarricadeSvg() {
  return svgWrap(
    128,
    96,
    `
    <defs>
      <linearGradient id="cbTop" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#4e5869"/>
        <stop offset="100%" stop-color="#313946"/>
      </linearGradient>
      <linearGradient id="cbLeft" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#3f4857"/>
        <stop offset="100%" stop-color="#242b36"/>
      </linearGradient>
      <linearGradient id="cbRight" x1="0%" y1="0%" x2="0%" y2="100%">
        <stop offset="0%" stop-color="#2d3440"/>
        <stop offset="100%" stop-color="#191e27"/>
      </linearGradient>
    </defs>

    <!-- Soft grounded contact shadow inside tile -->
    <polygon points="64,38 114,63 64,88 14,63" fill="#06080d" opacity="0.55"/>

    <!-- Chunky carved waist-high tactical stone barricade -->
    <!-- Left front face -->
    <polygon points="20,44 64,66 64,87 20,65" fill="url(#cbLeft)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <!-- Right front face -->
    <polygon points="64,66 108,44 108,65 64,87" fill="url(#cbRight)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <!-- Top beveled stone cap -->
    <polygon points="64,22 108,44 64,66 20,44" fill="url(#cbTop)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>

    <!-- Recessed tactical bevel on top -->
    <polygon points="64,27 98,44 64,61 30,44" fill="#3a4352" stroke="#1e242e" stroke-width="1.3"/>
    <!-- Center vertical block division & battle chips -->
    <line x1="42" y1="33" x2="86" y2="55" stroke="#171c25" stroke-width="1.8"/>
    <line x1="42" y1="55" x2="42" y2="76" stroke="#161b24" stroke-width="1.8"/>
    <line x1="86" y1="55" x2="86" y2="76" stroke="#11151d" stroke-width="1.8"/>
    <!-- Battle-chipped cracks -->
    <path d="M 52,41 L 58,44 L 55,48 M 74,40 L 79,43 M 30,54 L 36,59 L 33,63"
          fill="none" stroke="${INK}" stroke-width="1.6" stroke-linecap="round"/>
    <!-- Iron reinforcing corner brackets -->
    <polygon points="60,64 64,66 64,87 60,85" fill="#7c6841" stroke="${INK}" stroke-width="1.2"/>
    <polygon points="64,66 68,64 68,85 64,87" fill="#57472b" stroke="${INK}" stroke-width="1.2"/>
    <!-- Specular top rim -->
    <polyline points="22,44 64,24 106,44" fill="none" stroke="#79869b" stroke-width="1.2" opacity="0.65"/>
  `
  );
}

/**
 * 5. brazier_torch.png (64x96) — gothic brass wall sconce brazier with glowing warm flame
 */
function buildBrazierTorchSvg() {
  return svgWrap(
    64,
    96,
    `
    <defs>
      <radialGradient id="fireGlow" cx="50%" cy="45%" r="50%">
        <stop offset="0%" stop-color="#fff7cc" stop-opacity="1"/>
        <stop offset="35%" stop-color="#fb923c" stop-opacity="0.9"/>
        <stop offset="70%" stop-color="#ea580c" stop-opacity="0.35"/>
        <stop offset="100%" stop-color="#ea580c" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="brBowl" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#c2a15e"/>
        <stop offset="50%" stop-color="#876c3a"/>
        <stop offset="100%" stop-color="#47371c"/>
      </linearGradient>
    </defs>

    <!-- Warm halo -->
    <circle cx="32" cy="36" r="28" fill="url(#fireGlow)"/>

    <!-- Wall iron mounting bracket -->
    <path d="M 27,66 L 37,66 L 35,88 L 32,92 L 29,88 Z" fill="#4f4024" stroke="${INK}" stroke-width="2" stroke-linejoin="round"/>
    <ellipse cx="32" cy="70" rx="9" ry="5" fill="#6b5630" stroke="${INK}" stroke-width="1.8"/>

    <!-- Ornate fluted brass brazier bowl -->
    <path d="M 14,50 Q 17,68 32,71 Q 47,68 50,50 Z" fill="url(#brBowl)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <ellipse cx="32" cy="50" rx="18" ry="7" fill="#3a2c16" stroke="${INK}" stroke-width="2"/>
    <ellipse cx="32" cy="50" rx="14" ry="4.5" fill="#7c2d12"/>

    <!-- Glowing ember bed -->
    <ellipse cx="32" cy="49" rx="11" ry="3.5" fill="#f97316"/>

    <!-- Layered stylized 2D inked fire flame -->
    <path d="M 21,49 C 19,37 25,31 27,24 C 29,30 31,15 33,10 C 37,19 39,27 42,24 C 45,32 45,42 43,49 Z"
          fill="#ea580c" stroke="${INK}" stroke-width="1.8" stroke-linejoin="round"/>
    <path d="M 24,49 C 24,39 28,33 32,19 C 36,30 40,36 40,49 Z" fill="#fb923c"/>
    <path d="M 27,49 C 27,41 30,36 32,27 C 35,36 37,42 37,49 Z" fill="#fde047"/>
    <ellipse cx="32" cy="46" rx="5" ry="4" fill="#fffbeb"/>
  `
  );
}

/**
 * 6. door_closed.png (128x160) — brass-framed obsidian blast bulkhead doorway
 */
function buildDoorClosedSvg() {
  return svgWrap(
    128,
    160,
    `
    <defs>
      <linearGradient id="drMetal" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#485366"/>
        <stop offset="50%" stop-color="#2c3442"/>
        <stop offset="100%" stop-color="#191e27"/>
      </linearGradient>
    </defs>
    <!-- Blast door slab spanning diagonally across isometric doorway -->
    <polygon points="18,48 64,71 64,154 18,131" fill="url(#drMetal)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <polygon points="64,71 110,48 110,131 64,154" fill="#202632" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
    <!-- Top brass bulkhead lintel -->
    <polygon points="64,25 110,48 64,71 18,48" fill="#3a4352" stroke="${INK}" stroke-width="2"/>
    <polygon points="64,29 102,48 64,67 26,48" fill="none" stroke="#c0a05b" stroke-width="2.2"/>
    <!-- Brass door frame ribs -->
    <polygon points="24,57 58,74 58,144 24,127" fill="#1b212b" stroke="#9e8249" stroke-width="2"/>
    <polygon points="70,74 104,57 104,127 70,144" fill="#151a23" stroke="#7d6638" stroke-width="2"/>
    <!-- Glowing amber/cyan blast lock core -->
    <polygon points="59,100 64,103 69,100 69,115 64,118 59,115" fill="#f59e0b" stroke="${INK}" stroke-width="1.5"/>
    <circle cx="64" cy="109" r="3" fill="#fef3c7"/>
  `
  );
}

/**
 * Standing 2D inked isometric character sprites (192x192).
 * Heroic tactical proportions matching tactical_mockup_isometric_2d.jpg (Shadowrun / Banner Saga style).
 * Boots centered at x=96, y=165 (anchor 0.5, 0.86).
 * Generates BOTH front-right (`fr`) and back-right (`br`) poses!
 */
function buildCharacterSvg(code, pose) {
  const isBack = pose === 'br';

  if (code === 'sentinel_blade') {
    // Brother Wojtas — bald bearded heavy techno-fantasy paladin wielding HUGE glowing cyan Aura Miecza greatsword angled up-right!
    return svgWrap(
      192,
      192,
      `
      <defs>
        <linearGradient id="steel" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#7c8ea6"/>
          <stop offset="45%" stop-color="#3b495e"/>
          <stop offset="100%" stop-color="#1b2433"/>
        </linearGradient>
        <linearGradient id="steelDark" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#475569"/>
          <stop offset="100%" stop-color="#141b27"/>
        </linearGradient>
        <linearGradient id="brass" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#e4c67a"/>
          <stop offset="50%" stop-color="#a28342"/>
          <stop offset="100%" stop-color="#58431e"/>
        </linearGradient>
        <linearGradient id="swordGlow" x1="0%" y1="100%" x2="100%" y2="0%">
          <stop offset="0%" stop-color="#0284c7"/>
          <stop offset="45%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#e0f2fe"/>
        </linearGradient>
        <radialGradient id="bladeHalo" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#38bdf8" stop-opacity="0.6"/>
          <stop offset="60%" stop-color="#0ea5e9" stop-opacity="0.18"/>
          <stop offset="100%" stop-color="#0ea5e9" stop-opacity="0"/>
        </radialGradient>
      </defs>

      <!-- Glowing cyan aura around greatsword (upper-right) -->
      <ellipse cx="144" cy="64" rx="44" ry="48" fill="url(#bladeHalo)"/>

      <!-- Back leg (right leg planted back-right) -->
      <path d="M 102,114 L 114,138 L 119,158 L 128,162 L 128,167 L 107,166 L 106,143 L 96,118 Z"
            fill="url(#steelDark)" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <!-- Front leg (left leg braced forward) -->
      <path d="M 80,114 L 74,139 L 69,161 L 85,167 L 89,161 L 86,141 L 92,118 Z"
            fill="url(#steel)" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <!-- Armored knee greaves with brass trim -->
      <polygon points="73,133 87,135 85,144 71,142" fill="url(#brass)" stroke="${INK}" stroke-width="2"/>
      <polygon points="105,134 118,133 119,142 106,143" fill="url(#brass)" stroke="${INK}" stroke-width="2"/>
      <!-- Crimson knightly battle tabard -->
      <path d="M 85,109 L 107,109 L 104,145 L 95,153 L 86,144 Z" fill="#881b21" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round"/>
      <path d="M 91,112 L 100,112 L 98,144 L 93,144 Z" fill="#b91c1c" opacity="0.65"/>

      <!-- Heroic tapered heavy power-armor chest -->
      <path d="M 73,67 L 117,67 L 111,111 L 80,111 Z" fill="url(#steel)" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
      <!-- Sculpted chest cuirass & brass belt -->
      <path d="M 80,73 L 110,73 L 105,98 L 95,103 L 85,98 Z" fill="#222d3d" stroke="url(#brass)" stroke-width="2.2"/>
      <circle cx="95" cy="86" r="4" fill="#38bdf8" stroke="${INK}" stroke-width="1.4"/>
      <rect x="79" y="104" width="33" height="8" rx="1.5" fill="url(#brass)" stroke="${INK}" stroke-width="2"/>
      <rect x="92" y="103" width="8" height="10" rx="1" fill="#d4b36a" stroke="${INK}" stroke-width="1.6"/>

      <!-- Massive arched steel-and-brass shoulder pauldrons -->
      <path d="M 59,74 C 58,58 72,54 83,61 L 80,85 C 68,87 60,82 59,74 Z" fill="url(#steel)" stroke="${INK}" stroke-width="2.8"/>
      <path d="M 63,72 C 64,62 73,59 80,63" fill="none" stroke="#e4c67a" stroke-width="2.6"/>
      <path d="M 107,61 C 118,54 131,58 130,74 C 129,82 121,87 109,85 Z" fill="url(#steelDark)" stroke="${INK}" stroke-width="2.8"/>
      <path d="M 110,63 C 117,59 125,62 126,72" fill="none" stroke="#b59452" stroke-width="2.6"/>

      <!-- Gorget collar -->
      <path d="M 82,61 Q 95,69 108,61 L 106,68 Q 95,75 84,68 Z" fill="url(#brass)" stroke="${INK}" stroke-width="2"/>

      <!-- Head: Bald badass bearded paladin (Brother Wojtas!) -->
      ${
        isBack
          ? `
        <ellipse cx="95" cy="48" rx="11" ry="13" fill="#d4a373" stroke="${INK}" stroke-width="2.6"/>
        <path d="M 85,51 Q 95,58 105,51 L 103,60 Q 95,64 87,60 Z" fill="#18181b" stroke="${INK}" stroke-width="1.8"/>
        <!-- Heavy power-pack on back -->
        <rect x="80" y="69" width="30" height="31" rx="3" fill="#1e293b" stroke="${INK}" stroke-width="2.6"/>
        <rect x="86" y="75" width="18" height="9" rx="1.5" fill="#38bdf8" stroke="${INK}" stroke-width="1.5"/>
        <circle cx="88" cy="93" r="2.6" fill="#c7a55b"/>
        <circle cx="102" cy="93" r="2.6" fill="#c7a55b"/>
      `
          : `
        <ellipse cx="96" cy="47" rx="11" ry="13" fill="#e4b68c" stroke="${INK}" stroke-width="2.6"/>
        <ellipse cx="92" cy="39" rx="4.5" ry="2.2" fill="#f9dec4" opacity="0.7"/>
        <!-- Determined furrowed brows & eyes facing front-right -->
        <path d="M 92,45 L 98,46 M 101,46 L 105,44" stroke="${INK}" stroke-width="2" stroke-linecap="round"/>
        <circle cx="95" cy="47.5" r="1.3" fill="${INK}"/>
        <circle cx="102.5" cy="47.5" r="1.3" fill="${INK}"/>
        <!-- Crisp short black jawline beard & moustache -->
        <path d="M 86,50 C 87,59 94,63 101,62 C 106,61 107,55 106,50 L 103,52 C 102,56 97,57 92,55 Z" fill="#171717" stroke="${INK}" stroke-width="1.6"/>
        <path d="M 94,52.5 Q 99.5,51 104,53.5" fill="none" stroke="#171717" stroke-width="2.3" stroke-linecap="round"/>
      `
      }

      <!-- Articulated gauntleted arms holding greatsword across torso -->
      <path d="M 67,83 L 77,102 L 99,105 L 101,97 L 83,94 L 77,81 Z" fill="url(#steel)" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M 122,82 L 118,98 L 104,96 L 111,81 Z" fill="url(#steelDark)" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>

      <!-- HUGE GLOWING CYAN AURA MIECZA GREATSWORD angled UP-RIGHT (+38 deg) -->
      <g transform="translate(106,99) rotate(${isBack ? 28 : 38})">
        <!-- Wrapped hilt & brass pommel -->
        <rect x="-3.5" y="4" width="7" height="22" rx="1.5" fill="#292524" stroke="${INK}" stroke-width="2"/>
        <circle cx="0" cy="27" r="4.5" fill="url(#brass)" stroke="${INK}" stroke-width="1.8"/>
        <!-- Ornate gothic brass crossguard -->
        <path d="M -17,0 L 17,0 L 12,6 L -12,6 Z" fill="url(#brass)" stroke="${INK}" stroke-width="2.2" stroke-linejoin="round"/>
        <!-- Long tapered glowing cyan plasma greatsword blade -->
        <path d="M -8,0 L -9,-76 L 0,-96 L 9,-76 L 8,0 Z" fill="url(#swordGlow)" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
        <!-- White-hot inner energy core -->
        <path d="M -2.5,-4 L -3.5,-72 L 0,-86 L 3.5,-72 L 2.5,-4 Z" fill="#f0f9ff" opacity="0.92"/>
        <!-- Energy sparks -->
        <path d="M -10,-26 L -15,-34 M 10,-48 L 16,-58 M -9,-64 L -14,-72" stroke="#bae6fd" stroke-width="1.8" stroke-linecap="round"/>
      </g>
    `
    );
  }

  if (code === 'vanguard_rifle') {
    // Sgt. Kaelen — gothic dark-steel armored rifle trooper, amber trim, combat stance aiming front-right
    return svgWrap(
      192,
      192,
      `
      <defs>
        <linearGradient id="vgArmor" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#586475"/>
          <stop offset="50%" stop-color="#2e3745"/>
          <stop offset="100%" stop-color="#171c25"/>
        </linearGradient>
      </defs>
      <!-- Dynamic combat legs & boots -->
      <path d="M 99,115 L 111,138 L 115,159 L 125,163 L 125,167 L 106,166 L 103,142 L 93,118 Z"
            fill="#1f2632" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M 83,115 L 77,140 L 73,161 L 88,167 L 91,161 L 87,141 L 92,118 Z"
            fill="url(#vgArmor)" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="75" y="135" width="11" height="8" rx="1.5" fill="#d97706" stroke="${INK}" stroke-width="1.8"/>
      <rect x="104" y="135" width="11" height="8" rx="1.5" fill="#b45309" stroke="${INK}" stroke-width="1.8"/>

      <!-- Slim heroic tactical torso -->
      <path d="M 78,69 L 112,69 L 108,116 L 82,116 Z" fill="url(#vgArmor)" stroke="${INK}" stroke-width="2.7" stroke-linejoin="round"/>
      <path d="M 83,76 L 107,76 L 104,99 L 86,99 Z" fill="#1a212b" stroke="#f59e0b" stroke-width="1.8"/>
      <rect x="81" y="107" width="28" height="7" fill="#5c4928" stroke="${INK}" stroke-width="1.8"/>

      <!-- Armored shoulders -->
      <path d="M 67,78 C 67,67 76,64 83,68 L 81,86 C 72,88 67,84 67,78 Z" fill="url(#vgArmor)" stroke="${INK}" stroke-width="2.6"/>
      <path d="M 70,75 Q 75,69 81,73" fill="none" stroke="#f59e0b" stroke-width="2.2"/>
      <path d="M 107,68 C 114,64 123,67 123,78 C 123,84 118,88 109,86 Z" fill="#232b37" stroke="${INK}" stroke-width="2.6"/>

      <!-- Gothic trooper helmet -->
      <path d="M 84,50 C 84,36 106,36 106,50 L 105,63 C 100,67 90,67 85,63 Z" fill="url(#vgArmor)" stroke="${INK}" stroke-width="2.7"/>
      ${
        isBack
          ? `<rect x="83" y="73" width="24" height="29" rx="3" fill="#181e28" stroke="${INK}" stroke-width="2.4"/>
             <line x1="88" y1="80" x2="102" y2="80" stroke="#f59e0b" stroke-width="2.2"/>`
          : `<path d="M 92,48 L 106,49 L 104,55 L 92,54 Z" fill="#f59e0b" stroke="${INK}" stroke-width="1.6"/>
             <line x1="94" y1="51" x2="103" y2="51.5" stroke="#fef3c7" stroke-width="1.3"/>`
      }

      <!-- Arms & Bullpup Assault Rifle -->
      <path d="M 72,84 L 82,99 L 97,98 L 84,84 Z" fill="url(#vgArmor)" stroke="${INK}" stroke-width="2.3"/>
      <g transform="translate(101,92) rotate(${isBack ? -18 : 11})">
        <rect x="-24" y="-5" width="76" height="11" rx="2" fill="#1e2530" stroke="${INK}" stroke-width="2.5"/>
        <rect x="36" y="-2.5" width="24" height="5" rx="1" fill="#374151" stroke="${INK}" stroke-width="2"/>
        <rect x="6" y="6" width="9" height="13" rx="1.5" fill="#11161f" stroke="${INK}" stroke-width="2"/>
        <rect x="-4" y="-10" width="22" height="5" rx="1" fill="#374151" stroke="${INK}" stroke-width="1.8"/>
        <line x1="12" y1="0" x2="36" y2="0" stroke="#f59e0b" stroke-width="2.2"/>
        <circle cx="59" cy="0" r="2.2" fill="#fbbf24"/>
      </g>
    `
    );
  }

  if (code === 'apothecary_medic') {
    // Medic Jarek — teal-hooded field medic, med-pack, compact SMG
    return svgWrap(
      192,
      192,
      `
      <defs>
        <linearGradient id="tealCloak" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#1aa89c"/>
          <stop offset="55%" stop-color="#0f6b64"/>
          <stop offset="100%" stop-color="#0d3d3a"/>
        </linearGradient>
      </defs>
      <!-- Medical backpack -->
      <rect x="65" y="68" width="18" height="34" rx="4" fill="#1f2937" stroke="${INK}" stroke-width="2.5"/>
      <rect x="68" y="74" width="11" height="15" rx="2" fill="#2dd4bf" stroke="${INK}" stroke-width="1.6"/>

      <!-- Legs & boots -->
      <path d="M 99,118 L 109,140 L 114,160 L 124,164 L 123,167 L 105,166 L 102,143 L 94,121 Z"
            fill="#1f2732" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M 83,118 L 78,141 L 74,162 L 88,167 L 91,161 L 88,142 L 92,121 Z"
            fill="#2c3745" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>

      <!-- Flowing teal field cloak & armored vest -->
      <path d="M 76,74 L 113,74 L 119,134 L 96,141 L 71,132 Z" fill="url(#tealCloak)" stroke="${INK}" stroke-width="2.7" stroke-linejoin="round"/>
      <rect x="85" y="83" width="20" height="20" rx="3" fill="#112027" stroke="#2dd4bf" stroke-width="1.7"/>
      <path d="M 95,87 L 95,99 M 89,93 L 101,93" stroke="#5eead4" stroke-width="3" stroke-linecap="round"/>

      <!-- Peaked apothecary hood -->
      <path d="M 79,63 C 79,40 93,33 101,37 C 110,42 112,54 110,65 Q 95,72 79,63 Z" fill="url(#tealCloak)" stroke="${INK}" stroke-width="2.7" stroke-linejoin="round"/>
      ${
        isBack
          ? `<path d="M 87,43 Q 96,54 103,64" fill="none" stroke="#08302d" stroke-width="2.2"/>`
          : `<ellipse cx="97" cy="52" rx="9" ry="10" fill="#0d1524" stroke="${INK}" stroke-width="1.8"/>
             <circle cx="95" cy="51" r="2" fill="#5eead4"/>
             <circle cx="102" cy="51" r="2" fill="#5eead4"/>`
      }

      <!-- Compact tactical SMG -->
      <g transform="translate(103,95) rotate(${isBack ? -15 : 13})">
        <rect x="-14" y="-4.5" width="52" height="10" rx="2" fill="#1f2937" stroke="${INK}" stroke-width="2.4"/>
        <rect x="9" y="5.5" width="7.5" height="14" rx="1.5" fill="#111827" stroke="${INK}" stroke-width="1.8"/>
        <rect x="36" y="-2" width="12" height="4.5" fill="#374151" stroke="${INK}" stroke-width="1.8"/>
        <line x1="2" y1="0" x2="27" y2="0" stroke="#2dd4bf" stroke-width="2"/>
      </g>
    `
    );
  }

  if (code === 'recon_rifle') {
    // Pvt. Thorne — sleek dark-armored marksman with long emerald sniper rifle
    return svgWrap(
      192,
      192,
      `
      <defs>
        <linearGradient id="rcSuit" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#485261"/>
          <stop offset="55%" stop-color="#252c36"/>
          <stop offset="100%" stop-color="#13171e"/>
        </linearGradient>
      </defs>
      <!-- Agile marksman legs -->
      <path d="M 99,115 L 111,139 L 116,159 L 125,163 L 124,167 L 107,166 L 103,143 L 94,118 Z"
            fill="#191f28" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <path d="M 84,115 L 77,140 L 74,161 L 88,167 L 91,161 L 87,141 L 92,118 Z"
            fill="url(#rcSuit)" stroke="${INK}" stroke-width="2.5" stroke-linejoin="round"/>
      <rect x="81" y="109" width="28" height="7" rx="1.5" fill="#5c4028" stroke="${INK}" stroke-width="1.8"/>
      <rect x="75" y="125" width="9" height="13" rx="2" fill="#4a3320" stroke="${INK}" stroke-width="1.7"/>

      <!-- Sleek chest rig -->
      <path d="M 79,71 L 111,71 L 108,113 L 82,113 Z" fill="url(#rcSuit)" stroke="${INK}" stroke-width="2.6"/>
      <path d="M 83,73 L 95,111" stroke="#22c55e" stroke-width="1.8" opacity="0.7"/>
      <ellipse cx="76" cy="77" rx="8" ry="9" fill="#2d3542" stroke="${INK}" stroke-width="2.4"/>
      <ellipse cx="114" cy="77" rx="8" ry="9" fill="#232a35" stroke="${INK}" stroke-width="2.4"/>

      <!-- Recon helmet with glowing emerald optic -->
      <path d="M 85,50 C 85,37 105,37 105,50 L 104,63 C 100,67 90,67 86,63 Z" fill="url(#rcSuit)" stroke="${INK}" stroke-width="2.6"/>
      ${
        isBack
          ? `<rect x="84" y="75" width="22" height="25" rx="3" fill="#181d25" stroke="${INK}" stroke-width="2.2"/>
             <circle cx="95" cy="84" r="2.8" fill="#22c55e"/>`
          : `<rect x="92" y="48" width="14" height="6.5" rx="2" fill="#0f172a" stroke="${INK}" stroke-width="1.5"/>
             <circle cx="102" cy="51.2" r="3.1" fill="#22c55e" stroke="#052e16" stroke-width="1.1"/>
             <circle cx="102.8" cy="50.4" r="1.1" fill="#bbf7d0"/>`
      }

      <!-- Long rail sniper rifle with emerald scope -->
      <g transform="translate(103,89) rotate(${isBack ? -16 : 7})">
        <rect x="-28" y="-3.8" width="98" height="8.5" rx="2" fill="#1e242e" stroke="${INK}" stroke-width="2.4"/>
        <rect x="46" y="-2.2" width="32" height="4.2" fill="#374151" stroke="${INK}" stroke-width="1.8"/>
        <rect x="-2" y="-11" width="30" height="6.5" rx="2" fill="#111827" stroke="${INK}" stroke-width="1.8"/>
        <circle cx="27" cy="-7.8" r="3" fill="#22c55e"/>
        <circle cx="28" cy="-8.5" r="1" fill="#dcfce7"/>
        <line x1="8" y1="0.4" x2="44" y2="0.4" stroke="#22c55e" stroke-width="1.8"/>
      </g>
    `
    );
  }

  if (code === 'corrupted_trooper') {
    // Void Trooper — crimson spiked iron hostile trooper
    return svgWrap(
      192,
      192,
      `
      <defs>
        <linearGradient id="crIron" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#a61e22"/>
          <stop offset="55%" stop-color="#5e1218"/>
          <stop offset="100%" stop-color="#27080c"/>
        </linearGradient>
      </defs>
      <!-- Armored spiked legs -->
      <path d="M 100,115 L 111,139 L 116,159 L 126,163 L 125,167 L 106,166 L 103,142 L 94,118 Z"
            fill="#430a0f" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M 82,115 L 76,140 L 72,161 L 87,167 L 91,161 L 87,141 L 92,118 Z"
            fill="url(#crIron)" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      <path d="M 87,111 L 105,111 L 102,143 L 96,150 L 90,141 Z" fill="#7f1d1d" stroke="${INK}" stroke-width="2.2"/>

      <!-- Spiked crimson chest plate -->
      <path d="M 76,68 L 114,68 L 109,115 L 81,115 Z" fill="url(#crIron)" stroke="${INK}" stroke-width="2.7"/>
      <path d="M 84,76 L 106,76 L 102,100 L 88,100 Z" fill="#32070b" stroke="#dc2626" stroke-width="1.6"/>

      <!-- Spiked crimson pauldrons -->
      <path d="M 61,76 L 67,60 L 82,65 L 79,86 L 64,85 Z" fill="url(#crIron)" stroke="${INK}" stroke-width="2.6"/>
      <polygon points="62,69 52,58 69,63" fill="#b91c1c" stroke="${INK}" stroke-width="2.2"/>
      <path d="M 108,65 L 123,60 L 129,76 L 126,85 L 111,86 Z" fill="#5c1117" stroke="${INK}" stroke-width="2.6"/>
      <polygon points="128,69 138,58 121,63" fill="#991b1b" stroke="${INK}" stroke-width="2.2"/>

      <!-- Horned iron helmet -->
      <path d="M 85,50 C 85,37 105,37 105,50 L 104,64 L 95,68 L 86,64 Z" fill="url(#crIron)" stroke="${INK}" stroke-width="2.7"/>
      <polygon points="86,43 77,25 92,38" fill="#7f1d1d" stroke="${INK}" stroke-width="2.3"/>
      <polygon points="104,43 113,25 98,38" fill="#7f1d1d" stroke="${INK}" stroke-width="2.3"/>
      ${
        isBack
          ? `<rect x="83" y="73" width="24" height="27" rx="3" fill="#2a0a0e" stroke="${INK}" stroke-width="2.4"/>`
          : `<polygon points="90,49 95,51 90,53" fill="#ff3b3b"/>
             <polygon points="104,49 99,51 104,53" fill="#ff3b3b"/>`
      }

      <!-- Heavy dark-iron crimson rifle -->
      <g transform="translate(101,93) rotate(${isBack ? -16 : 11})">
        <rect x="-24" y="-4.5" width="76" height="11" rx="2" fill="#1c1917" stroke="${INK}" stroke-width="2.5"/>
        <rect x="36" y="-2.5" width="22" height="5" fill="#3f1d1d" stroke="${INK}" stroke-width="2"/>
        <line x1="8" y1="0" x2="36" y2="0" stroke="#ef4444" stroke-width="2.5"/>
      </g>
    `
    );
  }

  if (code === 'iron_reaver') {
    // Crimson Reaver — hulking spiked melee berserker with serrated blade angled up-right
    return svgWrap(
      192,
      192,
      `
      <defs>
        <linearGradient id="rvIron" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#c9184a"/>
          <stop offset="55%" stop-color="#6b1024"/>
          <stop offset="100%" stop-color="#270710"/>
        </linearGradient>
      </defs>
      <!-- Broad berserker legs -->
      <path d="M 101,114 L 114,138 L 120,159 L 131,163 L 130,167 L 109,166 L 105,142 L 95,118 Z"
            fill="#4c0519" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
      <path d="M 79,114 L 72,139 L 67,161 L 84,167 L 88,160 L 85,140 L 92,118 Z"
            fill="url(#rvIron)" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>

      <!-- Hulking hunched chest -->
      <path d="M 70,64 L 120,64 L 114,116 L 76,116 Z" fill="url(#rvIron)" stroke="${INK}" stroke-width="2.9"/>
      <path d="M 80,73 L 110,73 L 105,101 L 85,101 Z" fill="#2d0912" stroke="#f43f5e" stroke-width="1.8"/>

      <!-- Jagged shoulder spikes -->
      <path d="M 54,75 L 62,53 L 82,62 L 77,88 L 57,86 Z" fill="url(#rvIron)" stroke="${INK}" stroke-width="2.8"/>
      <polygon points="57,63 44,46 68,55" fill="#e11d48" stroke="${INK}" stroke-width="2.3"/>
      <path d="M 108,62 L 128,53 L 136,75 L 133,86 L 113,88 Z" fill="#5e0d20" stroke="${INK}" stroke-width="2.8"/>
      <polygon points="133,63 146,46 122,55" fill="#be123c" stroke="${INK}" stroke-width="2.3"/>

      <!-- Horned skull-helm -->
      <path d="M 83,49 C 83,35 107,35 107,49 L 105,64 L 95,68 L 85,64 Z" fill="#3a0a16" stroke="${INK}" stroke-width="2.8"/>
      <polygon points="84,42 71,21 92,37" fill="#9f1239" stroke="${INK}" stroke-width="2.3"/>
      <polygon points="106,42 119,21 98,37" fill="#9f1239" stroke="${INK}" stroke-width="2.3"/>
      ${
        isBack
          ? `<path d="M 82,70 L 108,70 L 104,104 L 86,104 Z" fill="#22050d" stroke="${INK}" stroke-width="2.4"/>`
          : `<circle cx="91" cy="50" r="2.4" fill="#fb7185"/>
             <circle cx="101" cy="50" r="2.4" fill="#fb7185"/>`
      }

      <!-- Wicked serrated obsidian & crimson cleaver angled up-right -->
      <g transform="translate(112,98) rotate(${isBack ? 24 : 34})">
        <rect x="-3.5" y="2" width="7" height="20" rx="1.5" fill="#1c1917" stroke="${INK}" stroke-width="2"/>
        <path d="M -7,0 L -9,-64 L 4,-80 L 15,-56 L 9,-44 L 15,-32 L 9,-20 L 15,-8 L 7,0 Z"
              fill="#27272a" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
        <path d="M 4,-72 L 12,-54 L 7,-44 L 12,-32 L 7,-20 L 12,-8"
              fill="none" stroke="#f43f5e" stroke-width="2.8" stroke-linecap="round"/>
      </g>
    `
    );
  }

  // sector_warden — Elite towering crimson-and-gold Citadel commander with twin autocannon
  return svgWrap(
    192,
    192,
    `
    <defs>
      <linearGradient id="wdCrimson" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#c41e22"/>
        <stop offset="55%" stop-color="#6b0f12"/>
        <stop offset="100%" stop-color="#2b0708"/>
      </linearGradient>
      <linearGradient id="wdGold" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#fde047"/>
        <stop offset="50%" stop-color="#ca8a04"/>
        <stop offset="100%" stop-color="#713f12"/>
      </linearGradient>
    </defs>

    <!-- Dark crimson commander cape -->
    <path d="M 69,70 L 119,70 L 130,152 L 60,154 Z" fill="#450a0a" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>

    <!-- Juggernaut legs -->
    <path d="M 101,113 L 113,138 L 119,159 L 130,163 L 129,167 L 109,166 L 104,142 L 95,117 Z"
          fill="#520b0d" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M 79,113 L 72,139 L 67,161 L 84,167 L 88,160 L 85,140 L 92,117 Z"
          fill="url(#wdCrimson)" stroke="${INK}" stroke-width="2.8" stroke-linejoin="round"/>
    <polygon points="71,132 85,134 83,143 69,141" fill="url(#wdGold)" stroke="${INK}" stroke-width="2"/>
    <polygon points="106,133 119,132 121,141 107,142" fill="url(#wdGold)" stroke="${INK}" stroke-width="2"/>

    <!-- Ornate crimson & gold juggernaut torso -->
    <path d="M 69,62 L 121,62 L 115,116 L 75,116 Z" fill="url(#wdCrimson)" stroke="${INK}" stroke-width="2.9"/>
    <polygon points="80,70 110,70 105,101 85,101" fill="#2c080a" stroke="url(#wdGold)" stroke-width="2.6"/>
    <circle cx="95" cy="86" r="4.5" fill="#ef4444" stroke="url(#wdGold)" stroke-width="1.8"/>

    <!-- Towering gold-trimmed pauldrons -->
    <path d="M 52,72 C 52,53 71,49 82,58 L 78,86 C 64,89 52,83 52,72 Z" fill="url(#wdCrimson)" stroke="${INK}" stroke-width="2.9"/>
    <path d="M 57,70 C 59,58 71,54 79,60" fill="none" stroke="url(#wdGold)" stroke-width="3.2"/>
    <path d="M 108,58 C 119,49 138,53 138,72 C 138,83 126,89 112,86 Z" fill="#6b0f12" stroke="${INK}" stroke-width="2.9"/>
    <path d="M 111,60 C 119,54 131,58 133,70" fill="none" stroke="url(#wdGold)" stroke-width="3.2"/>

    <!-- Crowned horned commander helm -->
    <path d="M 82,46 C 82,31 108,31 108,46 L 106,62 L 95,66 L 84,62 Z" fill="url(#wdCrimson)" stroke="${INK}" stroke-width="2.9"/>
    <polygon points="84,38 74,18 91,33" fill="url(#wdGold)" stroke="${INK}" stroke-width="2.2"/>
    <polygon points="106,38 116,18 99,33" fill="url(#wdGold)" stroke="${INK}" stroke-width="2.2"/>
    <polygon points="91,34 95,18 99,34" fill="url(#wdGold)" stroke="${INK}" stroke-width="2"/>
    ${
      isBack
        ? `<rect x="80" y="69" width="30" height="32" rx="3" fill="#29080a" stroke="url(#wdGold)" stroke-width="2.2"/>`
        : `<polygon points="88,46 94,48 88,50" fill="#fef08a"/>
           <polygon points="104,46 98,48 104,50" fill="#fef08a"/>`
    }

    <!-- Massive twin-barreled autocannon -->
    <g transform="translate(106,96) rotate(${isBack ? -14 : 9})">
      <rect x="-26" y="-8.5" width="64" height="19" rx="3" fill="#1f242d" stroke="${INK}" stroke-width="2.6"/>
      <rect x="36" y="-7.5" width="34" height="6.5" rx="1.5" fill="#374151" stroke="${INK}" stroke-width="2.2"/>
      <rect x="36" y="1.5" width="34" height="6.5" rx="1.5" fill="#374151" stroke="${INK}" stroke-width="2.2"/>
      <rect x="-6" y="-10" width="32" height="4.5" fill="url(#wdGold)" stroke="${INK}" stroke-width="1.6"/>
      <circle cx="70" cy="-4.2" r="2.6" fill="#f97316"/>
      <circle cx="70" cy="4.8" r="2.6" fill="#f97316"/>
    </g>
  `
  );
}

async function renderSvgToPng(svgStr, outPath) {
  await sharp(Buffer.from(svgStr)).png({ compressionLevel: 9 }).toFile(outPath);
  const stat = await fs.stat(outPath);
  return stat.size;
}

async function main() {
  await fs.mkdir(OUT_ISO, { recursive: true });
  await fs.mkdir(OUT_UNITS, { recursive: true });

  const envAssets = [
    ['floor_obsidian.png', buildFloorObsidianSvg()],
    ['wall_back.png', buildWallBackSvg()],
    ['wall_cutaway.png', buildWallCutawaySvg()],
    ['cover_barricade.png', buildCoverBarricadeSvg()],
    ['brazier_torch.png', buildBrazierTorchSvg()],
    ['door_closed.png', buildDoorClosedSvg()],
  ];

  let totalBytes = 0;

  for (const [file, svg] of envAssets) {
    const out = path.join(OUT_ISO, file);
    const sz = await renderSvgToPng(svg, out);
    totalBytes += sz;
    console.log(`Generated ${path.relative(process.cwd(), out)} (${(sz / 1024).toFixed(1)} KB)`);
  }

  const unitCodes = [
    'vanguard_rifle',
    'sentinel_blade',
    'apothecary_medic',
    'recon_rifle',
    'corrupted_trooper',
    'iron_reaver',
    'sector_warden',
  ];

  for (const code of unitCodes) {
    for (const pose of ['fr', 'br']) {
      const file = `${code}_${pose}.png`;
      const out = path.join(OUT_UNITS, file);
      const sz = await renderSvgToPng(buildCharacterSvg(code, pose), out);
      totalBytes += sz;
      console.log(`Generated ${path.relative(process.cwd(), out)} (${(sz / 1024).toFixed(1)} KB)`);
    }
  }

  console.log(`\nTotal sprite payload: ${(totalBytes / 1024).toFixed(1)} KB (budget: 2560 KB)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
