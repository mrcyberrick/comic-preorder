/**
 * import-shipment — admin-only Edge Function: PREVIEW and APPLY a week's
 * distributor shipment invoices (F131, first slice;
 * docs/self-service-shipment-upload.md).
 *
 * Request body:
 *   { mode: 'preview', files: [{ name, text }], include_rows?: boolean }
 *   { mode: 'apply',   files: [{ name, text }], plan_hash: string }
 *
 * PREVIEW (session S1) reads only. APPLY (session S3) re-reads the same files,
 * rebuilds the plan, and refuses with 409 unless its hash equals the one the
 * preview returned, so a week that changed under the admin is never written
 * blind. The only write in this file is ONE call to the SQL function
 * apply_weekly_shipment (docs/sql/2026-12-12-apply-weekly-shipment.sql), which
 * does the whole week in a single transaction and is executable by the service
 * role only, plus one usage_events row. Once the week is written, APPLY runs
 * the import scripts' Step 9 for this shop (session S4): the arrival pre-flight
 * (F115, with F180's keep rule) and then auto_fulfill_past_on_sale. A failure
 * there never undoes the week: the shipment rows are already saved and Step 9
 * can be run again at any time (here, or by the import script).
 *
 * `apply_available: true` in a preview answer is what tells the page it may
 * show an Apply button. A deployment without the apply mode never sends it.
 *
 * Auth: in-body, as convert-paper-customer does for its admin modes. The
 * caller's token is checked with /auth/v1/user, then that user's own profile
 * must be an admin. THE SHOP COMES FROM THAT PROFILE ONLY: a tenant_id in the
 * request body is never read. Deployed with --no-verify-jwt (decision D6).
 *
 * TWO COPIES OF THE SHIPMENT PARSER (plan § 3.6). The code between the PARSER
 * markers is a port of the import scripts (comic-preorder-scripts, import.js
 * and import-staging.js): normalizeShipment, isLunarShipmentPromo, cleanText,
 * parsePrice, parseDate, shipmentIdFromFirstLine, findDuplicateShipmentFiles,
 * buildCatalogIdMap, buildLunarShipmentRows and buildPrhShipmentRows.
 * ANY CHANGE TO SHIPMENT PARSING, MATCHING OR ROW BUILDING IS MADE IN BOTH
 * PLACES IN THE SAME SESSION, AND playwright/shipment-upload-parity.mjs
 * (scripts folder) IS RUN.
 *
 * Where this copy differs from the CLI on purpose:
 *   - a file that is empty, unrecognised, has no books or repeats another
 *     stops the whole preview (the CLI only warns about a 0-row file);
 *   - an on-sale date that is not a real YYYY-MM-DD date stops the preview
 *     (the CLI would send it to the database);
 *   - a failed database read is an error (the CLI warns and carries on, which
 *     would show matched titles as unmatched);
 *   - a code or barcode holding anything but letters, digits, - and _ is sent
 *     to the database as a quoted literal;
 *   - Step 9 returns counts only, never titles or customers (the script prints
 *     them), and if the arrival check cannot finish it does NOT close the
 *     reservations: closing is what makes an unmarked title look as if it
 *     arrived, so the check must run first. The script closes them anyway.
 *
 * A SECOND COPY, FOR STEP 9: the code between the STEP 9 markers ports
 * classifyArrivalOutcomes, planArrivalOutcomeWrites, arrivalOutcomePatchUrl,
 * writeArrivalOutcomes and the title count from import.js / import-staging.js
 * (reportUnverifiedFulfillments, and the auto_fulfill_past_on_sale call in
 * main). ANY CHANGE TO HOW THE IMPORT CLASSIFIES OR WRITES ARRIVAL OUTCOMES IS
 * MADE IN BOTH PLACES IN THE SAME SESSION, AND playwright/shipment-upload-s4-logic.mjs
 * (scripts folder) IS RUN.
 *
 * Privacy: invoices carry the shop's costs. Nothing from a file is ever logged:
 * not its text, not a row, not a price, not a parser error message (csv-parse
 * quotes the offending value). Errors name the file and the line number. The
 * usage event this function writes holds counts, dates and invoice numbers only.
 *
 * Required env vars: SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY.
 */

import { parse } from 'npm:csv-parse@5.6.0/sync'

const MAX_FILES       = 20
const MAX_TOTAL_BYTES = 2 * 1024 * 1024
// The JSON envelope escapes quotes and line ends, so the raw request can be a
// few times the size of the file text it carries.
const MAX_BODY_BYTES  = 4 * MAX_TOTAL_BYTES
const MAX_NAME_LENGTH = 255
const PAGE_SIZE       = 1000

const TOO_BIG = `That is too much to read at once: at most ${MAX_FILES} files and 2 MB in total.`

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200): Response {
  return Response.json(body, { status, headers: corsHeaders })
}

// ── PARSER: port of the import scripts — BEGIN ───────────────────────────────

const PRH_IMAGE_PREFIX   = 'https://images.penguinrandomhouse.com/cover/'
const LUNAR_IMAGE_PREFIX = 'https://media.lunardistribution.com/images/covers/large/'
const LUNAR_IMAGE_SUFFIX = '.jpg'

type CsvRow = Record<string, string | undefined>

type ShipmentRow = {
  distributor:  'PRH' | 'Lunar'
  item_code:    string | null
  upc:          string | null
  cover_url:    string
  title:        string | null
  price_usd:    number | null
  quantity:     number
  on_sale_date: string | null
}

type CatalogRow = {
  id: string
  upc?: string | null
  isbn?: string | null
  item_code?: string | null
  price_usd?: number | null
}

type BuiltRow = ShipmentRow & { catalog_id: string | null; tenant_id: string }

function parseDate(str: string | undefined): string | null {
  if (!str || str.trim() === '') return null
  const parts = str.trim().split('/')
  if (parts.length === 3) {
    const [m, d, y] = parts
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(str.trim())) return str.trim()
  return null
}

function parsePrice(str: string | undefined): number | null {
  if (!str || str.trim() === '') return null
  const n = parseFloat(str.replace(/[^0-9.]/g, ''))
  return isNaN(n) ? null : n
}

function cleanText(str: string | undefined): string | null {
  if (!str) return null
  return str
    .replace(/&amp;/g, '&')
    .replace(/&nbsp;/g, ' ')
    .replace(/&eacute;/g, 'é')
    .replace(/&ndash;/g, '–')
    .replace(/&mdash;/g, '—')
    .replace(/<[^>]+>/g, '')
    .trim() || null
}

// F172: a Lunar code-invoice row is a promo/freebie (never loaded) when its
// Retail is 0 or unusable, or when its Total or Discounted Price is present and
// parses to exactly 0.
function isLunarShipmentPromo(r: CsvRow): boolean {
  const retail = parsePrice(r['Retail'])
  if (!(retail! > 0)) return true
  return parsePrice(r['Total']) === 0 || parsePrice(r['Discounted Price']) === 0
}

// A line csv-parse could not read. Carries the line number only: the library's
// own message quotes file contents.
class UnreadableLine extends Error {
  line: number | null
  constructor(line: number | null) { super('unreadable line'); this.line = line }
}

// The CLI's csv-parse call, plus a note of each record's line in the file.
function parseBlock(lines: string[], skip: number) {
  const lineNumbers = new Map<CsvRow, number>()
  try {
    const rows = parse(lines.slice(skip).join('\n'), {
      columns: true, skip_empty_lines: true, bom: false, relax_quotes: true,
      on_record: (record: CsvRow, context: { lines: number }) => {
        lineNumbers.set(record, skip + context.lines)
        return record
      },
    }) as CsvRow[]
    return { rows, lineOf: (r: CsvRow) => lineNumbers.get(r) ?? 0 }
  } catch (err) {
    const at = (err as { lines?: number }).lines
    throw new UnreadableLine(typeof at === 'number' ? skip + at : null)
  }
}

type Normalized = {
  format:      'delivery' | 'code' | null   // Format A | Format B | unknown
  distributor: 'PRH' | 'Lunar' | null
  number:      string | null                // delivery or shipment number
  rows:        ShipmentRow[]
  rowLines:    number[]                     // rows[i] came from this file line
  promos:      number
}

// The CLI takes a path; this takes the file's text. Same format detection,
// filters and row shape.
function normalizeShipment(text: string): Normalized {
  const clean     = text.replace(/^﻿/, '')          // strip BOM before detection
  const lines     = clean.split(/\r?\n/)
  const firstLine = lines[0]?.trim() || ''

  // ── Format A: PRH delivery invoice ───────────────────────
  if (firstLine.toLowerCase().startsWith('delivery number')) {
    const deliveryNum = lines[0]?.split(',')[1]?.trim() || ''
    const { rows, lineOf } = parseBlock(lines, 9)
    const kept = rows.filter(r => r['ISBN']?.trim() && r['Title']?.trim() && r['On Sale']?.trim())

    const normalized = kept.map((r): ShipmentRow => {
      const upc = r['ISBN']!.trim()
      return {
        distributor:  'PRH',
        item_code:    null,
        upc,
        cover_url:    PRH_IMAGE_PREFIX + upc,
        title:        cleanText(r['Title']),
        price_usd:    null,
        quantity:     parseInt(r['Quantity']!) || 1,
        on_sale_date: r['On Sale']!.trim(),
      }
    })

    return { format: 'delivery', distributor: 'PRH', number: deliveryNum || null,
             rows: normalized, rowLines: kept.map(lineOf), promos: 0 }
  }

  // ── Format B: Lunar code invoice ─────────────────────────
  if (/^\d+$/.test(firstLine)) {
    const shipmentNum = firstLine
    const { rows, lineOf } = parseBlock(lines, 4)

    const all    = rows.filter(r => r['Code']?.trim() && r['Title']?.trim())
    const promos = all.filter(isLunarShipmentPromo)
    const kept   = all.filter(r => !isLunarShipmentPromo(r))

    const normalized = kept.map((r): ShipmentRow => {
      const code = r['Code']!.trim()
      return {
        distributor:  'Lunar',
        item_code:    code,
        upc:          r['UPC']?.trim() || null,
        cover_url:    LUNAR_IMAGE_PREFIX + code + LUNAR_IMAGE_SUFFIX,
        title:        cleanText(r['Title']),
        price_usd:    parsePrice(r['Retail']),
        quantity:     parseInt(r['Qty']!) || 1,
        on_sale_date: parseDate(r['In-Store Date']),
      }
    })

    return { format: 'code', distributor: 'Lunar', number: shipmentNum,
             rows: normalized, rowLines: kept.map(lineOf), promos: promos.length }
  }

  return { format: null, distributor: null, number: null, rows: [], rowLines: [], promos: 0 }
}

// The delivery/shipment number on a file's first line, tagged by format so a
// Format A number can never collide with a Format B one. null = unrecognised.
function shipmentIdFromFirstLine(firstLine: string): string | null {
  const line = (firstLine || '').replace(/^﻿/, '').trim()
  if (line.toLowerCase().startsWith('delivery number')) {
    const n = line.split(',')[1]?.trim()
    return n ? `A:${n}` : null
  }
  if (/^\d+$/.test(line)) return `B:${line}`
  return null
}

type FileEntry = { path: string; id: string | null }
type Repeat    = { path: string; of: string; by: 'delivery number' | 'path' }

// entries: [{ path, id }] in the order given. Returns one record per file that
// repeats an EARLIER file, either by path (here: file name) or by number.
function findDuplicateShipmentFiles(entries: FileEntry[]): Repeat[] {
  const seen  = new Map<string, string>()   // key -> path of the first file that claimed it
  const dupes: Repeat[] = []
  for (const e of entries) {
    const keys = [`path ${e.path}`]
    if (e.id) keys.push(`id ${e.id}`)
    const hit = keys.find(k => seen.has(k))
    if (hit) {
      dupes.push({ path: e.path, of: seen.get(hit)!, by: hit.startsWith('id ') ? 'delivery number' : 'path' })
    } else {
      for (const k of keys) seen.set(k, e.path)
    }
  }
  return dupes
}

// A value from an uploaded file goes into a database filter. Ordinary codes are
// sent as the CLI sends them; anything else is sent as a quoted literal, so it
// can never be read as filter syntax or add a query parameter.
function filterValue(v: string): string {
  if (/^[A-Za-z0-9_-]+$/.test(v)) return v
  return encodeURIComponent(`"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`)
}

// First argument: the UPC stream (Format A rows). Second: the code stream
// (Format B rows). Keys are 'lunar:<upc or isbn>' and 'prh:<item_code>', the
// pre-F84 names the builders below look up. Do not rename (F9).
async function buildCatalogIdMap(
  db: Db, tenantId: string, lunarShipment: ShipmentRow[], prhShipment: ShipmentRow[],
): Promise<Map<string, CatalogRow>> {
  const catalogMap = new Map<string, CatalogRow>()

  // UPC stream (Format A / PRH delivery) rows match by UPC or ISBN
  const lunarUpcs = [...new Set(lunarShipment.map(r => r.upc).filter(Boolean))] as string[]
  for (let i = 0; i < lunarUpcs.length; i += 100) {
    const chunk      = lunarUpcs.slice(i, i + 100).map(filterValue)
    const upcFilter  = chunk.map(u => `upc.eq.${u}`).join(',')
    const isbnFilter = chunk.map(u => `isbn.eq.${u}`).join(',')
    const filter     = `or=(${upcFilter},${isbnFilter})`

    const found = await readRows<CatalogRow>(db,
      `catalog?select=id,upc,isbn,cover_url,publisher,series_name&${filter}&tenant_id=eq.${tenantId}`,
      'the catalog')
    for (const row of found) {
      const key = row.upc || row.isbn
      if (key && !catalogMap.has(`lunar:${key}`)) catalogMap.set(`lunar:${key}`, row)
    }
  }

  // Code stream (Format B / Lunar) rows match by item_code (Code field)
  const prhCodes = [...new Set(prhShipment.map(r => r.item_code).filter(Boolean))] as string[]
  for (let i = 0; i < prhCodes.length; i += 100) {
    const chunk  = prhCodes.slice(i, i + 100).map(filterValue)
    const filter = `item_code=in.(${chunk.join(',')})&distributor=eq.Lunar`

    const found = await readRows<CatalogRow>(db,
      `catalog?select=id,item_code,cover_url,publisher,series_name&${filter}&tenant_id=eq.${tenantId}`,
      'the catalog')
    for (const row of found) {
      if (row.item_code) catalogMap.set(`prh:${row.item_code}`, row)
    }
  }

  return catalogMap
}

// ⚠️ The two builder names are inverted relative to the rows they carry
// (buildLunarShipmentRows handles Format A = 'PRH'; buildPrhShipmentRows
// handles Format B = 'Lunar'). Same as the import scripts; see F9.
function buildLunarShipmentRows(
  lunarShipment: ShipmentRow[], catalogMap: Map<string, CatalogRow>, tenantId: string,
): BuiltRow[] {
  const lunarMap = new Map<string, BuiltRow>()
  for (const r of lunarShipment) {
    if (!r.on_sale_date || !r.upc) continue
    const key = `${r.upc}||${r.on_sale_date}`
    const cat = catalogMap.get(`lunar:${r.upc}`)
    if (lunarMap.has(key)) {
      lunarMap.get(key)!.quantity += r.quantity
    } else {
      lunarMap.set(key, {
        distributor:  r.distributor,
        item_code:    r.item_code,
        upc:          r.upc,
        catalog_id:   cat?.id || null,
        title:        r.title,
        price_usd:    r.price_usd ?? cat?.price_usd ?? null,
        quantity:     r.quantity,
        cover_url:    r.cover_url,
        on_sale_date: r.on_sale_date,
        tenant_id:    tenantId,
      })
    }
  }
  return [...lunarMap.values()]
}

function buildPrhShipmentRows(
  prhShipment: ShipmentRow[], catalogMap: Map<string, CatalogRow>, tenantId: string,
): BuiltRow[] {
  // F83: one item split across several lines collapses on upc, else item_code.
  const prhMap = new Map<string, BuiltRow>()
  for (const r of prhShipment) {
    if (!r.on_sale_date || !r.item_code) continue
    const key = `${r.upc || r.item_code}||${r.on_sale_date}`
    const cat = catalogMap.get(`prh:${r.item_code}`)
    if (prhMap.has(key)) {
      prhMap.get(key)!.quantity += r.quantity
    } else {
      prhMap.set(key, {
        distributor:  r.distributor,
        item_code:    r.item_code,
        upc:          r.upc,
        catalog_id:   cat?.id || null,
        title:        r.title,
        price_usd:    r.price_usd,
        quantity:     r.quantity,
        cover_url:    r.cover_url,
        on_sale_date: r.on_sale_date,
        tenant_id:    tenantId,
      })
    }
  }
  return [...prhMap.values()]
}

// ── PARSER: port of the import scripts — END ─────────────────────────────────

// ── Database reads (service role, always filtered to the caller's shop) ──────

type Db = { url: string; headers: Record<string, string> }

class ReadFailed extends Error {
  what: string
  constructor(what: string) { super('read failed'); this.what = what }
}

async function readRows<T>(db: Db, path: string, what: string): Promise<T[]> {
  const res = await fetch(`${db.url}/rest/v1/${path}`, { headers: db.headers })
  if (!res.ok) {
    // Status only: an error body can echo values from the uploaded file.
    console.error(`import-shipment: could not read ${what}`, res.status)
    throw new ReadFailed(what)
  }
  return await res.json() as T[]
}

type ExistingRow = {
  id: string
  distributor: string
  item_code: string | null
  upc: string | null
  title: string | null
  quantity: number
  on_sale_date: string
}

// Paged: the 1000-row cap has silently truncated reads in this project before.
async function readExistingShipment(db: Db, tenantId: string, dates: string[]): Promise<ExistingRow[]> {
  const all: ExistingRow[] = []
  if (!dates.length) return all
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await readRows<ExistingRow>(db,
      `weekly_shipment?tenant_id=eq.${tenantId}&on_sale_date=in.(${dates.join(',')})` +
      `&select=id,distributor,item_code,upc,title,quantity,on_sale_date` +
      `&order=id.asc&limit=${PAGE_SIZE}&offset=${offset}`,
      'the shipment table')
    all.push(...page)
    if (page.length < PAGE_SIZE) return all
  }
}

// ── The per-file report (plan § 3.1 step 2) ──────────────────────────────────

type Problem = {
  code: 'empty_file' | 'repeated_name' | 'repeated_number' | 'unrecognised' | 'unreadable' | 'bad_date' | 'empty_title' | 'no_books'
  message: string
  line?: number
}

type FileReport = {
  name:         string
  distributor:  'PRH' | 'Lunar' | null
  number:       string | null
  rows:         number
  promos:       number
  without_date: number          // lines with no in-store date: not loaded (as the CLI)
  // True when every line of this file that would be loaded is already loaded
  // with the same quantity (S3: "is this last week's file?"). Set only once the
  // plan has been compared with the database; false on a refused file.
  already_loaded: boolean
  problem:      Problem | null
}

function isRealDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const d = new Date(`${value}T00:00:00Z`)
  return !isNaN(d.getTime()) && d.toISOString().slice(0, 10) === value
}

function inspectFiles(files: { name: string; text: string }[]) {
  const entries: FileEntry[] = files.map(f => ({
    path: f.name,
    id:   shipmentIdFromFirstLine(f.text.split(/\r?\n/, 1)[0]),
  }))

  return files.map((f, i) => {
    const report: FileReport = {
      name: f.name, distributor: null, number: null, rows: 0, promos: 0, without_date: 0,
      already_loaded: false, problem: null,
    }
    const refuse = (problem: Problem) => { report.problem = report.problem ?? problem }

    if (f.text.replace(/^﻿/, '').trim() === '') {
      refuse({ code: 'empty_file', message: 'This file is empty.' })
    }

    // Does this file repeat an earlier one?
    const before = findDuplicateShipmentFiles(entries.slice(0, i))
    const upTo   = findDuplicateShipmentFiles(entries.slice(0, i + 1))
    if (upTo.length > before.length) {
      const hit = upTo[upTo.length - 1]
      refuse(hit.by === 'path'
        ? { code: 'repeated_name',
            message: 'A file with this name was already added. A repeated file would double its quantities.' }
        : { code: 'repeated_number',
            message: `Repeats "${hit.of}" (same delivery or shipment number). A repeated file would double its quantities.` })
    }

    let parsed: Normalized | null = null
    try {
      parsed = normalizeShipment(f.text)
    } catch (err) {
      if (!(err instanceof UnreadableLine)) throw err
      refuse({
        code: 'unreadable',
        message: err.line ? `Line ${err.line} could not be read.` : 'This file could not be read.',
        ...(err.line ? { line: err.line } : {}),
      })
    }

    if (parsed) {
      report.distributor  = parsed.distributor
      report.number       = parsed.number
      report.rows         = parsed.rows.length
      report.promos       = parsed.promos
      report.without_date = parsed.rows.filter(r => !r.on_sale_date).length

      if (!parsed.format) {
        refuse({ code: 'unrecognised',
          message: 'Not a shipment file we recognise. The first line should be a Lunar shipment number or a PRH "Delivery Number".' })
      } else {
        const bad = parsed.rows.findIndex(r => r.on_sale_date !== null && !isRealDate(r.on_sale_date))
        if (bad !== -1) {
          const line = parsed.rowLines[bad]
          refuse({ code: 'bad_date', line, message: `Line ${line}: the on-sale date could not be read.` })
        }
        // S3: a line the parser keeps (its raw title is not blank) can still clean
        // to nothing, e.g. a title of only "&nbsp;" or "<br>". weekly_shipment.title
        // is NOT NULL, so that one line would make the whole apply fail and roll
        // back, with no way for the admin to see which line. The CLI's batch of 100
        // fails the same way. Refuse at preview, naming the line (line number only:
        // no file content is ever echoed). Only a line that would be loaded counts:
        // one with no in-store date never reaches the table. Deliberately stricter
        // than the parser, which is not changed (two-copies rule, plan § 3.6).
        const blank = parsed.rows.findIndex(r => r.on_sale_date !== null && r.title === null)
        if (blank !== -1) {
          const line = parsed.rowLines[blank]
          refuse({ code: 'empty_title', line, message: `Line ${line}: the title is empty once formatting codes are removed.` })
        }
        if (report.rows - report.without_date === 0) {
          const left = parsed.promos
            ? ` (${parsed.promos} free promo line${parsed.promos === 1 ? ' was' : 's were'} left out)`
            : ''
          refuse({ code: 'no_books', message: `No books to load from this file${left}.` })
        }
      }
    }

    return { report, rows: parsed?.rows ?? [] }
  })
}

// ── The preview (plan § 3.4) ─────────────────────────────────────────────────

const lunarKey = (itemCode: string | null, date: string | null) => `${itemCode}||${date}`
const prhKey   = (upc: string | null, date: string | null) => `${upc}||${date}`

// A built row's identity as the builders collapse lines: PRH on upc, Lunar on
// upc else item_code (F83). A normalized file line maps to the built row it was
// collapsed into by the same key, which is how a file is told it is all loaded.
const prhBuildKey   = (upc: string | null, date: string | null) => `P|${upc}||${date}`
const lunarBuildKey = (upc: string | null, itemCode: string | null, date: string | null) =>
  `L|${upc || itemCode}||${date}`

type RowStatus = 'new' | 'unchanged' | 'changed'

function comparePreview(prhRows: BuiltRow[], lunarRows: BuiltRow[], existing: ExistingRow[]) {
  const prhOnFile   = new Map<string, ExistingRow[]>()
  const lunarOnFile = new Map<string, ExistingRow[]>()
  for (const e of existing) {
    if (e.distributor === 'PRH') {
      const k = prhKey(e.upc, e.on_sale_date)
      prhOnFile.set(k, [...(prhOnFile.get(k) ?? []), e])
    } else if (e.distributor === 'Lunar') {
      const k = lunarKey(e.item_code, e.on_sale_date)
      lunarOnFile.set(k, [...(lunarOnFile.get(k) ?? []), e])
    }
  }

  let newRows = 0
  let unchanged = 0
  const changes: unknown[] = []
  const touched = new Map<string, number>()          // existing id -> quantity
  const status  = new Map<string, RowStatus>()       // built-row identity -> verdict

  const judge = (buildKey: string, row: BuiltRow, found: ExistingRow[] | undefined) => {
    if (!found) { newRows++; status.set(buildKey, 'new'); return }
    const oldQuantity = found.reduce((sum, e) => sum + e.quantity, 0)
    for (const e of found) touched.set(e.id, e.quantity)
    if (oldQuantity === row.quantity) { unchanged++; status.set(buildKey, 'unchanged'); return }
    status.set(buildKey, 'changed')
    changes.push({
      distributor: row.distributor, title: row.title, upc: row.upc, item_code: row.item_code,
      on_sale_date: row.on_sale_date, old_quantity: oldQuantity, new_quantity: row.quantity,
    })
  }

  for (const row of prhRows) {
    judge(prhBuildKey(row.upc, row.on_sale_date), row, prhOnFile.get(prhKey(row.upc, row.on_sale_date)))
  }
  for (const row of lunarRows) {
    judge(lunarBuildKey(row.upc, row.item_code, row.on_sale_date), row,
      lunarOnFile.get(lunarKey(row.item_code, row.on_sale_date)))
  }

  // A Lunar upload replaces every Lunar row on each of its dates: name the ones
  // that are loaded now and are not in this upload.
  const lunarDates = new Set(lunarRows.map(r => r.on_sale_date))
  const uploaded   = new Set(lunarRows.map(r => lunarKey(r.item_code, r.on_sale_date)))
  const replaced: unknown[] = []
  for (const e of existing) {
    if (e.distributor !== 'Lunar' || !lunarDates.has(e.on_sale_date)) continue
    touched.set(e.id, e.quantity)
    if (!uploaded.has(lunarKey(e.item_code, e.on_sale_date))) {
      replaced.push({ item_code: e.item_code, title: e.title, on_sale_date: e.on_sale_date, quantity: e.quantity })
    }
  }

  return { newRows, unchanged, changes, replaced, touched, status }
}

const copies = (rows: BuiltRow[]) => rows.reduce((sum, r) => sum + r.quantity, 0)

// Key order must not change the hash, nor the order the rows arrived in.
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`
  if (value && typeof value === 'object') {
    const obj = value as Record<string, unknown>
    return `{${Object.keys(obj).sort().map(k => `${JSON.stringify(k)}:${canonical(obj[k])}`).join(',')}}`
  }
  return JSON.stringify(value ?? null)
}

async function planHash(rows: BuiltRow[], touched: Map<string, number>): Promise<string> {
  const text = canonical({
    rows:     rows.map(canonical).sort(),
    existing: [...touched].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  })
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('')
}

// The plan both modes share: parse, match, compare with what is loaded, hash.
// Preview returns it; apply recomputes it and writes only if the hash is the
// one the admin saw.
async function makePlan(db: Db, tenantId: string, files: { name: string; text: string }[]) {
  const inspected = inspectFiles(files)
  const reports   = inspected.map(f => f.report)

  // All or nothing, as the CLI: a week read from only some of its files would
  // look complete while missing deliveries.
  if (reports.some(r => r.problem)) return { blocked: true as const, reports }

  // Route by physical identifier, NOT by distributor label (as the CLI).
  const allShip    = inspected.flatMap(f => f.rows)
  const upcStream  = allShip.filter(r => !r.item_code && r.upc)   // Format A
  const codeStream = allShip.filter(r => r.item_code)             // Format B

  const catalogMap = await buildCatalogIdMap(db, tenantId, upcStream, codeStream)
  const prhRows    = buildLunarShipmentRows(upcStream,  catalogMap, tenantId)
  const lunarRows  = buildPrhShipmentRows(codeStream, catalogMap, tenantId)
  const built      = [...prhRows, ...lunarRows]

  const dates    = [...new Set(built.map(r => r.on_sale_date as string))].sort()
  const existing = await readExistingShipment(db, tenantId, dates)
  const compare  = comparePreview(prhRows, lunarRows, existing)

  // Is a whole file already loaded? Each line that would be loaded is mapped to
  // the built row it was collapsed into; the file is "all loaded" when every
  // one of those rows is already there with the same quantity.
  for (const f of inspected) {
    const keys = f.rows.filter(r => r.on_sale_date).map(r =>
      !r.item_code && r.upc ? prhBuildKey(r.upc, r.on_sale_date)
        : r.item_code       ? lunarBuildKey(r.upc, r.item_code, r.on_sale_date)
        : null)
    f.report.already_loaded = keys.length > 0 && keys.every(k => k !== null && compare.status.get(k) === 'unchanged')
  }

  const summary = {
    rows:             built.length,
    copies:           copies(built),
    prh:              { rows: prhRows.length,   copies: copies(prhRows) },
    lunar:            { rows: lunarRows.length, copies: copies(lunarRows) },
    dates,
    new_rows:         compare.newRows,
    unchanged:        compare.unchanged,
    quantity_changes: compare.changes,
    lunar_replaced:   compare.replaced,
    unmatched:        built.filter(r => !r.catalog_id).map(r => ({
      distributor: r.distributor, title: r.title, upc: r.upc, item_code: r.item_code,
      on_sale_date: r.on_sale_date, quantity: r.quantity,
    })),
    promos:           reports.filter(r => r.promos).map(r => ({ file: r.name, count: r.promos })),
    without_date:     reports.reduce((sum, r) => sum + r.without_date, 0),
  }

  return {
    blocked: false as const,
    inspected, reports, prhRows, lunarRows, built, summary,
    hash: await planHash(built, compare.touched),
  }
}

async function preview(db: Db, tenantId: string, files: { name: string; text: string }[], includeRows: boolean) {
  const plan = await makePlan(db, tenantId, files)
  if (plan.blocked) {
    return { mode: 'preview', apply_available: true, can_apply: false, files: plan.reports, summary: null, plan_hash: null }
  }
  return {
    mode: 'preview',
    // Only a function that has the apply mode says this; the page shows its
    // Apply button on this field alone.
    apply_available: true,
    can_apply: true,
    files: plan.reports,
    summary: plan.summary,
    plan_hash: plan.hash,
    // For the parity harness (plan § 3.6): the parsed and built rows themselves.
    // They hold nothing the caller did not upload, plus this shop's catalog ids.
    ...(includeRows
      ? { rows: { normalized: plan.inspected.map(f => ({ name: f.report.name, rows: f.rows })),
                  built: { prh: plan.prhRows, lunar: plan.lunarRows } } }
      : {}),
  }
}

// ── The apply (plan § 3.3; session S3) ───────────────────────────────────────

const SHIPMENT_CHANGED = 'The shipment data changed since your preview. Preview again.'

// The database refused or failed the write: the SQL function is one
// transaction, so nothing was changed.
class ApplyFailed extends Error { constructor() { super('apply failed') } }
// No answer came back at all: the write may or may not have landed.
class ApplyUnconfirmed extends Error { constructor() { super('apply unconfirmed') } }

type ApplyResult = { prh_upserted: number; lunar_deleted: number; lunar_inserted: number; dates: string[] }

async function applyRows(db: Db, tenantId: string, prh: BuiltRow[], lunar: BuiltRow[]): Promise<ApplyResult | null> {
  let res: Response
  try {
    res = await fetch(`${db.url}/rest/v1/rpc/apply_weekly_shipment`, {
      method: 'POST',
      headers: { ...db.headers, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_tenant_id: tenantId, p_prh_rows: prh, p_lunar_rows: lunar }),
    })
  } catch {
    console.error('import-shipment: apply got no answer')
    throw new ApplyUnconfirmed()
  }
  if (!res.ok) {
    // Status only: an error body can echo values from the uploaded file.
    console.error('import-shipment: apply refused', res.status)
    throw new ApplyFailed()
  }
  // The write has committed by now. A reply that cannot be read must not turn a
  // saved week into an error, so it becomes null and the page falls back to the
  // plan's own counts.
  return await res.json().catch(() => null) as ApplyResult | null
}

// Counts, dates and invoice numbers only. No titles, no prices.
async function logShipmentImported(db: Db, tenantId: string, userId: string, meta: Record<string, unknown>) {
  try {
    const res = await fetch(`${db.url}/rest/v1/usage_events`, {
      method: 'POST',
      headers: { ...db.headers, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
      body: JSON.stringify({ user_id: userId, tenant_id: tenantId, event_type: 'shipment_imported', metadata: meta }),
    })
    if (!res.ok) console.error('import-shipment: could not log the event', res.status)
  } catch {
    console.error('import-shipment: could not log the event')
  }
}

// ── STEP 9: port of the import scripts — BEGIN ───────────────────────────────
// The weekly import ends with two things (plan § 3.5): record, for every open
// reservation whose title is past its on-sale date, whether the shipment shows
// it arrived (F115), then close those reservations (auto_fulfill_past_on_sale).
// The first must run before the second: closing is what makes a title that
// never came look as if it did.

type OpenReservation = {
  id: string
  arrival_outcome: string | null
  catalog: { id: string; distributor: string; item_code: string | null; upc: string | null } | null
}
type ShipmentEvidence = { catalog_id: string | null; upc: string | null; item_code: string | null }
type Outcome = { id: string; arrival_outcome: 'arrived' | 'unknown' }

// TWO OUTCOMES ONLY, 'arrived' or 'unknown', NEVER 'not_arrived': no shipment
// line is not proof a book did not come, and only a person may say it did not.
// Evidence is the F76 three-key match (catalog_id / upc / item_code).
function classifyArrivalOutcomes(open: OpenReservation[], shipment: ShipmentEvidence[]): Outcome[] {
  const catalogIds = new Set(shipment.map(s => s.catalog_id).filter(Boolean))
  const upcs       = new Set(shipment.map(s => s.upc).filter(Boolean))
  const itemCodes  = new Set(shipment.map(s => s.item_code).filter(Boolean))
  return open.map(p => {
    const c = p.catalog || ({} as Partial<NonNullable<OpenReservation['catalog']>>)
    const covered = (c.id && catalogIds.has(c.id)) ||
                    (c.upc && upcs.has(c.upc)) ||
                    (c.item_code && itemCodes.has(c.item_code))
    return { id: p.id, arrival_outcome: covered ? 'arrived' : 'unknown' }
  })
}

// F180: a status that is already set is somebody's decision and is never
// replaced. Only a NULL ("not yet judged") or 'unknown' row may be written, and
// 'unknown' only ever rises to 'arrived'. Any other value, including one added
// to the CHECK constraint later, is kept.
function planArrivalOutcomeWrites(open: OpenReservation[], outcomes: Outcome[]) {
  const current = new Map(open.map(p => [p.id, p.arrival_outcome ?? null]))
  const writes: Outcome[] = []
  const kept: { id: string; arrival_outcome: string }[] = []
  for (const o of outcomes) {
    const now = current.has(o.id) ? current.get(o.id)! : null
    if (now !== null && now !== 'unknown') { kept.push({ id: o.id, arrival_outcome: now }); continue }
    if (now === o.arrival_outcome) continue
    writes.push(o)
  }
  return { writes, kept }
}

// F180: the same rule, enforced by the database. The write matches only rows
// that are still NULL or 'unknown', so a mark an admin makes between the read
// and the write survives.
const ARRIVAL_WRITE_BATCH = 100
function arrivalOutcomePath(ids: string[]): string {
  return `preorders?id=in.(${ids.join(',')})&or=(arrival_outcome.is.null,arrival_outcome.eq.unknown)&select=id`
}

// Every row, paged: the 1000-row cap has silently truncated reads before.
async function readAll<T>(db: Db, path: string, what: string): Promise<T[]> {
  const all: T[] = []
  for (let offset = 0; ; offset += PAGE_SIZE) {
    const page = await readRows<T>(db, `${path}&order=id.asc&limit=${PAGE_SIZE}&offset=${offset}`, what)
    all.push(...page)
    if (page.length < PAGE_SIZE) return all
  }
}

// What Step 9 did, as counts: no title, customer or price leaves this function.
type Step9 = {
  checked: boolean                 // the arrival check ran to the end
  open_past_on_sale: number        // open reservations on a title past its on-sale date
  no_shipment_record: number       // of those not already marked: nothing shows they arrived
  titles_without_record: number    // the same, counted by title
  marked: { arrived: number; unknown: number }
  kept: number                     // already marked by someone: left as marked (F180)
  kept_by_value: Record<string, number>
  changed_since_read: number       // marked by someone between the read and the write: left alone
  closed: number | null            // reservations auto_fulfill_past_on_sale closed; null = it did not run
  problem: 'check' | 'close' | null
}

class ArrivalWriteFailed extends Error { constructor() { super('arrival write failed') } }

async function writeArrivalOutcomes(db: Db, writes: Outcome[], tally: Step9) {
  const byOutcome = new Map<Outcome['arrival_outcome'], string[]>()
  for (const o of writes) {
    if (!byOutcome.has(o.arrival_outcome)) byOutcome.set(o.arrival_outcome, [])
    byOutcome.get(o.arrival_outcome)!.push(o.id)
  }
  let refused = false
  for (const [outcome, ids] of byOutcome) {
    for (let i = 0; i < ids.length; i += ARRIVAL_WRITE_BATCH) {
      const chunk = ids.slice(i, i + ARRIVAL_WRITE_BATCH)
      const res = await fetch(`${db.url}/rest/v1/${arrivalOutcomePath(chunk)}`, {
        method: 'PATCH',
        headers: { ...db.headers, 'Content-Type': 'application/json', Prefer: 'return=representation' },
        body: JSON.stringify({ arrival_outcome: outcome }),
      })
      if (!res.ok) {
        // Status only, and carry on with the other batches as the script does.
        console.error('import-shipment: arrival write refused', res.status)
        refused = true
        continue
      }
      const changed = await res.json().catch(() => null)
      if (Array.isArray(changed)) {
        tally.marked[outcome] += changed.length
        tally.changed_since_read += chunk.length - changed.length
      }
    }
  }
  if (refused) throw new ArrivalWriteFailed()
}

async function closePastOnSale(db: Db, tenantId: string): Promise<number | null> {
  const res = await fetch(`${db.url}/rest/v1/rpc/auto_fulfill_past_on_sale`, {
    method: 'POST',
    headers: { ...db.headers, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_tenant_id: tenantId }),
  })
  if (!res.ok) {
    console.error('import-shipment: closing refused', res.status)
    throw new Error('close refused')
  }
  const count = await res.json().catch(() => null)
  return typeof count === 'number' ? count : null
}

// Never throws and never undoes the week: the shipment rows are already saved.
async function runStep9(db: Db, tenantId: string): Promise<Step9> {
  const out: Step9 = {
    checked: false, open_past_on_sale: 0, no_shipment_record: 0, titles_without_record: 0,
    marked: { arrived: 0, unknown: 0 }, kept: 0, kept_by_value: {}, changed_since_read: 0,
    closed: null, problem: null,
  }

  // 1. The arrival check.
  try {
    // UTC, deliberately: this mirrors auto_fulfill_past_on_sale's
    // `on_sale_date < CURRENT_DATE`, and CURRENT_DATE is UTC on Supabase.
    const today = new Date().toISOString().split('T')[0]
    const open = await readAll<OpenReservation>(db,
      `preorders?tenant_id=eq.${tenantId}&fulfilled=eq.false` +
      `&select=id,arrival_outcome,catalog!inner(id,distributor,item_code,upc,on_sale_date)` +
      `&catalog.on_sale_date=lt.${today}`,
      'the open reservations')
    out.open_past_on_sale = open.length

    if (open.length) {
      const shipment = await readAll<ShipmentEvidence>(db,
        `weekly_shipment?tenant_id=eq.${tenantId}&select=catalog_id,upc,item_code`, 'the shipment table')

      // Classify once; the write and the counts both read from this one call.
      const outcomes = classifyArrivalOutcomes(open, shipment)
      const { writes, kept } = planArrivalOutcomeWrites(open, outcomes)

      out.kept = kept.length
      for (const k of kept) out.kept_by_value[k.arrival_outcome] = (out.kept_by_value[k.arrival_outcome] || 0) + 1

      // Kept rows are left out of "nothing shows it arrived": somebody has decided them.
      const keptIds = new Set(kept.map(k => k.id))
      const unverified = new Set(outcomes.filter(o => o.arrival_outcome === 'unknown' && !keptIds.has(o.id)).map(o => o.id))
      out.no_shipment_record = unverified.size
      out.titles_without_record = new Set(
        open.filter(p => unverified.has(p.id)).map(p => {
          const c = p.catalog
          return `${c?.distributor}||${c?.item_code || c?.upc || c?.id}`
        })).size

      await writeArrivalOutcomes(db, writes, out)
    }
    out.checked = true
  } catch {
    out.problem = 'check'
    // Not closed: see the header. The script's Step 9 closes them on its next run.
    return out
  }

  // 2. Close the reservations whose title is past its on-sale date.
  try {
    out.closed = await closePastOnSale(db, tenantId)
  } catch {
    out.problem = 'close'
  }
  return out
}

// ── STEP 9: port of the import scripts — END ─────────────────────────────────

async function apply(db: Db, tenantId: string, userId: string,
                     files: { name: string; text: string }[], sentHash: unknown) {
  // The hash is the proof the admin looked at THIS plan. Without one there is
  // nothing to compare, so nothing is written.
  if (typeof sentHash !== 'string' || !/^[0-9a-f]{64}$/.test(sentHash)) {
    return { status: 400, body: { error: 'Preview the files first. Nothing was changed.', mode: 'apply', applied: false } }
  }

  const plan = await makePlan(db, tenantId, files)
  if (plan.blocked) {
    return { status: 422, body: {
      error: 'A file has a problem, so nothing was changed.', mode: 'apply', applied: false, files: plan.reports } }
  }
  if (plan.hash !== sentHash) {
    return { status: 409, body: { error: SHIPMENT_CHANGED, mode: 'apply', applied: false, plan_changed: true } }
  }

  const result = await applyRows(db, tenantId, plan.prhRows, plan.lunarRows)

  await logShipmentImported(db, tenantId, userId, {
    files:      plan.reports.length,
    invoices:   plan.reports.map(r => ({ distributor: r.distributor, number: r.number })),
    dates:      plan.summary.dates,
    rows:       plan.summary.rows,
    copies:     plan.summary.copies,
    prh_rows:   plan.summary.prh.rows,
    lunar_rows: plan.summary.lunar.rows,
    new_rows:   plan.summary.new_rows,
    unchanged:  plan.summary.unchanged,
    quantity_changes: plan.summary.quantity_changes.length,
    lunar_replaced:   plan.summary.lunar_replaced.length,
    unmatched:  plan.summary.unmatched.length,
  })

  // Step 9 (plan § 3.5). The week is saved and logged; whatever happens here is
  // reported in the answer and never turns this into an error.
  const step9 = await runStep9(db, tenantId)

  return { status: 200, body: { mode: 'apply', applied: true, result, summary: plan.summary, files: plan.reports, step9 } }
}

// ── Request ──────────────────────────────────────────────────────────────────

// The body as text, or null when it is over the cap. An oversized body is read
// to the end and thrown away, so the caller still receives the answer.
async function readBodyCapped(req: Request, cap: number): Promise<string | null> {
  const reader = req.body?.getReader()
  if (!reader) return ''
  let chunks: Uint8Array[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.byteLength
    if (size > cap) chunks = []
    else chunks.push(value)
  }
  if (size > cap) return null
  const all = new Uint8Array(size)
  let offset = 0
  for (const c of chunks) { all.set(c, offset); offset += c.byteLength }
  return new TextDecoder().decode(all)
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405)

  // Set once an apply has started, so an unexpected error cannot claim that
  // nothing was changed after the write may have landed.
  let applying = false

  try {
    const SUPABASE_URL     = Deno.env.get('SUPABASE_URL')
    const SUPABASE_ANON    = Deno.env.get('SUPABASE_ANON_KEY')
    const SUPABASE_SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')

    if (!SUPABASE_URL || !SUPABASE_ANON || !SUPABASE_SERVICE) {
      console.error('import-shipment: missing SUPABASE_URL / SUPABASE_ANON_KEY / SUPABASE_SERVICE_ROLE_KEY')
      return json({ error: 'Server is not configured' }, 500)
    }
    const db: Db = {
      url: SUPABASE_URL,
      headers: { Authorization: `Bearer ${SUPABASE_SERVICE}`, apikey: SUPABASE_SERVICE, Accept: 'application/json' },
    }

    // ── Who is asking, and for which shop ─────────────────────
    const authHeader = req.headers.get('Authorization') || ''
    if (!authHeader) return json({ error: 'Unauthorized' }, 401)
    const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { Authorization: authHeader, apikey: SUPABASE_ANON },
    })
    const userData = await userRes.json().catch(() => ({}))
    if (!userRes.ok || !userData.id) return json({ error: 'Unauthorized' }, 401)

    const profiles = await readRows<{ is_admin: boolean; tenant_id: string | null }>(db,
      `user_profiles?id=eq.${encodeURIComponent(userData.id)}&select=is_admin,tenant_id`, 'your profile')
    if (!profiles[0]?.is_admin) return json({ error: 'Forbidden — admin only' }, 403)
    const tenantId = profiles[0].tenant_id
    if (!tenantId) return json({ error: 'Forbidden — no shop on this admin profile' }, 403)

    // ── The request ───────────────────────────────────────────
    const raw = await readBodyCapped(req, MAX_BODY_BYTES)
    if (raw === null) return json({ error: TOO_BIG }, 413)

    let body: Record<string, unknown>
    try {
      body = JSON.parse(raw)
    } catch {
      // Never logged: the parser's message quotes the body.
      return json({ error: 'Invalid request body' }, 400)
    }

    if (body?.mode !== 'preview' && body?.mode !== 'apply') {
      return json({ error: 'Say whether to preview or apply. Nothing was changed.' }, 400)
    }

    const files = body.files
    if (!Array.isArray(files) || files.length === 0) {
      return json({ error: 'Add at least one shipment file.' }, 400)
    }
    if (files.length > MAX_FILES) return json({ error: TOO_BIG }, 413)
    const wellFormed = files.every(f =>
      f && typeof f.name === 'string' && f.name.trim() !== '' && f.name.length <= MAX_NAME_LENGTH &&
      typeof f.text === 'string')
    if (!wellFormed) return json({ error: 'Each file needs a name and its text.' }, 400)

    const encoder = new TextEncoder()
    const totalBytes = files.reduce((sum, f) => sum + encoder.encode(f.text).byteLength, 0)
    if (totalBytes > MAX_TOTAL_BYTES) return json({ error: TOO_BIG }, 413)

    if (body.mode === 'apply') {
      applying = true
      const out = await apply(db, tenantId, userData.id as string, files, body.plan_hash)
      return json(out.body, out.status)
    }
    return json(await preview(db, tenantId, files, body.include_rows === true))

  } catch (err) {
    if (err instanceof ReadFailed) {
      return json({ error: `Could not read ${err.what}. Nothing was changed; try again.` }, 500)
    }
    if (err instanceof ApplyFailed) {
      return json({ error: 'Could not save the shipment. Nothing was changed.', mode: 'apply', applied: false }, 500)
    }
    if (err instanceof ApplyUnconfirmed) {
      // The write may have landed: do not claim otherwise.
      return json({
        error: 'Lost contact with the database before it answered. Preview the files again to see what is loaded.',
        mode: 'apply', applied: false, unconfirmed: true,
      }, 502)
    }
    // The error's name only: a message can carry text from the upload.
    console.error('import-shipment: unexpected error', err instanceof Error ? err.name : typeof err)
    if (applying) {
      return json({
        error: 'Something went wrong while saving. Preview the files again to see what is loaded.',
        mode: 'apply', applied: false, unconfirmed: true,
      }, 500)
    }
    return json({ error: 'Could not preview the shipment. Nothing was changed.' }, 500)
  }
})
