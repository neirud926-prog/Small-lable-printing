import { describe, expect, it } from 'vitest'
import { extractMobileShelf, mobileShelfSheet } from './excelImporter'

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
})
