/**
 * SkyGlow Image Processing Worker
 * Converts any uploaded image RGBA buffer into an aerial drone formation:
 * - "photo" mode: Staggered hexagonal LED matrix with unsharp-mask sharpening
 *   and contrast preservation so real photos & faces remain crystal clear.
 * - "sketch" mode: Sobel edge-weighted serpentine point cloud for glowing outlines.
 */

self.onmessage = function (event) {
  const { id, buffer, width, height, targetCount, options } = event.data;
  const rgba = new Uint8ClampedArray(buffer);
  const result = processImageToDroneCloud(rgba, width, height, targetCount, options);

  self.postMessage(
    {
      id,
      positions: result.positions.buffer,
      colors: result.colors.buffer,
      count: result.count,
      photoDotSize: result.photoDotSize || 4.2,
    },
    [result.positions.buffer, result.colors.buffer]
  );
};

function processImageToDroneCloud(rgba, width, height, targetCount, options) {
  const {
    mode = "photo",
    threshold = 10,
    edgeBoost = 0.55,
    depthRelief = 10,
    invert = false,
    maxWidth = 460,
    maxHeight = 300,
    centerY = -36,
  } = options || {};

  if (mode === "sketch") {
    return sampleSketchCloud(rgba, width, height, targetCount, {
      threshold,
      edgeBoost,
      depthRelief,
      invert,
      maxWidth,
      maxHeight,
      centerY,
    });
  }

  return samplePhotoMatrix(rgba, width, height, targetCount, {
    threshold,
    edgeBoost,
    depthRelief,
    invert,
    maxWidth,
    maxHeight,
    centerY,
  });
}

function samplePhotoMatrix(rgba, width, height, targetCount, opts) {
  const { threshold, edgeBoost, depthRelief, invert, maxWidth, maxHeight, centerY } = opts;
  const totalPixels = width * height;

  // Detect if image has a transparent or near-black cutout background along its border
  let borderDarkOrTrans = 0;
  let borderTotal = 0;
  for (let x = 0; x < width; x++) {
    for (const y of [0, height - 1]) {
      const idx = (y * width + x) * 4;
      const a = rgba[idx + 3];
      const l = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
      if (a < 40 || (!invert && l < 18)) borderDarkOrTrans++;
      borderTotal++;
    }
  }
  for (let y = 1; y < height - 1; y++) {
    for (const x of [0, width - 1]) {
      const idx = (y * width + x) * 4;
      const a = rgba[idx + 3];
      const l = 0.299 * rgba[idx] + 0.587 * rgba[idx + 1] + 0.114 * rgba[idx + 2];
      if (a < 40 || (!invert && l < 18)) borderDarkOrTrans++;
      borderTotal++;
    }
  }
  const isCutout = borderTotal > 0 && borderDarkOrTrans / borderTotal > 0.35;
  const effectiveThreshold = isCutout ? Math.max(12, threshold) : threshold > 14 ? threshold : -1;

  // Count active pixels so cutout subjects pack all drones tightly onto the subject
  let activePixels = 0;
  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    if (rgba[idx + 3] < 40) continue;
    if (effectiveThreshold >= 0) {
      let r = rgba[idx];
      let g = rgba[idx + 1];
      let b = rgba[idx + 2];
      if (invert) {
        r = 255 - r;
        g = 255 - g;
        b = 255 - b;
      }
      const l = 0.299 * r + 0.587 * g + 0.114 * b;
      if (l <= effectiveThreshold) continue;
    }
    activePixels++;
  }

  const activeFraction = Math.max(0.08, activePixels / Math.max(1, totalPixels));
  const aspect = width / height;
  let worldW = maxWidth;
  let worldH = worldW / aspect;
  if (worldH > maxHeight) {
    worldH = maxHeight;
    worldW = worldH * aspect;
  }

  const sampleBilinear = (fx, fy) => {
    const x0 = Math.max(0, Math.min(width - 1, Math.floor(fx)));
    const y0 = Math.max(0, Math.min(height - 1, Math.floor(fy)));
    const x1 = Math.min(width - 1, x0 + 1);
    const y1 = Math.min(height - 1, y0 + 1);
    const tx = fx - x0;
    const ty = fy - y0;

    const i00 = (y0 * width + x0) * 4;
    const i10 = (y0 * width + x1) * 4;
    const i01 = (y1 * width + x0) * 4;
    const i11 = (y1 * width + x1) * 4;

    const w00 = (1 - tx) * (1 - ty);
    const w10 = tx * (1 - ty);
    const w01 = (1 - tx) * ty;
    const w11 = tx * ty;

    let r = rgba[i00] * w00 + rgba[i10] * w10 + rgba[i01] * w01 + rgba[i11] * w11;
    let g = rgba[i00 + 1] * w00 + rgba[i10 + 1] * w10 + rgba[i01 + 1] * w01 + rgba[i11 + 1] * w11;
    let b = rgba[i00 + 2] * w00 + rgba[i10 + 2] * w10 + rgba[i01 + 2] * w01 + rgba[i11 + 2] * w11;
    const a = (rgba[i00 + 3] * w00 + rgba[i10 + 3] * w10 + rgba[i01 + 3] * w01 + rgba[i11 + 3] * w11) / 255;

    if (invert) {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }
    return { r, g, b, a };
  };

  const collectGrid = (multiplier) => {
    const virtualTotal = (targetCount / activeFraction) * multiplier;
    const rows = Math.max(12, Math.round(Math.sqrt(virtualTotal / (aspect * 1.1547))));
    const cols = Math.max(12, Math.round(virtualTotal / rows));
    const pts = [];

    // Gentle sharpening without white-ringing halos
    const sharpenAmt = 0.14 + edgeBoost * 0.42;

    for (let r = 0; r < rows; r++) {
      const v = (r + 0.5) / rows;
      const fy = v * (height - 1);
      const py = Math.round(fy);
      const rowOffset = (r & 1) === 1 ? 0.5 : 0.0;

      for (let c = 0; c < cols; c++) {
        const u = (c + rowOffset + 0.25) / cols;
        if (u >= 1) continue;
        const fx = u * (width - 1);
        const px = Math.round(fx);

        const center = sampleBilinear(fx, fy);
        if (center.a < 0.15) continue;

        const lum = 0.299 * center.r + 0.587 * center.g + 0.114 * center.b;
        if (effectiveThreshold >= 0 && lum <= effectiveThreshold) continue;

        // Clean 3x3 local neighborhood average for mild clarity boost
        let sumR = 0, sumG = 0, sumB = 0, nCount = 0;
        for (let dy = -1; dy <= 1; dy++) {
          const ny = Math.max(0, Math.min(height - 1, py + dy));
          for (let dx = -1; dx <= 1; dx++) {
            const nx = Math.max(0, Math.min(width - 1, px + dx));
            const nIdx = (ny * width + nx) * 4;
            if (rgba[nIdx + 3] < 40) continue;
            let nr = rgba[nIdx];
            let ng = rgba[nIdx + 1];
            let nb = rgba[nIdx + 2];
            if (invert) {
              nr = 255 - nr;
              ng = 255 - ng;
              nb = 255 - nb;
            }
            sumR += nr;
            sumG += ng;
            sumB += nb;
            nCount++;
          }
        }

        let sr = center.r;
        let sg = center.g;
        let sb = center.b;
        if (nCount > 0) {
          sr = center.r + (center.r - sumR / nCount) * sharpenAmt;
          sg = center.g + (center.g - sumG / nCount) * sharpenAmt;
          sb = center.b + (center.b - sumB / nCount) * sharpenAmt;
        }

        // Natural color fidelity without blowing out highlights
        const avg = (sr + sg + sb) / 3;
        sr = avg + (sr - avg) * 1.12;
        sg = avg + (sg - avg) * 1.12;
        sb = avg + (sb - avg) * 1.12;

        sr = Math.pow(Math.max(0, Math.min(255, sr)) / 255, 0.96) * 255;
        sg = Math.pow(Math.max(0, Math.min(255, sg)) / 255, 0.96) * 255;
        sb = Math.pow(Math.max(0, Math.min(255, sb)) / 255, 0.96) * 255;

        pts.push({
          x: (u - 0.5) * worldW,
          y: centerY + (v - 0.5) * worldH,
          z: (lum / 255 - 0.5) * depthRelief,
          r: Math.max(0, Math.min(255, Math.round(sr))),
          g: Math.max(0, Math.min(255, Math.round(sg))),
          b: Math.max(0, Math.min(255, Math.round(sb))),
        });
      }
    }
    return { pts, cols, rows };
  };

  let grid = collectGrid(1.04);
  if (grid.pts.length < targetCount * 0.92 && grid.pts.length > 0) {
    const ratio = (targetCount * 1.05) / grid.pts.length;
    grid = collectGrid(1.04 * ratio);
  }
  const pts = grid.pts;
  const cellPitch = worldW / Math.max(12, grid.cols);
  const photoDotSize = Math.max(2.2, Math.min(7.4, cellPitch * 0.96));

  const positions = new Float32Array(targetCount * 3);
  const colors = new Uint8Array(targetCount * 3);

  if (pts.length === 0) {
    for (let k = 0; k < targetCount; k++) {
      const angle = (k / targetCount) * Math.PI * 2;
      positions[k * 3] = Math.cos(angle) * 90;
      positions[k * 3 + 1] = centerY + Math.sin(angle) * 65;
      positions[k * 3 + 2] = 0;
      colors[k * 3] = 244;
      colors[k * 3 + 1] = 114;
      colors[k * 3 + 2] = 182;
    }
    return { positions, colors, count: targetCount, photoDotSize };
  }

  const ratio = pts.length / targetCount;
  for (let k = 0; k < targetCount; k++) {
    const p = pts[Math.min(pts.length - 1, Math.floor(k * ratio))];
    positions[k * 3] = p.x;
    positions[k * 3 + 1] = p.y;
    positions[k * 3 + 2] = p.z;
    colors[k * 3] = p.r;
    colors[k * 3 + 1] = p.g;
    colors[k * 3 + 2] = p.b;
  }

  return { positions, colors, count: targetCount, photoDotSize };
}

function sampleSketchCloud(rgba, width, height, targetCount, options) {
  const {
    threshold = 10,
    edgeBoost = 0.55,
    depthRelief = 10,
    invert = false,
    maxWidth = 460,
    maxHeight = 300,
    centerY = -36,
  } = options;

  const totalPixels = width * height;
  const lum = new Float32Array(totalPixels);
  const alphaArr = new Float32Array(totalPixels);

  for (let i = 0; i < totalPixels; i++) {
    const idx = i * 4;
    const a = rgba[idx + 3] / 255;
    alphaArr[i] = a;
    if (a < 0.12) {
      lum[i] = 0;
      continue;
    }
    let r = rgba[idx];
    let g = rgba[idx + 1];
    let b = rgba[idx + 2];
    if (invert) {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }
    lum[i] = (0.299 * r + 0.587 * g + 0.114 * b) * a;
  }

  const weights = new Float32Array(totalPixels);
  let totalWeight = 0;

  for (let y = 0; y < height; y++) {
    const ym1 = y > 0 ? y - 1 : 0;
    const yp1 = y < height - 1 ? y + 1 : height - 1;
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      const l = lum[i];
      if (l <= threshold || alphaArr[i] < 0.15) continue;

      const xm1 = x > 0 ? x - 1 : 0;
      const xp1 = x < width - 1 ? x + 1 : width - 1;

      const tl = lum[ym1 * width + xm1];
      const tc = lum[ym1 * width + x];
      const tr = lum[ym1 * width + xp1];
      const ml = lum[y * width + xm1];
      const mr = lum[y * width + xp1];
      const bl = lum[yp1 * width + xm1];
      const bc = lum[yp1 * width + x];
      const br = lum[yp1 * width + xp1];

      const gx = -tl - 2 * ml - bl + tr + 2 * mr + br;
      const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
      const edge = Math.min(255, Math.sqrt(gx * gx + gy * gy) * 0.42);

      const normLum = (l - threshold) / Math.max(1, 255 - threshold);
      const normEdge = edge / 255;
      const w = Math.pow(normEdge, 0.78) * (0.45 + edgeBoost * 1.9) + Math.pow(normLum, 0.9) * (1 - edgeBoost) * 0.25;
      weights[i] = w;
      totalWeight += w;
    }
  }

  const positions = new Float32Array(targetCount * 3);
  const colors = new Uint8Array(targetCount * 3);

  if (totalWeight <= 0.0001) {
    for (let k = 0; k < targetCount; k++) {
      const angle = (k / targetCount) * Math.PI * 2;
      positions[k * 3] = Math.cos(angle) * 90;
      positions[k * 3 + 1] = centerY + Math.sin(angle) * 65;
      positions[k * 3 + 2] = 0;
      colors[k * 3] = 244;
      colors[k * 3 + 1] = 114;
      colors[k * 3 + 2] = 182;
    }
    return { positions, colors, count: targetCount };
  }

  const scale = targetCount / totalWeight;
  const chosenIndices = [];
  const candidatePool = [];
  let acc = 0;

  for (let y = 0; y < height; y++) {
    const reverse = (y & 1) === 1;
    for (let step = 0; step < width; step++) {
      const x = reverse ? width - 1 - step : step;
      const i = y * width + x;
      const w = weights[i];
      if (w <= 0) continue;
      candidatePool.push(i);
      acc += w * scale;
      if (acc >= 1) {
        chosenIndices.push(i);
        acc -= 1;
        if (acc > 2) acc = 1.25;
      }
    }
  }

  if (chosenIndices.length > targetCount) {
    const trimmed = new Array(targetCount);
    const ratio = chosenIndices.length / targetCount;
    for (let k = 0; k < targetCount; k++) {
      trimmed[k] = chosenIndices[Math.floor(k * ratio)];
    }
    chosenIndices.length = 0;
    for (let k = 0; k < targetCount; k++) chosenIndices.push(trimmed[k]);
  } else if (chosenIndices.length < targetCount && candidatePool.length > 0) {
    let seed = 1337;
    while (chosenIndices.length < targetCount) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      chosenIndices.push(candidatePool[seed % candidatePool.length]);
    }
  }

  const aspect = width / height;
  let worldW = maxWidth;
  let worldH = worldW / aspect;
  if (worldH > maxHeight) {
    worldH = maxHeight;
    worldW = worldH * aspect;
  }

  for (let k = 0; k < targetCount; k++) {
    const pxIndex = chosenIndices[k];
    const py = Math.floor(pxIndex / width);
    const px = pxIndex - py * width;
    const nx = (px + 0.5) / width - 0.5;
    const ny = (py + 0.5) / height - 0.5;
    const lNorm = lum[pxIndex] / 255;

    positions[k * 3] = nx * worldW;
    positions[k * 3 + 1] = centerY + ny * worldH;
    positions[k * 3 + 2] = (lNorm - 0.45) * depthRelief;

    const idx = pxIndex * 4;
    let r = rgba[idx];
    let g = rgba[idx + 1];
    let b = rgba[idx + 2];
    if (invert) {
      r = 255 - r;
      g = 255 - g;
      b = 255 - b;
    }

    const avg = (r + g + b) / 3;
    r = avg + (r - avg) * 1.28;
    g = avg + (g - avg) * 1.28;
    b = avg + (b - avg) * 1.28;

    const maxC = Math.max(r, g, b, 1);
    if (maxC < 120) {
      const lift = 120 / maxC;
      r *= lift;
      g *= lift;
      b *= lift;
    }

    colors[k * 3] = Math.max(0, Math.min(255, Math.round(r)));
    colors[k * 3 + 1] = Math.max(0, Math.min(255, Math.round(g)));
    colors[k * 3 + 2] = Math.max(0, Math.min(255, Math.round(b)));
  }

  return { positions, colors, count: targetCount };
}
