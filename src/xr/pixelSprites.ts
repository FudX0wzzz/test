import * as THREE from 'three';
import { BiomeId, EmotionType, SpriteStylePalette } from '../types';

function setPixel(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  color: string,
  w = 1,
  h = 1,
) {
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, h);
}

function renderDragonOverworldCanvas(
  palette: SpriteStylePalette,
  emotion: EmotionType,
  frame: 0 | 1 | 2 = 0,
): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = 72;
  canvas.height = 80;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 72, 80);

  const outline = '#0f172a';
  const wingFlap = frame === 1 ? -3 : frame === 2 ? 2 : 0;
  const bob = frame === 0 ? 0 : -1;

  // Ground shadow
  setPixel(ctx, 12, 73, 'rgba(15,23,42,0.28)', 48, 4);

  // Sweeping wings (left & right)
  setPixel(ctx, 3, 18 + wingFlap, outline, 20, 26);
  setPixel(ctx, 4, 19 + wingFlap, palette.outfitPrimary, 18, 23);
  setPixel(ctx, 6, 22 + wingFlap, palette.outfitSecondary, 13, 16);
  setPixel(ctx, 2, 16 + wingFlap, palette.hair, 8, 5);

  setPixel(ctx, 49, 18 + wingFlap, outline, 20, 26);
  setPixel(ctx, 50, 19 + wingFlap, palette.outfitPrimary, 18, 23);
  setPixel(ctx, 53, 22 + wingFlap, palette.outfitSecondary, 13, 16);
  setPixel(ctx, 62, 16 + wingFlap, palette.hair, 8, 5);

  // Sweeping tail on right/back
  setPixel(ctx, 46, 56 + bob, outline, 20, 9);
  setPixel(ctx, 47, 57 + bob, palette.skin, 18, 7);
  setPixel(ctx, 60, 52 + bob, palette.accent, 6, 7);

  // Muscular draconic legs & claws
  setPixel(ctx, 20, 56 + bob, outline, 11, 18);
  setPixel(ctx, 21, 57 + bob, palette.skin, 9, 14);
  setPixel(ctx, 20, 70 + bob, '#e2e8f0', 11, 4);

  setPixel(ctx, 41, 56 + bob, outline, 11, 18);
  setPixel(ctx, 42, 57 + bob, palette.skin, 9, 14);
  setPixel(ctx, 41, 70 + bob, '#e2e8f0', 11, 4);

  // Armored chest & torso
  setPixel(ctx, 20, 31 + bob, outline, 32, 28);
  setPixel(ctx, 21, 32 + bob, palette.skin, 30, 26);
  setPixel(ctx, 26, 34 + bob, palette.outfitSecondary, 20, 21);
  setPixel(ctx, 32, 36 + bob, palette.accent, 8, 5);
  setPixel(ctx, 30, 44 + bob, palette.hair, 12, 3);
  setPixel(ctx, 30, 50 + bob, palette.hair, 12, 3);

  // Clawed forearms
  setPixel(ctx, 13, 35 + bob, outline, 8, 16);
  setPixel(ctx, 14, 36 + bob, palette.outfitPrimary, 6, 12);
  setPixel(ctx, 14, 48 + bob, '#f8fafc', 6, 3);

  setPixel(ctx, 51, 35 + bob, outline, 8, 16);
  setPixel(ctx, 52, 36 + bob, palette.outfitPrimary, 6, 12);
  setPixel(ctx, 52, 48 + bob, '#f8fafc', 6, 3);

  // Long horned dragon neck & head
  setPixel(ctx, 27, 22 + bob, outline, 18, 12);
  setPixel(ctx, 28, 23 + bob, palette.skin, 16, 10);
  setPixel(ctx, 31, 24 + bob, palette.outfitSecondary, 10, 9);

  // Twin Dragon Horns & Golden Crest
  setPixel(ctx, 18, 3 + bob, outline, 8, 13);
  setPixel(ctx, 19, 4 + bob, palette.outfitSecondary, 6, 11);
  setPixel(ctx, 46, 3 + bob, outline, 8, 13);
  setPixel(ctx, 47, 4 + bob, palette.outfitSecondary, 6, 11);
  setPixel(ctx, 32, 4 + bob, palette.accent, 8, 7);

  // Dragon snout & head plates
  setPixel(ctx, 23, 9 + bob, outline, 26, 18);
  setPixel(ctx, 24, 10 + bob, palette.skin, 24, 16);
  setPixel(ctx, 29, 10 + bob, palette.hair, 14, 5);
  setPixel(ctx, 28, 20 + bob, palette.outfitSecondary, 16, 6);

  // Glowing golden eyes
  if (emotion === 'pain' || emotion === 'sad') {
    setPixel(ctx, 27, 15 + bob, outline, 4, 2);
    setPixel(ctx, 41, 15 + bob, outline, 4, 2);
  } else {
    setPixel(ctx, 26, 14 + bob, outline, 5, 4);
    setPixel(ctx, 41, 14 + bob, outline, 5, 4);
    setPixel(ctx, 27, 15 + bob, palette.accent, 3, 2);
    setPixel(ctx, 42, 15 + bob, palette.accent, 3, 2);
  }

  if (emotion === 'blush' || emotion === 'happy') {
    setPixel(ctx, 25, 19 + bob, '#fb7185', 4, 2);
    setPixel(ctx, 43, 19 + bob, '#fb7185', 4, 2);
  }

  return canvas;
}

/**
 * Renders an authentic 48x64 Gen-4 (Pokemon Platinum DS) proportioned overworld sprite
 * with idle (0) and two alternating walk stride frames (1, 2).
 */
export function renderPlatinumOverworldCanvas(
  palette: SpriteStylePalette,
  emotion: EmotionType,
  frame: 0 | 1 | 2 = 0,
): HTMLCanvasElement {
  if (palette.species === 'dragon' || palette.hatOrAccessory === 'dragon_horns') {
    return renderDragonOverworldCanvas(palette, emotion, frame);
  }

  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 48, 64);

  const outline = '#0f172a';
  const bob = frame === 0 ? 0 : -1;
  const leftLegOffset = frame === 1 ? -2 : frame === 2 ? 1 : 0;
  const rightLegOffset = frame === 2 ? -2 : frame === 1 ? 1 : 0;
  const leftArmOffset = frame === 1 ? 2 : frame === 2 ? -2 : 0;
  const rightArmOffset = frame === 2 ? 2 : frame === 1 ? -2 : 0;

  // Ground shadow anchor subtle pixel
  setPixel(ctx, 13, 58, 'rgba(15,23,42,0.22)', 22, 3);

  // Legs + boots (Gen-4 2.5D chunky boots)
  setPixel(ctx, 15, 45 + leftLegOffset, outline, 7, 13);
  setPixel(ctx, 16, 45 + leftLegOffset, palette.hatOrAccessory === 'cat_ears' ? '#f8fafc' : '#1e293b', 5, 7);
  setPixel(ctx, 16, 52 + leftLegOffset, '#334155', 5, 5);
  setPixel(ctx, 16, 56 + leftLegOffset, '#020617', 5, 2);

  setPixel(ctx, 26, 45 + rightLegOffset, outline, 7, 13);
  setPixel(ctx, 27, 45 + rightLegOffset, palette.hatOrAccessory === 'cat_ears' ? '#f8fafc' : '#1e293b', 5, 7);
  setPixel(ctx, 27, 52 + rightLegOffset, '#334155', 5, 5);
  setPixel(ctx, 27, 56 + rightLegOffset, '#020617', 5, 2);

  // Coat / dress / skirt hem
  if (
    palette.hatOrAccessory === 'beret' ||
    palette.hatOrAccessory === 'cloak' ||
    palette.hatOrAccessory === 'maid_frill' ||
    palette.hatOrAccessory === 'cat_ears'
  ) {
    setPixel(ctx, 13, 41 + bob, outline, 22, 7);
    setPixel(ctx, 14, 42 + bob, palette.outfitSecondary, 20, 5);
  }

  // Torso & jacket
  setPixel(ctx, 13, 28 + bob, outline, 22, 16);
  setPixel(ctx, 14, 29 + bob, palette.outfitPrimary, 20, 14);
  setPixel(ctx, 18, 30 + bob, palette.outfitSecondary, 12, 10);
  setPixel(ctx, 22, 30 + bob, palette.accent, 4, 10);

  // Belt / waist bow detail
  setPixel(ctx, 14, 40 + bob, '#0f172a', 20, 2);
  setPixel(ctx, 22, 39 + bob, palette.accent, 4, 3);

  // Arms
  setPixel(ctx, 9, 29 + bob + leftArmOffset, outline, 5, 13);
  setPixel(ctx, 10, 30 + bob + leftArmOffset, palette.outfitPrimary, 3, 8);
  setPixel(ctx, 10, 38 + bob + leftArmOffset, palette.skin, 3, 3);

  setPixel(ctx, 34, 29 + bob + rightArmOffset, outline, 5, 13);
  setPixel(ctx, 35, 30 + bob + rightArmOffset, palette.outfitPrimary, 3, 8);
  setPixel(ctx, 35, 38 + bob + rightArmOffset, palette.skin, 3, 3);

  // Scarf / collar tail / ribbon
  if (palette.hatOrAccessory === 'scarf' || palette.hatOrAccessory === 'beret') {
    setPixel(ctx, 14, 26 + bob, outline, 20, 5);
    setPixel(ctx, 15, 27 + bob, palette.outfitSecondary, 18, 3);
    setPixel(ctx, 30, 30 + bob, palette.outfitSecondary, 4, 7);
  } else if (palette.hatOrAccessory === 'cloak') {
    setPixel(ctx, 12, 27 + bob, outline, 24, 5);
    setPixel(ctx, 13, 28 + bob, palette.outfitPrimary, 22, 3);
    setPixel(ctx, 22, 28 + bob, palette.accent, 4, 3);
  } else if (palette.hatOrAccessory === 'maid_frill') {
    setPixel(ctx, 15, 27 + bob, palette.outfitSecondary, 18, 3);
    setPixel(ctx, 21, 29 + bob, palette.accent, 6, 3);
  } else if (palette.hatOrAccessory === 'cat_ears') {
    setPixel(ctx, 15, 27 + bob, palette.outfitSecondary, 18, 3);
    setPixel(ctx, 21, 29 + bob, palette.accent, 6, 3);
    setPixel(ctx, 36, 42 + bob, palette.hair, 4, 2); // tail tip
  }

  // Back hair for long-haired / bob characters
  if (
    palette.hatOrAccessory === 'beret' ||
    palette.hatOrAccessory === 'cloak' ||
    palette.hatOrAccessory === 'maid_frill'
  ) {
    setPixel(ctx, 10, 14 + bob, outline, 28, 16);
    setPixel(ctx, 11, 15 + bob, palette.hair, 26, 14);
  }

  // Head base (big expressive Gen-4 DS chibi head)
  setPixel(ctx, 12, 9 + bob, outline, 24, 19);
  setPixel(ctx, 13, 10 + bob, palette.skin, 22, 17);
  setPixel(ctx, 14, 25 + bob, 'rgba(180,100,70,0.16)', 20, 2);

  // Hair front & side locks
  setPixel(ctx, 12, 8 + bob, outline, 24, 7);
  setPixel(ctx, 13, 9 + bob, palette.hair, 22, 6);
  setPixel(ctx, 12, 14 + bob, palette.hair, 4, 8);
  setPixel(ctx, 32, 14 + bob, palette.hair, 4, 8);
  setPixel(ctx, 17, 13 + bob, palette.hair, 4, 3);
  setPixel(ctx, 25, 12 + bob, palette.hair, 4, 3);

  // Hats / Ears / Maid Headdress
  if (palette.hatOrAccessory === 'beret') {
    setPixel(ctx, 11, 3 + bob, outline, 26, 8);
    setPixel(ctx, 12, 4 + bob, palette.accent, 24, 6);
    setPixel(ctx, 19, 6 + bob, palette.outfitSecondary, 10, 3);
  } else if (palette.hatOrAccessory === 'scarf') {
    setPixel(ctx, 12, 3 + bob, outline, 24, 8);
    setPixel(ctx, 13, 4 + bob, palette.outfitSecondary, 22, 6);
    setPixel(ctx, 19, 6 + bob, palette.accent, 10, 2);
  } else if (palette.hatOrAccessory === 'cloak') {
    setPixel(ctx, 14, 11 + bob, palette.accent, 3, 4);
    setPixel(ctx, 31, 11 + bob, palette.accent, 3, 4);
  } else if (palette.hatOrAccessory === 'cat_ears') {
    // Felix Argyle cat ears + twin pink ribbon bows
    setPixel(ctx, 12, 2 + bob, outline, 7, 7);
    setPixel(ctx, 13, 3 + bob, palette.hair, 5, 6);
    setPixel(ctx, 14, 5 + bob, '#fbcfe8', 3, 3);
    setPixel(ctx, 29, 2 + bob, outline, 7, 7);
    setPixel(ctx, 30, 3 + bob, palette.hair, 5, 6);
    setPixel(ctx, 31, 5 + bob, '#fbcfe8', 3, 3);
    setPixel(ctx, 11, 13 + bob, palette.accent, 3, 4);
    setPixel(ctx, 34, 13 + bob, palette.accent, 3, 4);
  } else if (palette.hatOrAccessory === 'maid_frill') {
    // Rem white maid headdress + pink hair ribbon + signature bang over right eye
    setPixel(ctx, 13, 5 + bob, outline, 22, 5);
    setPixel(ctx, 14, 6 + bob, palette.outfitSecondary, 20, 3);
    setPixel(ctx, 14, 12 + bob, palette.accent, 4, 3);
    setPixel(ctx, 15, 14 + bob, palette.hair, 6, 7);
  }

  // Expressive eyes
  if (emotion === 'happy') {
    setPixel(ctx, 16, 18 + bob, outline, 4, 2);
    setPixel(ctx, 28, 18 + bob, outline, 4, 2);
    setPixel(ctx, 17, 17 + bob, outline, 2, 1);
    setPixel(ctx, 29, 17 + bob, outline, 2, 1);
    setPixel(ctx, 21, 22 + bob, '#be123c', 6, 2);
  } else if (emotion === 'pain' || emotion === 'sad') {
    setPixel(ctx, 16, 17 + bob, outline, 2, 1);
    setPixel(ctx, 18, 18 + bob, outline, 2, 2);
    setPixel(ctx, 16, 20 + bob, outline, 2, 1);
    setPixel(ctx, 30, 17 + bob, outline, 2, 1);
    setPixel(ctx, 28, 18 + bob, outline, 2, 2);
    setPixel(ctx, 30, 20 + bob, outline, 2, 1);
    setPixel(ctx, 21, 23 + bob, outline, 6, 1);
    if (emotion === 'sad') {
      setPixel(ctx, 16, 21 + bob, '#38bdf8', 2, 3);
      setPixel(ctx, 30, 21 + bob, '#38bdf8', 2, 3);
    }
  } else if (emotion === 'angry' || emotion === 'determined') {
    setPixel(ctx, 16, 17 + bob, outline, 4, 4);
    setPixel(ctx, 28, 17 + bob, outline, 4, 4);
    setPixel(ctx, 17, 18 + bob, '#ffffff', 1, 2);
    setPixel(ctx, 29, 18 + bob, '#ffffff', 1, 2);
    setPixel(ctx, 16, 15 + bob, outline, 5, 2);
    setPixel(ctx, 27, 15 + bob, outline, 5, 2);
    setPixel(ctx, 22, 23 + bob, outline, 4, 1);
  } else if (emotion === 'shocked') {
    setPixel(ctx, 16, 16 + bob, outline, 4, 5);
    setPixel(ctx, 28, 16 + bob, outline, 4, 5);
    setPixel(ctx, 17, 17 + bob, '#ffffff', 2, 3);
    setPixel(ctx, 29, 17 + bob, '#ffffff', 2, 3);
    setPixel(ctx, 22, 22 + bob, outline, 4, 3);
  } else {
    setPixel(ctx, 16, 17 + bob, outline, 4, 4);
    setPixel(ctx, 28, 17 + bob, outline, 4, 4);
    setPixel(ctx, 17, 17 + bob, '#ffffff', 2, 2);
    setPixel(ctx, 29, 17 + bob, '#ffffff', 2, 2);
    setPixel(ctx, 22, 23 + bob, '#9f1239', 4, 1);
  }

  // Blush cheeks
  if (emotion === 'blush' || emotion === 'happy') {
    setPixel(ctx, 14, 21 + bob, '#fb7185', 4, 2);
    setPixel(ctx, 30, 21 + bob, '#fb7185', 4, 2);
  }

  return canvas;
}

export function createSpriteTexture(
  palette: SpriteStylePalette,
  emotion: EmotionType,
  frame: 0 | 1 | 2 = 0,
): THREE.CanvasTexture {
  const canvas = renderPlatinumOverworldCanvas(palette, emotion, frame);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

export function createEmotionBubbleTexture(emotion: EmotionType): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 48;
  canvas.height = 48;
  const ctx = canvas.getContext('2d')!;

  if (emotion === 'neutral') {
    return new THREE.CanvasTexture(canvas);
  }

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(6, 4, 36, 30);
  ctx.fillRect(4, 6, 40, 26);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(8, 6, 32, 26);
  ctx.fillRect(6, 8, 36, 22);

  ctx.fillStyle = '#0f172a';
  ctx.fillRect(20, 34, 8, 6);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(22, 32, 4, 5);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 20px "Chakra Petch", monospace';

  const symbolMap: Record<EmotionType, { text: string; color: string }> = {
    neutral: { text: '', color: '#0f172a' },
    happy: { text: '♪', color: '#16a34a' },
    angry: { text: '💢', color: '#dc2626' },
    shocked: { text: '!', color: '#d97706' },
    sad: { text: '💧', color: '#0284c7' },
    blush: { text: '♥', color: '#e11d48' },
    pain: { text: '⚡', color: '#dc2626' },
    determined: { text: '★', color: '#0891b2' },
  };

  const entry = symbolMap[emotion];
  ctx.fillStyle = entry.color;
  ctx.fillText(entry.text, 24, 19);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates crisp Gen-4 Pokemon Platinum DS terrain tiles (128x128 repeated across 24m x 24m).
 */
export function createBiomeTileTexture(biome: BiomeId, maxAnisotropy = 4): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  if (biome === 'house_yard') {
    // Sunny Twinleaf garden turf + stepping stone path
    ctx.fillStyle = '#48a156';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#53b361';
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        if (((x + y) / 32) % 2 === 0) ctx.fillRect(x, y, 32, 32);
      }
    }
    // Warm garden cobblestone specks
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(50, 14, 24, 18);
    ctx.fillRect(54, 70, 22, 18);
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(50, 30, 24, 3);
    ctx.fillRect(54, 86, 22, 3);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(16, 20, 4, 4);
    ctx.fillRect(102, 84, 4, 4);
  } else if (biome === 'house_living') {
    // Warm herringbone oak parquet with subtle cream/crimson rug accent
    ctx.fillStyle = '#855231';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 16) {
      ctx.fillStyle = y % 32 === 0 ? '#925a37' : '#7a492b';
      ctx.fillRect(0, y, 128, 14);
      ctx.fillStyle = '#57311a';
      ctx.fillRect(0, y + 14, 128, 2);
      ctx.fillRect(((y * 2) % 64) + 16, y, 2, 14);
    }
  } else if (biome === 'house_kitchen') {
    // Gen-4 DS checkered cream & slate-teal kitchen tiles
    ctx.fillStyle = '#d8dee9';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        const alt = ((x + y) / 32) % 2 === 0;
        ctx.fillStyle = alt ? '#e2e8f0' : '#4a707a';
        ctx.fillRect(x + 1, y + 1, 30, 30);
        ctx.fillStyle = alt ? '#f8fafc' : '#5e8893';
        ctx.fillRect(x + 2, y + 2, 28, 3);
      }
    }
  } else if (biome === 'house_bedroom') {
    // Soft warm walnut floor + subtle lavender weave lines
    ctx.fillStyle = '#634334';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 24) {
      ctx.fillStyle = y % 48 === 0 ? '#6f4c3b' : '#593b2d';
      ctx.fillRect(0, y, 128, 22);
      ctx.fillStyle = '#3f281e';
      ctx.fillRect(0, y + 22, 128, 2);
    }
    ctx.fillStyle = '#a78bfa';
    ctx.fillRect(0, 0, 4, 128);
  } else if (biome === 'house_medbay') {
    // Clean pale mint-slate clinic floor tiles
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        const alt = ((x + y) / 32) % 2 === 0;
        ctx.fillStyle = alt ? '#dbeafe' : '#d1fae5';
        ctx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(62, 12, 4, 10);
    ctx.fillRect(59, 15, 10, 4);
  } else if (biome === 'town_square') {
    // Cobblestone tile grid (Jubilife City vibe)
    ctx.fillStyle = '#8b9bb4';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        const alt = ((x + y) / 32) % 2 === 0;
        ctx.fillStyle = alt ? '#a2b1c6' : '#94a3b8';
        ctx.fillRect(x + 2, y + 2, 28, 28);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(x + 2, y + 2, 28, 3);
        ctx.fillRect(x + 2, y + 2, 3, 28);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(x + 2, y + 27, 28, 3);
      }
    }
  } else if (biome === 'forest_route') {
    // Rich Gen-4 emerald turf with clover flecks
    ctx.fillStyle = '#3f8f4e';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#4ba65b';
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        if (((x + y) / 32) % 2 === 0) ctx.fillRect(x, y, 32, 32);
      }
    }
    ctx.fillStyle = '#67c46f';
    [
      [12, 18], [48, 8], [88, 24], [108, 70], [26, 94], [74, 102],
    ].forEach(([gx, gy]) => {
      ctx.fillRect(gx, gy, 6, 4);
      ctx.fillRect(gx + 2, gy - 3, 2, 4);
    });
    ctx.fillStyle = '#2d6e3a';
    ctx.fillRect(36, 52, 4, 4);
    ctx.fillRect(92, 114, 4, 4);
  } else if (biome === 'tavern') {
    // Warm varnished oak planks
    ctx.fillStyle = '#714328';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 24) {
      ctx.fillStyle = y % 48 === 0 ? '#7c4a2d' : '#683b22';
      ctx.fillRect(0, y, 128, 22);
      ctx.fillStyle = '#472512';
      ctx.fillRect(0, y + 22, 128, 2);
      const seamX = (y * 3 + 32) % 128;
      ctx.fillRect(seamX, y, 2, 22);
      ctx.fillStyle = '#925a38';
      ctx.fillRect(8, y + 4, 24, 2);
    }
  } else if (biome === 'snow_peak') {
    // Soft blue-tinted snow (never blown-out white!)
    ctx.fillStyle = '#a8c6e3';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#bdd6ee';
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        if (((x + y) / 32) % 2 === 0) ctx.fillRect(x, y, 32, 32);
      }
    }
    ctx.fillStyle = '#d8e9f8';
    ctx.fillRect(10, 14, 14, 6);
    ctx.fillRect(68, 76, 18, 6);
    ctx.fillStyle = '#7da2c7';
    ctx.fillRect(34, 48, 8, 4);
    ctx.fillRect(102, 108, 8, 4);
  } else if (biome === 'harbor') {
    // Harbor flagstones & boardwalk trim
    ctx.fillStyle = '#4e5d73';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        ctx.fillStyle = ((x + y) / 32) % 2 === 0 ? '#64748b' : '#58677e';
        ctx.fillRect(x + 1, y + 1, 30, 30);
      }
    }
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(8, 8, 6, 4);
    ctx.fillRect(72, 72, 6, 4);
  } else {
    // Spear Pillar ruins stone + gold rune inlays
    ctx.fillStyle = '#1f293d';
    ctx.fillRect(0, 0, 128, 128);
    for (let y = 0; y < 128; y += 32) {
      for (let x = 0; x < 128; x += 32) {
        ctx.fillStyle = ((x + y) / 32) % 2 === 0 ? '#2b3750' : '#242f46';
        ctx.fillRect(x + 2, y + 2, 28, 28);
      }
    }
    ctx.strokeStyle = '#ca8a04';
    ctx.lineWidth = 2;
    ctx.strokeRect(4, 4, 120, 120);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(60, 60, 8, 8);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(16, 16);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.anisotropy = maxAnisotropy;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Generates Pokemon Platinum DS building facade texture with windows & sliding door.
 */
export function createBuildingFacadeTexture(
  wallColor: string,
  trimColor: string,
  accentColor: string,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 96;
  const ctx = canvas.getContext('2d')!;

  // Base wall
  ctx.fillStyle = wallColor;
  ctx.fillRect(0, 0, 128, 96);

  // Stone foundation trim
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, 82, 128, 14);
  ctx.fillStyle = trimColor;
  ctx.fillRect(0, 0, 128, 8);

  // Two lit windows
  [16, 86].forEach((wx) => {
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(wx, 24, 26, 26);
    ctx.fillStyle = '#bae6fd';
    ctx.fillRect(wx + 3, 27, 20, 20);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(wx + 5, 29, 8, 8);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(wx + 12, 27, 2, 20);
    ctx.fillRect(wx + 3, 36, 20, 2);
  });

  // Center sliding door + sign band
  ctx.fillStyle = accentColor;
  ctx.fillRect(46, 12, 36, 10);
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(48, 42, 32, 54);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(51, 45, 12, 48);
  ctx.fillRect(65, 45, 12, 48);
  ctx.fillStyle = '#e0f2fe';
  ctx.fillRect(53, 49, 4, 20);
  ctx.fillRect(67, 49, 4, 20);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}

export function createRoofTileTexture(baseColor: string, highlightColor: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, 64, 64);
  ctx.fillStyle = highlightColor;
  for (let y = 0; y < 64; y += 16) {
    ctx.fillRect(0, y, 64, 4);
    for (let x = (y / 16) % 2 === 0 ? 0 : 8; x < 64; x += 16) {
      ctx.fillRect(x, y, 2, 16);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(3, 2);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.needsUpdate = true;
  return texture;
}
