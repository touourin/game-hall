type Paint = string | CanvasGradient

// Stable particle positions and skyline across repaints and resize events.
function randomAt(n: number) {
  const a = Math.sin(n * 511.237 + 309.1) * 46773.73
  return a - Math.floor(a)
}
const tau = 2 * Math.PI
function brush(c: CanvasRenderingContext2D) {
  const fill = (x: number, y: number, w: number, h: number, color: Paint) => {
    c.fillStyle = color
    c.fillRect(x, y, w, h)
  }
  const oval = (x: number, y: number, rx: number, ry: number, color: Paint, rot = 0) => {
    c.beginPath()
    c.ellipse(x, y, rx, ry, rot, 0, tau)
    c.fillStyle = color
    c.fill()
  }
  const gradient = (x: number, y: number, x2: number, y2: number, colors: string[]) => {
    const g = c.createLinearGradient(x, y, x2, y2)
    colors.forEach((v, i) => g.addColorStop(i / (colors.length - 1), v))
    return g
  }
  const shine = (x: number, y: number, r: number, color: string) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    g.addColorStop(0, color)
    g.addColorStop(1, color.slice(0, 7) + '00')
    oval(x, y, r, r, g)
  }
  return { fill, gradient, shine }
}

// A few soft, drifting banks of mist just above the waterline.
export function drawMist(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const { shine } = brush(c)
  c.clearRect(0, 0, w, h)
  c.save()
  c.scale(1, 0.12)
  for (let i = 0; i < 9; i++) {
    const x = w * (0.18 + randomAt(i) * 0.36 + 0.085 * Math.sin(0.17 * t + i))
    const y = h * (0.59 + randomAt(i + 38) * 0.22)
    shine(x, y / 0.12, w * 0.16, '#cadff51b')
  }
  c.restore()
}

export function drawSkyline(c: CanvasRenderingContext2D, w: number, h: number) {
  const { fill, gradient } = brush(c)
  fill(
    0,
    0,
    w,
    h,
    gradient(0, 0, 0, h, ['#120e33', '#342484', '#8b43cb', '#f86b9b', '#ff996d', '#3f256e']),
  )
  const x = Math.round(w * 0.752),
    y = Math.round(h * 0.548),
    r = Math.round(Math.min(w * 0.147, h * 0.373))
  const sun = gradient(0, y - r, 0, y + r, ['#fff3bc', '#ffb576', '#ff5379'])
  for (let j = -r; j <= r; j++) {
    if (j > 0 && (j % 5 === 0 || (j > r * 0.55 && j % 5 === 1))) continue
    const dx = Math.round(Math.sqrt(r * r - j * j))
    fill(x - dx, y + j, 2 * dx, 1, sun)
  }
  for (let i = 0; i < 37; i++) {
    const u = Math.round(w * randomAt(i)),
      v = Math.round(h * (0.27 + 0.42 * randomAt(i + 100)))
    const s = Math.round(randomAt(70 + i) * 14)
    fill(u, v, s * 2, 1, '#ffb3d86b')
    fill(u + s, v - 1, (s * 0.68) | 0, 1, '#ffa0d15b')
  }
  for (let l = 0; l < 3; l++) {
    for (let x = 0; x < w;) {
      const n = 40 * l + x,
        z = randomAt(n + 141),
        b = 5 + Math.round(z * 13)
      const dy = x / w - 0.74
      const top = Math.round(
        h * (0.94 - 0.22 * randomAt(n + 61) - 0.113 * (2 - l) - 0.18 * Math.min(1, Math.abs(dy) * 4)),
      )
      const a = ['#7935a8', '#48247f', '#20164f'][l],
        s = ['#a445ad', '#7642bb', '#392775'][l]
      const d = 2 + Math.floor(b * 0.2)
      fill(x, top, b, h - top, a)
      fill(x, top, d, h - top, s)
      fill(x + 2, top - 3, b - 4, 3, a)
      if (z > 0.53) {
        fill(x + d, top - 11, 1, 9, a)
        fill(x + d, top - 12, 1, 1, '#ffc3d7')
      }
      for (let j = top + 3; j < h; j += 3)
        for (let u = x + d + 1; u < x + b - 1; u += 3) {
          if (randomAt(u * 38 + j * 7) < 0.36)
            fill(
              u,
              j,
              1,
              1,
              [
                ['#e982aa', '#e982aa'],
                ['#9b5cec', '#fd84bf'],
                ['#65c9ff', '#9a63fa'],
              ][l][(u + j) % 2],
            )
        }
      if (z > 0.38 && l === 2) fill(x, top, 1, 7, z > 0.8 ? '#ef70ea' : '#4a8bff')
      x += b + 1
    }
  }
  const haze = c.createLinearGradient(0, 0, w, 0)
  haze.addColorStop(0, '#141039f7')
  haze.addColorStop(0.22, '#1b1443de')
  haze.addColorStop(0.55, '#21154112')
  haze.addColorStop(1, '#21154100')
  fill(0, 0, w, h, haze)
}
export function drawArena(c: CanvasRenderingContext2D, w: number, h: number, t: number) {
  const { fill, shine } = brush(c),
    floor = Math.floor(h * (w / h < 2.45 ? 0.68 : 0.76))
  for (let i = 0; i < w * 0.227; i++) {
    const x = (w * randomAt(i + 7)) | 0,
      y = (h * 0.54 * randomAt(i + 21)) | 0
    if (y < h * 0.18 || x < w * 0.4) continue
    c.globalAlpha = 0.6 + 0.38 * Math.sin(i * 3 + t * 2.8)
    fill(x, y, 1, 1, '#ffeaee')
    if (i % 6 === 0) {
      fill(x - 1, y, 3, 1, '#fff')
      fill(x, y - 1, 1, 3, '#fff')
    }
  }
  c.globalAlpha = 1
  const k = Math.max(1, Math.round(Math.min(w / 115, h / 36))),
    mid = Math.round(w * 0.751)
  const left = mid - Math.floor(w * 0.222),
    right = mid + Math.floor(w * 0.206)
  for (let x = left; x < right; x += 8) {
    const n = x - left
    fill(x, floor, 8, 9, '#0d0b30')
    fill(x, floor, 8, 1, '#fff8db')
    fill(x, floor + 1, 8, 2, '#ff58b8')
    fill(x, floor + 3, 7, 1, '#8e42ff')
    fill(x + 1, floor + 5, 6, 2, '#463280')
    fill(x + 2, floor + 6, 3, 1, '#7252eb')
    if (n % 32 === 0) {
      fill(x, floor + 9, 8, 4, '#221456')
      fill(x + 1, floor + 9, 2, 4, '#463280')
    }
  }
  // Approach, collide, then separate over a 4.8 s loop.
  const p = t % 4.8
  const hit =
    p < 1.9 ? 0 : p < 2.35 ? ((p - 1.9) / 0.45) ** 2 : p < 2.92 ? (1 - (p - 2.35) / 0.57) ** 2 : 0
  const gap = Math.round(w * 0.108 * (1 - hit) + 6 * k * hit)
  function sprite(rightSide: boolean) {
    const col = rightSide
      ? ['#140e34', '#ff5982', '#ffac90', '#be3068', '#fff9dd']
      : ['#14143a', '#37e9e2', '#bafff7', '#1667bd', '#fbffff']
    const jumpTime = rightSide ? (p - 2.33) / 0.69 : (p - 0.1) / 0.95
    const hop = jumpTime > 0 && jumpTime < 1 ? 4 * jumpTime * (1 - jumpTime) : 0
    const x = mid + (rightSide ? gap : -gap),
      y = floor - Math.round(hop * h * 0.179)
    fill(x - 6 * k, floor - 1, 12 * k, 1, '#582665')
    c.save()
    c.translate(x, y)
    c.scale(rightSide ? -k : k, k)
    const rows = [
      '  00    00  ',
      ' 0220000220 ',
      ' 0212222110 ',
      '021111111110',
      '011100000000',
      '011044444440',
      '011040440440',
      '031044444440',
      ' 0310000000 ',
      '  03333330  ',
      '  00   00   ',
    ]
    for (let j = 0; j < rows.length; j++)
      for (let i = 0; i < 12; i++) {
        const v = rows[j][i]
        if (v === ' ') continue
        fill(i - 6, j - rows.length, 1, 1, col[+v])
      }
    if (hit > 0.15) {
      fill(-9, -7, 2, 1, col[1])
      fill(-10, -4, 3, 1, col[2])
    }
    c.restore()
    const py = y - 11 * k - 6 - Math.round(Math.sin(t * 3) * 1.25)
    fill(x - 2, py, 5, 1, col[2])
    fill(x - 1, py + 1, 3, 1, col[2])
    fill(x, py + 2, 1, 1, col[2])
  }
  sprite(false)
  sprite(true)
  if (p > 2.31 && p < 2.78) {
    const r = (p - 2.31) / 0.47
    shine(mid, floor - 6 * k, 22 * (1 - r), '#ffefb8df')
    for (let i = 0; i < 15; i++)
      fill(
        Math.round(mid + Math.cos(i * 1.88) * r * 21),
        Math.round(floor - 7 * k + Math.sin(i * 1.88) * r * 21),
        2,
        2,
        i % 2 ? '#ffea77' : '#fffcf7',
      )
  }
  for (let i = 0; i < 3; i++) {
    const x = mid + (i - 1) * 8,
      y = Math.round(h * 0.33 + Math.sin(t * 3 + i))
    fill(x - 1, y, 3, 5, '#f99228')
    fill(x - 2, y + 1, 5, 3, '#ffbb44')
    fill(x - 1, y, 2, 4, '#ffea5e')
    fill(x - 1, y + 1, 1, 2, '#fffede')
  }
}
