'use strict'

/*
 * The flat SVG badge shared by the coverage and the mutation-score badges.
 */

/** Shield colour bands -- green >= 80, amber >= 50, red below. */
function color (numericPct) {
  if (numericPct >= 80) return '#4c1'
  if (numericPct >= 50) return '#dfb317'
  return '#e05d44'
}

/**
 * A flat badge drawn with real <text> nodes, so the numbers stay readable in
 * a plain-text diff (unlike a vector-outline badge). The full breakdown rides
 * along in <title>/<desc>.
 */
function badge (label, val, fill, desc) {
  const charWidth = 6.5
  const labelWidth = Math.round(label.length * charWidth) + 10
  const valueWidth = Math.round(val.length * charWidth) + 10
  const width = labelWidth + valueWidth
  const labelX = labelWidth / 2
  const valueX = labelWidth + valueWidth / 2

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="20" role="img" aria-label="${label}: ${val}">
  <title>${desc}</title>
  <linearGradient id="g" x2="0" y2="100%">
    <stop offset="0" stop-color="#fff" stop-opacity=".08"/>
    <stop offset="1" stop-opacity=".08"/>
  </linearGradient>
  <clipPath id="r"><rect width="${width}" height="20" rx="3"/></clipPath>
  <g clip-path="url(#r)">
    <rect width="${labelWidth}" height="20" fill="#555"/>
    <rect x="${labelWidth}" width="${valueWidth}" height="20" fill="${fill}"/>
    <rect width="${width}" height="20" fill="url(#g)"/>
  </g>
  <g fill="#fff" text-anchor="middle" font-family="Verdana,Geneva,DejaVu Sans,sans-serif" font-size="11">
    <text x="${labelX}" y="14">${label}</text>
    <text x="${valueX}" y="14">${val}</text>
  </g>
</svg>
`
}

module.exports = { badge, color }
