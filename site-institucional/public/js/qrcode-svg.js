// Minimal pure-JS QR Code SVG generator (ISO/IEC 18004 Byte mode, ECC-M, Versions 1-6)
// Zero external dependencies — renders crisp black modules over a pure white quiet zone.
(function (global) {
  'use strict';

  const GF_EXP = new Uint8Array(512);
  const GF_LOG = new Uint8Array(256);
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];

  function gfMul(a, b) {
    return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  }

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, ecLen) {
    const gen = rsGenerator(ecLen);
    const res = new Uint8Array(ecLen);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[ecLen - 1] = 0;
      for (let j = 0; j < ecLen; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return res;
  }

  // ECC Level M tables for Versions 1..6: [totalCodewords, ecPerBlock, numBlocks, alignPositions]
  const VERSIONS_M = {
    1: { total: 26, ecPerBlock: 10, blocks: 1, align: [] },
    2: { total: 44, ecPerBlock: 16, blocks: 1, align: [6, 18] },
    3: { total: 70, ecPerBlock: 26, blocks: 1, align: [6, 22] },
    4: { total: 100, ecPerBlock: 18, blocks: 2, align: [6, 26] },
    5: { total: 134, ecPerBlock: 24, blocks: 2, align: [6, 30] },
    6: { total: 172, ecPerBlock: 16, blocks: 4, align: [6, 34] },
  };

  function encodeQR(text) {
    const bytes = new TextEncoder().encode(text);
    let version = 0;
    for (let v = 1; v <= 6; v++) {
      const cfg = VERSIONS_M[v];
      const dataCap = cfg.total - cfg.ecPerBlock * cfg.blocks;
      if (bytes.length + 2 <= dataCap) {
        version = v;
        break;
      }
    }
    if (!version) throw new Error('Text too long for QR version 1-6');

    const cfg = VERSIONS_M[version];
    const dataCap = cfg.total - cfg.ecPerBlock * cfg.blocks;
    const bits = [];
    const pushBits = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1);
    };

    pushBits(0b0100, 4); // Byte mode
    pushBits(bytes.length, 8);
    for (const b of bytes) pushBits(b, 8);
    const maxBits = dataCap * 8;
    for (let i = 0; i < 4 && bits.length < maxBits; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);

    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = (byte << 1) | bits[i + j];
      data.push(byte);
    }
    const padBytes = [0xec, 0x11];
    let p = 0;
    while (data.length < dataCap) {
      data.push(padBytes[p % 2]);
      p++;
    }

    // Split into blocks & compute Reed-Solomon EC
    const baseBlockLen = Math.floor(dataCap / cfg.blocks);
    const extraBlocks = dataCap % cfg.blocks;
    const dataBlocks = [];
    const ecBlocks = [];
    let offset = 0;
    for (let b = 0; b < cfg.blocks; b++) {
      const len = baseBlockLen + (b >= cfg.blocks - extraBlocks ? 1 : 0);
      const block = data.slice(offset, offset + len);
      offset += len;
      dataBlocks.push(block);
      ecBlocks.push(Array.from(rsRemainder(block, cfg.ecPerBlock)));
    }

    const codewords = [];
    const maxDataLen = baseBlockLen + (extraBlocks > 0 ? 1 : 0);
    for (let i = 0; i < maxDataLen; i++) {
      for (let b = 0; b < cfg.blocks; b++) {
        if (i < dataBlocks[b].length) codewords.push(dataBlocks[b][i]);
      }
    }
    for (let i = 0; i < cfg.ecPerBlock; i++) {
      for (let b = 0; b < cfg.blocks; b++) codewords.push(ecBlocks[b][i]);
    }

    const size = version * 4 + 17;
    const grid = Array.from({ length: size }, () => new Int8Array(size)); // 0 empty, 1 dark, -1 light
    const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

    const setMod = (r, c, dark) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      grid[r][c] = dark ? 1 : -1;
      isFunc[r][c] = 1;
    };

    const drawFinder = (r0, c0) => {
      for (let r = -1; r <= 7; r++) {
        for (let c = -1; c <= 7; c++) {
          const inBox = r >= 0 && r <= 6 && c >= 0 && c <= 6;
          const border = r === 0 || r === 6 || c === 0 || c === 6;
          const center = r >= 2 && r <= 4 && c >= 2 && c <= 4;
          setMod(r0 + r, c0 + c, inBox && (border || center));
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);

    // Alignment patterns
    for (const r of cfg.align) {
      for (const c of cfg.align) {
        if (isFunc[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            setMod(r + dr, c + dc, dark);
          }
        }
      }
    }

    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      if (!isFunc[6][i]) setMod(6, i, i % 2 === 0);
      if (!isFunc[i][6]) setMod(i, 6, i % 2 === 0);
    }

    // Dark module & reserve format info
    setMod(size - 8, 8, true);
    for (let i = 0; i < 9; i++) {
      if (i !== 6) { isFunc[8][i] = 1; isFunc[i][8] = 1; }
    }
    for (let i = size - 8; i < size; i++) {
      isFunc[8][i] = 1;
      isFunc[i][8] = 1;
    }

    // Place data bits (mask 0: (r + c) % 2 === 0)
    const allBits = [];
    for (const cw of codewords) {
      for (let i = 7; i >= 0; i--) allBits.push((cw >>> i) & 1);
    }
    let bitIdx = 0;
    let upward = true;
    for (let col = size - 1; col >= 1; col -= 2) {
      if (col === 6) col--;
      for (let i = 0; i < size; i++) {
        const r = upward ? size - 1 - i : i;
        for (let dx = 0; dx < 2; dx++) {
          const c = col - dx;
          if (!isFunc[r][c]) {
            const bit = bitIdx < allBits.length ? allBits[bitIdx++] : 0;
            const masked = ((r + c) % 2 === 0) ? (bit ^ 1) : bit;
            grid[r][c] = masked ? 1 : -1;
          }
        }
      }
      upward = !upward;
    }

    // Format bits for ECC Level M (00) + Mask 0 (000) -> 00000 -> BCH + XOR 0x5412 = 0x5412
    const fmt = 0x5412;
    for (let i = 0; i < 15; i++) {
      const dark = ((fmt >>> i) & 1) === 1;
      // Copy 1
      if (i < 6) grid[i][8] = dark ? 1 : -1;
      else if (i < 8) grid[i + 1][8] = dark ? 1 : -1;
      else grid[size - 15 + i][8] = dark ? 1 : -1;
      // Copy 2
      if (i < 8) grid[8][size - 1 - i] = dark ? 1 : -1;
      else if (i < 9) grid[8][15 - i] = dark ? 1 : -1;
      else grid[8][14 - i] = dark ? 1 : -1;
    }

    return { size, grid };
  }

  function renderQrSvg(text, quietZone = 4) {
    const { size, grid } = encodeQR(text);
    const total = size + quietZone * 2;
    let d = '';
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (grid[r][c] === 1) {
          d += `M${c + quietZone},${r + quietZone}h1v1h-1z`;
        }
      }
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" role="img" aria-label="QR Code para ${text.replace(/"/g, '')}" shape-rendering="crispEdges"><rect width="${total}" height="${total}" fill="#FFFFFF"/><path d="${d}" fill="#000000"/></svg>`;
  }

  global.renderDoutorasQrSvg = renderQrSvg;
})(typeof window !== 'undefined' ? window : globalThis);
