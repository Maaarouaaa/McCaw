"use client";

import { useEffect, useRef, useState } from "react";

interface PlacedTile {
  x: number;
  y: number;
  z: number;
  radius3d: number;
  halfW: number;
  halfH: number;
}

interface GlobeTile {
  id: number;
  x: number;
  y: number;
  z: number;
  width: number;
  height: number;
  baseOpacity: number;
  imageSrc: string;
  gradientFrom: string;
  gradientTo: string;
  gradientAngle: number;
}

interface TileSpec {
  id: number;
  width: number;
  height: number;
  x: number;
  y: number;
  z: number;
  gradientFrom: string;
  gradientTo: string;
  gradientAngle: number;
  baseOpacity: number;
  imageSrc: string;
}

export interface TileFrame {
  screenX: number;
  screenY: number;
  scale: number;
  opacity: number;
  zIndex: number;
}

const TARGET_TILES = 195;
const IMAGE_COUNT = 24;
const SPHERE_RADIUS = 222;
const TILE_GAP_3D = 4;
const TILE_GAP_2D = 5;
const MAX_PLACEMENT_ATTEMPTS = 120;
const ROTATION_DURATION_MS = 58000;

/** Square viewport; circular clip preserves the globe silhouette. */
export const ORB_SIZE = SPHERE_RADIUS * 2 + 40;

/** Deterministic pseudo-random in [0, 1). Same output on server and client. */
function seededRandom(seed: number): number {
  const x = Math.sin(seed * 127.1 + seed * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function round(value: number, decimals = 2): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}

function pickVerticalSize(
  seed: number,
  sizeScale: number,
): { width: number; height: number } {
  const base = seededRandom(seed * 5);
  const width = round((8 + base * 9) * sizeScale);
  return {
    width,
    height: round(width * (1.42 + seededRandom(seed * 11) * 0.38)),
  };
}

function getHalfExtents(width: number, height: number): { halfW: number; halfH: number } {
  return {
    halfW: round(width / 2, 3),
    halfH: round(height / 2, 3),
  };
}

/**
 * Filled-sphere volume: dense core, softer sparse edges.
 * Points live inside the ball, not only on the outer shell.
 */
function sampleSpherePoint(seed: number): { x: number; y: number; z: number; rNorm: number } {
  const lon = seededRandom(seed * 2 + 1) * 2 * Math.PI;
  const lat = Math.asin(2 * seededRandom(seed * 3 + 2) - 1);
  const rNorm = Math.pow(seededRandom(seed * 5 + 3), 0.4);
  const r = SPHERE_RADIUS * rNorm;
  const cosLat = Math.cos(lat);

  return {
    x: round(r * cosLat * Math.sin(lon), 3),
    y: round(r * Math.sin(lat), 3),
    z: round(r * cosLat * Math.cos(lon), 3),
    rNorm,
  };
}

export function computeTileFrame(tile: GlobeTile, angle: number): TileFrame {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  const rotatedX = tile.x * cos + tile.z * sin;
  const rotatedY = tile.y;
  const rotatedZ = -tile.x * sin + tile.z * cos;

  const depthNorm = (rotatedZ + SPHERE_RADIUS) / (2 * SPHERE_RADIUS);
  const scale = round(0.9 + depthNorm * 0.14, 4);
  const opacity = round(tile.baseOpacity * (0.5 + depthNorm * 0.5), 3);

  return {
    screenX: round(rotatedX),
    screenY: round(rotatedY),
    scale,
    opacity,
    zIndex: Math.round(depthNorm * 100),
  };
}

function spheresOverlap3D(a: PlacedTile, b: PlacedTile, gap: number): boolean {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  const dz = a.z - b.z;
  const minDistance = a.radius3d + b.radius3d + gap;
  return dx * dx + dy * dy + dz * dz < minDistance * minDistance;
}

function projectedRectsOverlap(a: PlacedTile, b: PlacedTile, gap: number): boolean {
  return (
    Math.abs(a.x - b.x) < a.halfW + b.halfW + gap &&
    Math.abs(a.y - b.y) < a.halfH + b.halfH + gap
  );
}

function fitsInsideSphere(x: number, y: number, z: number, radius: number): boolean {
  return Math.hypot(x, y, z) + radius <= SPHERE_RADIUS;
}

function fitsProjectedDisc(
  x: number,
  y: number,
  halfW: number,
  halfH: number,
): boolean {
  const corners: [number, number][] = [
    [x - halfW, y - halfH],
    [x + halfW, y - halfH],
    [x - halfW, y + halfH],
    [x + halfW, y + halfH],
  ];

  return corners.every(([cx, cy]) => Math.hypot(cx, cy) <= SPHERE_RADIUS);
}

function createTileSpec(
  id: number,
  point: { x: number; y: number; z: number; rNorm: number },
): TileSpec {
  const sizeScale = round(0.58 + (1 - point.rNorm) * 0.36 + seededRandom(id * 71) * 0.08, 3);
  const { width, height } = pickVerticalSize(id, sizeScale);

  const hueA = Math.floor(seededRandom(id * 23) * 360);
  const hueB = Math.floor(seededRandom(id * 29) * 360);

  return {
    id,
    x: point.x,
    y: point.y,
    z: point.z,
    width,
    height,
    gradientFrom: `hsl(${hueA} ${round(38 + seededRandom(id * 31) * 18, 1)}% ${round(68 + seededRandom(id * 37) * 14, 1)}%)`,
    gradientTo: `hsl(${hueB} ${round(32 + seededRandom(id * 41) * 22, 1)}% ${round(52 + seededRandom(id * 43) * 18, 1)}%)`,
    gradientAngle: round(120 + seededRandom(id * 47) * 120),
    baseOpacity: round(
      Math.min(0.82, 0.34 + (1 - point.rNorm) * 0.22 + seededRandom(id * 67) * 0.1),
      3,
    ),
    imageSrc: `/orb/img${(id % IMAGE_COUNT) + 1}.jpg`,
  };
}

function buildTileSpecs(): TileSpec[] {
  const specs: TileSpec[] = [];

  for (let i = 0; i < TARGET_TILES + 120; i += 1) {
    specs.push(createTileSpec(i, sampleSpherePoint(i * 11 + 7)));
  }

  return specs.sort((a, b) => b.width * b.height - a.width * b.height);
}

function tryPlaceTile(spec: TileSpec, placed: PlacedTile[]): GlobeTile | null {
  const bounds = getHalfExtents(spec.width, spec.height);
  const tileRadius = Math.max(bounds.halfW, bounds.halfH);

  for (let attempt = 0; attempt < MAX_PLACEMENT_ATTEMPTS; attempt += 1) {
    const seed = spec.id * 1000 + attempt;
    const point =
      attempt === 0
        ? {
            x: spec.x,
            y: spec.y,
            z: spec.z,
            rNorm: Math.hypot(spec.x, spec.y, spec.z) / SPHERE_RADIUS,
          }
        : sampleSpherePoint(seed * 13 + 19);

    if (
      !fitsInsideSphere(point.x, point.y, point.z, tileRadius) ||
      !fitsProjectedDisc(point.x, point.y, bounds.halfW, bounds.halfH)
    ) {
      continue;
    }

    const candidate: PlacedTile = {
      x: point.x,
      y: point.y,
      z: point.z,
      radius3d: tileRadius,
      halfW: bounds.halfW,
      halfH: bounds.halfH,
    };

    const overlaps = placed.some(
      (existing) =>
        spheresOverlap3D(candidate, existing, TILE_GAP_3D) ||
        projectedRectsOverlap(candidate, existing, TILE_GAP_2D),
    );
    if (overlaps) {
      continue;
    }

    placed.push(candidate);

    return {
      id: spec.id,
      x: point.x,
      y: point.y,
      z: point.z,
      width: spec.width,
      height: spec.height,
      baseOpacity: spec.baseOpacity,
      imageSrc: spec.imageSrc,
      gradientFrom: spec.gradientFrom,
      gradientTo: spec.gradientTo,
      gradientAngle: spec.gradientAngle,
    };
  }

  return null;
}

function generateGlobeTiles(): GlobeTile[] {
  const placed: PlacedTile[] = [];
  const tiles: GlobeTile[] = [];
  const specs = buildTileSpecs();

  for (const spec of specs) {
    if (tiles.length >= TARGET_TILES) {
      break;
    }

    const tile = tryPlaceTile(spec, placed);
    if (tile) {
      tiles.push(tile);
    }
  }

  return tiles;
}

const GLOBE_TILES = generateGlobeTiles();
const INITIAL_FRAMES = GLOBE_TILES.map((tile) => computeTileFrame(tile, 0));

function applyTileFrame(element: HTMLDivElement, frame: TileFrame): void {
  element.style.transform = `translate(-50%, -50%) translate3d(${frame.screenX}px, ${frame.screenY}px, 0) scale(${frame.scale})`;
  element.style.opacity = String(frame.opacity);
  element.style.zIndex = String(frame.zIndex);
}

function GlobeTileCard({
  tile,
  frame,
  tileRef,
}: {
  tile: GlobeTile;
  frame: TileFrame;
  tileRef: (element: HTMLDivElement | null) => void;
}) {
  const [hideImage, setHideImage] = useState(false);
  const gradient = `linear-gradient(${tile.gradientAngle}deg, ${tile.gradientFrom}, ${tile.gradientTo})`;

  return (
    <div
      ref={tileRef}
      className="absolute left-1/2 top-1/2"
      style={{
        width: tile.width,
        height: tile.height,
        opacity: frame.opacity,
        zIndex: frame.zIndex,
        transform: `translate(-50%, -50%) translate3d(${frame.screenX}px, ${frame.screenY}px, 0) scale(${frame.scale})`,
      }}
    >
      <div
        className="orb-tile h-full w-full overflow-hidden rounded-[2px] shadow-[0_1px_4px_rgba(0,0,0,0.06)]"
        style={{ background: gradient }}
      >
        {!hideImage && (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={tile.imageSrc}
            alt=""
            className="h-full w-full object-cover"
            loading="lazy"
            draggable={false}
            onError={() => setHideImage(true)}
          />
        )}
      </div>
    </div>
  );
}

export default function ImageOrb({ className = "" }: { className?: string }) {
  const tileRefs = useRef<(HTMLDivElement | null)[]>([]);
  const startTimeRef = useRef<number | null>(null);

  useEffect(() => {
    let animationFrame = 0;

    const animate = (now: number) => {
      if (startTimeRef.current === null) {
        startTimeRef.current = now;
      }

      const elapsed = now - startTimeRef.current;
      const theta = (elapsed / ROTATION_DURATION_MS) * 2 * Math.PI;

      GLOBE_TILES.forEach((tile, index) => {
        const element = tileRefs.current[index];
        if (!element) {
          return;
        }

        applyTileFrame(element, computeTileFrame(tile, theta));
      });

      animationFrame = requestAnimationFrame(animate);
    };

    animationFrame = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(animationFrame);
    };
  }, []);

  return (
    <div
      className={`relative shrink-0 overflow-hidden rounded-full ${className}`}
      style={{ width: ORB_SIZE, height: ORB_SIZE }}
      aria-hidden
    >
      <div className="absolute inset-0">
        {GLOBE_TILES.map((tile, index) => (
          <GlobeTileCard
            key={tile.id}
            tile={tile}
            frame={INITIAL_FRAMES[index]}
            tileRef={(element) => {
              tileRefs.current[index] = element;
            }}
          />
        ))}
      </div>
    </div>
  );
}
