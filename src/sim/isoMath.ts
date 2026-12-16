export const ISO_W = 84;
export const ISO_H = 42;

export interface Vec2 {
  x: number;
  y: number;
}

/**
 * Converts logical flat 2D tile coordinates (tx, ty) to 2:1 isometric screen coordinates.
 */
export function tileToIso(tx: number, ty: number): Vec2 {
  return {
    x: (tx - ty) * (ISO_W / 2),
    y: (tx + ty) * (ISO_H / 2),
  };
}

/**
 * Converts 2:1 isometric world coordinates (screenX, screenY) back to logical flat 2D tile coordinates.
 */
export function isoToTile(screenX: number, screenY: number): Vec2 {
  const halfW = ISO_W / 2;
  const halfH = ISO_H / 2;
  return {
    x: (screenX / halfW + screenY / halfH) / 2,
    y: (screenY / halfH - screenX / halfW) / 2,
  };
}

/**
 * Computes isometric zIndex for PixiJS sortableChildren depth sorting.
 */
export function isoZIndex(tx: number, ty: number, layerOffset = 0): number {
  return Math.round((tx + ty) * 100) + layerOffset;
}

/**
 * Converts a logical 2D facing angle (radians, where +x is SE and +y is SW)
 * into screen-space direction vector to decide sprite facing/flipping.
 */
export function logicalAngleToScreenVec(angleRad: number): Vec2 {
  const dx = Math.cos(angleRad);
  const dy = Math.sin(angleRad);
  return {
    x: (dx - dy) * (ISO_W / 2),
    y: (dx + dy) * (ISO_H / 2),
  };
}
