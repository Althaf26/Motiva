import type { Prisma, ServiceAction } from '@prisma/client'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import { z } from 'zod'
import { today } from '@/lib/health'

export const yearSchema = z.string().regex(/^[1-9]\d{3}$/)
  .transform(Number)

export function yearBounds(year: number) {
  // serviceDate is a DATE, loggedAt a timestamp with time zone.
  const start = Date.UTC(year, 0, 1)
  const end = Date.UTC(year + 1, 0, 1)
  const offset = 7 * 3600_000
  return {
    serviceDate: { gte: new Date(start), lt: new Date(end) },
    loggedAt: { gte: new Date(start - offset), lt: new Date(end - offset) }
  }
}

type CostRow = { serviceDate: Date; totalCost: bigint }
type DistanceRow = { loggedAt: Date; deltaKm: Prisma.Decimal }

export function annualCost(year: number, records: CostRow[], readings: DistanceRow[]) {
  const range = yearBounds(year)
  const data = Array.from({length: 12}, () => ({count: 0, cost: BigInt(0), units: 0}))
  for (const row of records) {
    if (row.serviceDate < range.serviceDate.gte || row.serviceDate >= range.serviceDate.lt) continue
    const m = data[row.serviceDate.getUTCMonth()]
    m.count++
    m.cost += row.totalCost
  }
  for (const row of readings) {
    if (row.loggedAt < range.loggedAt.gte || row.loggedAt >= range.loggedAt.lt) continue
    const m = data[new Date(+row.loggedAt + 7 * 3600_000).getUTCMonth()]
    // Signed deltas include corrections to estimates. Keep integer units while summing.
    m.units += Math.round(Number(row.deltaKm) * 100)
  }

  function summarize({count, cost, units}: typeof data[number]) {
    const distanceKm = Math.max(0, units) / 100
    const totalCost = Number(cost)
    if (!Number.isSafeInteger(totalCost)) throw new RangeError('Total biaya di luar rentang angka yang aman.')
    return {
      serviceCount: count,
      totalCost,
      distanceKm,
      costPerKm: distanceKm > 0 ? Math.round(totalCost / distanceKm * 100) / 100 : null
    }
  }

  const all = data.reduce((a, m) => ({
    count: a.count + m.count,
    cost: a.cost + m.cost,
    units: a.units + m.units
  }))
  return { year, ...summarize(all), months: data.map((m, i) => ({ month: i + 1, ...summarize(m) })) }
}

export const bookSelect = {
  nickname: true, brand: true, model: true, year: true, plateNumber: true, currentOdometer: true, odometerKnown: true,
  serviceRecords: {
    orderBy: [{ serviceDate: 'desc' }, { writeOrder: 'desc' }],
    select: {
      serviceDate: true, workshopNameSnapshot: true, isVerifiedPartner: true,
      odometerAtService: true, totalCost: true, notes: true,
      items: {
        orderBy: [{ componentNameSnapshot: 'asc' }, { id: 'asc' }],
        select: { componentNameSnapshot: true, action: true, itemCost: true, partBrand: true }
      }
    }
  }
} satisfies Prisma.VehicleSelect

type Book = Prisma.VehicleGetPayload<{select: typeof bookSelect}>
const actionLabel: Record<ServiceAction, string> = {
  replace: 'Ganti', inspect: 'Periksa', adjust: 'Setel', clean: 'Bersihkan'
}
const fmt = new Intl.NumberFormat('id-ID')
const dateFmt = new Intl.DateTimeFormat('id-ID', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC'
})
const money = (value: bigint) => 'Rp' + fmt.format(value)

/** Server-side A4 service book. No third-party rendering API, route coordinates or QR tokens. */
export async function serviceBook(vehicle: Book) {
  const pdf = await PDFDocument.create()
  pdf.setTitle('Buku servis Motiva')
  pdf.setCreator('Motiva')
  const plain = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const supported = new Set(plain.getCharacterSet())
  const clean = (value: string) => Array.from(value.normalize('NFC').replace(/\s+/gu, ' '),
    c => supported.has(c.codePointAt(0)!) ? c : '?').join('')
  const ink = rgb(.08, .13, .14), gray = rgb(.3, .36, .39), lime = rgb(.75, .97, .35)
  const edge = rgb(.83, .86, .87)
  const width = 595, height = 842, left = 38, right = width - left
  const full = right - left
  let page = pdf.addPage([width, height]), y = 0

  function text(value: string, x: number, yy: number, size = 10, strong = false, color = ink, alignRight = false) {
    const font = strong ? bold : plain
    const line = clean(value)
    page.drawText(line, {x: alignRight ? x - font.widthOfTextAtSize(line, size) : x, y: yy, font, size, color})
  }
  function rule(yy: number) {
    page.drawLine({start:{x:left,y:yy},end:{x:right,y:yy},thickness:.6,color:edge})
  }
  function header() {
    page.drawRectangle({x:0, y:height-68, width, height:68, color:ink})
    text('Motiva', left, height-44, 24, true, lime)
    text('BUKU SERVIS', right, height-40, 12, true, rgb(1,1,1), true)
    y = height - 96
  }
  function reserve(lines: number) {
    if (y - lines * 15 < 44) {
      page = pdf.addPage([width, height])
      header()
      return true
    }
    return false
  }
  function wrap(value: string, maxWidth: number, size: number, strong: boolean) {
    const font = strong ? bold : plain
    const out: string[] = []
    for (const paragraph of value.split(/\r?\n/)) {
      let line = ''
      for (const word of clean(paragraph).split(' ')) {
        const next = line ? line + ' ' + word : word
        if (font.widthOfTextAtSize(next, size) <= maxWidth) { line = next; continue }
        if (line) out.push(line)
        line = ''
        for (const c of word) {
          if (font.widthOfTextAtSize(line + c, size) > maxWidth) { out.push(line); line = '' }
          line += c
        }
      }
      if (line) out.push(line)
    }
    return out
  }
  header()
  for (const line of wrap(vehicle.nickname, full, 16, true)) {
    text(line, left, y, 16, true); y -= 19
  }
  const model = [vehicle.brand, vehicle.model, vehicle.year].filter(Boolean).join(' ')
  const detail = [model, vehicle.plateNumber, vehicle.odometerKnown === false ? 'Odometer belum diketahui' : fmt.format(Number(vehicle.currentOdometer)) + ' km'].filter(Boolean).join('  /  ')
  for (const line of wrap(detail, full, 10, false)) { text(line, left, y, 10, false, gray); y -= 15 }
  y -= 6
  text(fmt.format(vehicle.serviceRecords.length) + ' catatan servis', left, y, 11, true)
  const total = vehicle.serviceRecords.reduce((n, r) => n + r.totalCost, BigInt(0))
  text('Total  ' + money(total), right, y, 11, true, ink, true)
  y -= 24
  if (!vehicle.serviceRecords.length) text('Belum ada catatan servis untuk motor ini.', left, y, 11, false, gray)

  for (const r of vehicle.serviceRecords) {
    const title = dateFmt.format(r.serviceDate) + '  /  ' + fmt.format(Number(r.odometerAtService)) + ' km'
    const shop = (r.workshopNameSnapshot || 'Servis mandiri') + (r.isVerifiedPartner ? '  /  Mitra terverifikasi' : '')
    const shopLines = wrap(shop, full, 10, false)
    reserve(4 + shopLines.length)
    rule(y + 8)
    y -= 10
    text(title, left, y, 11, true)
    text(money(r.totalCost), right, y, 11, true, ink, true)
    y -= 16
    for (const line of shopLines) { text(line, left, y, 10, false, gray); y -= 14 }
    y -= 3
    function row(line: string, price?: string, note = false) {
      if (reserve(1)) { text(title + '  /  lanjutan', left, y, 11, true); y -= 20 }
      text(line, left + 10, y, 10, false, note ? gray : ink)
      if (price) text(price, right, y, 10, false, gray, true)
      y -= 14
    }
    for (const item of r.items) {
      const label = actionLabel[item.action] + ' ' + item.componentNameSnapshot + (item.partBrand ? ' (' + item.partBrand + ')' : '')
      wrap(label, full-145, 10, false).forEach((line,i) => row(line, i===0 && item.itemCost>0 ? money(item.itemCost) : undefined))
    }
    if (r.notes) for (const line of wrap('Catatan  /  ' + r.notes, full-10, 10, false)) row(line, undefined, true)
    y -= 18
  }
  const printed = dateFmt.format(new Date(today() + 'T00:00:00Z'))
  const pages = pdf.getPages()
  pages.forEach((p, i) => {
    page = p
    rule(43)
    text('Motiva  /  ' + printed, left, 25, 9, false, gray)
    text((i+1) + ' / ' + pages.length, right, 25, 9, false, gray, true)
  })
  return pdf.save()
}
