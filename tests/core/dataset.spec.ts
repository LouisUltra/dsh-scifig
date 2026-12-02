import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parseDelimitedText, profileDatasetContent, SciFigError } from '../../src/core/index.ts'

describe('parseDelimitedText', () => {
  it('handles RFC 4180 quoted commas, escaped quotes, CRLF and BOM', () => {
    const raw = '\uFEFFname,note,val\r\n"Alpha, 1","says ""hi""",1.5\r\nBeta,"plain",2.5\r\n\r\n'
    const rows = parseDelimitedText(raw, ',')
    expect(rows).toEqual([
      ['name', 'note', 'val'],
      ['Alpha, 1', 'says "hi"', '1.5'],
      ['Beta', 'plain', '2.5'],
    ])
  })

  it('throws SCIFIG_DATASET_INVALID on unterminated quoted fields', () => {
    expect(() => parseDelimitedText('a,b\n"unclosed,1', ',')).toThrowError(SciFigError)
    try {
      parseDelimitedText('a,b\n"unclosed,1', ',')
    } catch (err) {
      expect((err as SciFigError).code).toBe('SCIFIG_DATASET_INVALID')
    }
  })
})

describe('profileDatasetContent', () => {
  it('computes exact numeric summary stats (min, max, mean, median, sd, quartiles)', () => {
    const csv = 'group,score\nA,2\nA,4\nB,4\nB,4\nB,5\nA,5\nB,7\nA,9\n'
    const profile = profileDatasetContent(csv, { format: 'csv' })
    expect(profile.rowCount).toBe(8)
    expect(profile.columnCount).toBe(2)
    const score = profile.columns.find(c => c.name === 'score')!
    expect(score.type).toBe('integer')
    expect(score.numeric?.min).toBe(2)
    expect(score.numeric?.max).toBe(9)
    expect(score.numeric?.mean).toBe(5)
    expect(score.numeric?.median).toBe(4.5)
    // Sample variance of [2,4,4,4,5,5,7,9] = 32 / 7 = 4.57142857 -> sd = 2.1380899
    expect(score.numeric?.sd).toBeCloseTo(2.1380899, 5)
    expect(score.numeric?.q25).toBe(4)
    expect(score.numeric?.q75).toBe(5.5)
  })

  it('auto-detects TSV and tracks missing tokens accurately', () => {
    const tsv = 'sample\tval\nS1\t1.2\nS2\tNA\nS3\t-\nS4\t3.6\nS5\tnull\n'
    const profile = profileDatasetContent(tsv)
    expect(profile.format).toBe('tsv')
    expect(profile.totalMissingCells).toBe(3)
    const val = profile.columns.find(c => c.name === 'val')!
    expect(val.type).toBe('numeric')
    expect(val.nonNullCount).toBe(2)
    expect(val.missingCount).toBe(3)
    expect(val.numeric?.mean).toBeCloseTo(2.4, 6)
  })

  it('supports JSON array of objects, wrapped { data }, and columnar JSON', () => {
    const arr = JSON.stringify([
      { group: 'Ctrl', val: 1.1 },
      { group: 'Treat', val: 2.3 },
    ])
    expect(profileDatasetContent(arr).rowCount).toBe(2)

    const wrapped = JSON.stringify({ data: [{ x: 1, y: 2 }, { x: 2, y: 4 }] })
    expect(profileDatasetContent(wrapped).columnCount).toBe(2)

    const columnar = JSON.stringify({ time_h: [0, 6, 12], intensity: [0.5, 1.4, 2.8] })
    const prof = profileDatasetContent(columnar, { format: 'json' })
    expect(prof.rowCount).toBe(3)
    expect(prof.candidateX).toContain('time_h')
    expect(prof.candidateY).toContain('intensity')
  })

  it('classifies boolean, datetime, mixed, and empty columns cleanly', () => {
    const csv = [
      'flag,date,dirty,blank',
      'true,2026-01-01,10,',
      'false,2026-01-02,20,NA',
      'true,2026-01-03,oops,-',
    ].join('\n')
    const profile = profileDatasetContent(csv, { format: 'csv' })
    expect(profile.columns.find(c => c.name === 'flag')?.type).toBe('boolean')
    expect(profile.columns.find(c => c.name === 'date')?.type).toBe('datetime')
    expect(profile.columns.find(c => c.name === 'dirty')?.type).toBe('mixed')
    expect(profile.columns.find(c => c.name === 'blank')?.type).toBe('empty')
  })

  it('profiles bundled docs/examples/gene_expression.csv and identifies plotting roles', () => {
    const raw = readFileSync(join(__dirname, '..', '..', 'docs', 'examples', 'gene_expression.csv'), 'utf8')
    const profile = profileDatasetContent(raw, { filePath: 'gene_expression.csv' })
    expect(profile.format).toBe('csv')
    expect(profile.rowCount).toBe(27)
    expect(profile.columnCount).toBe(6)
    expect(profile.totalMissingCells).toBe(0)
    expect(profile.candidateGroups).toContain('group')
    expect(profile.candidateX).toContain('time_h')
    expect(profile.candidateY).toContain('expression_fold')
    expect(profile.candidateY).toContain('viability_pct')
    expect(profile.candidateGroups).not.toContain('replicate')
    expect(profile.recommendedCharts.length).toBeGreaterThan(0)
    // Exact full-dataset group means across all 27 rows (not truncated to previewRows!)
    expect(profile.groupSummary?.groupColumn).toBe('group')
    expect(profile.groupSummary?.valueColumn).toBe('expression_fold')
    expect(profile.groupSummary?.entries.map(e => e.group)).toEqual(['Control', 'DrugA', 'DrugB'])
    const drugB = profile.groupSummary?.entries.find(e => e.group === 'DrugB')!
    expect(drugB.count).toBe(9)
    expect(drugB.mean).toBeGreaterThan(3)
  })

  it('deduplicates duplicate header names deterministically', () => {
    const profile = profileDatasetContent('val,val\n1,2\n3,4\n', { format: 'csv' })
    expect(profile.columns.map(c => c.name)).toEqual(['val', 'val_2'])
  })

  it('rejects empty CSV or invalid JSON with SCIFIG_DATASET_INVALID', () => {
    expect(() => profileDatasetContent('   \n  ', { format: 'csv' })).toThrowError(SciFigError)
    expect(() => profileDatasetContent('{bad json', { format: 'json' })).toThrowError(SciFigError)
    expect(() => profileDatasetContent('[]', { format: 'json' })).toThrowError(SciFigError)
  })
})
