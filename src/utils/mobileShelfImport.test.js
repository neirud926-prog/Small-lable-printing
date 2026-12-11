import { describe, expect, it } from 'vitest'
import * as XLSX from 'xlsx'
import { extractMobileShelf, mobileShelfSheet, parseMobileShelfWorkbook } from './excelImporter'

describe('mobile shelf workbook', () => {
  it('reads the Summary sheet of Cabinet & Mobile Shelf Label.xlsm, not the headerless first sheet', () => {
    const sheets = {
      M1: [{ __EMPTY: 'ACET41', __EMPTY_1: 'L1' }],
      'Summary (by item code)': [{ 'Item Code': 'OLD01', Location: 'M99-L1' }],
      'Item Location': [{ 'Item Code': 'ACET41', 'Bin No.': 'A01' }],
      Summary: [
        { 'Item Code': 'ACET41', 'Drug Description': 'ACETYLCYSTEINE GRANULES', Location: 'M11-R2' },
        { 'Item Code': 'acti01', 'Drug Description': 'ACTIFED TABLET', Location: 'W4U' },
      ],
    }
    expect(extractMobileShelf(mobileShelfSheet(sheets))).toEqual([
      { itemCode: 'ACET41', bin: 'M11-R2' },
      { itemCode: 'ACTI01', bin: 'W4U' },
    ])
  })

  it('still reads a one-sheet MS.xlsx', () => {
    const sheets = { Sheet1: [{ 'Item Code': 'ACET41', Location: 'M11-R2' }] }
    expect(extractMobileShelf(mobileShelfSheet(sheets))).toEqual([{ itemCode: 'ACET41', bin: 'M11-R2' }])
  })

  it('parses only the Summary sheet from a multi-sheet workbook buffer', () => {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([{ A: 1, B: 2 }]), 'M1')
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
      { 'Item Code': 'ACET41', 'Drug Description': 'ACETYLCYSTEINE GRANULES', Location: 'M11-R2' },
      { 'Item Code': 'PARA01', 'Drug Description': 'PARACETAMOL', Location: '-' },
    ]), 'Summary')
    const arr = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }))

    expect(parseMobileShelfWorkbook(arr)).toEqual([
      { itemCode: 'ACET41', bin: 'M11-R2' },
    ])
  })

  it('falls back to a single-sheet MS.xlsx workbook buffer without a Summary tab', () => {
    const wb = XLSX.utils.book_new()
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet([
      { 'Item Code': 'ACET41', Location: 'M11-R2' },
    ]), 'Sheet1')
    const arr = new Uint8Array(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }))

    expect(parseMobileShelfWorkbook(arr)).toEqual([
      { itemCode: 'ACET41', bin: 'M11-R2' },
    ])
  })
})
