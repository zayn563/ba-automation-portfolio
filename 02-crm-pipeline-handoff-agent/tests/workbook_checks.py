"""Independent XLSX checks using only Python's standard library."""
from pathlib import Path
import zipfile, xml.etree.ElementTree as ET
ROOT=Path(__file__).parent/'.artifacts'
N={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
count=0
def test(name,fn):
 global count
 fn();count+=1;print('PASS '+name)
def archive(path):
 z=zipfile.ZipFile(path);assert z.testzip() is None
 for name in z.namelist():ET.fromstring(z.read(name))
 return z
z=archive(ROOT/'pipeline.xlsx');sheet=ET.fromstring(z.read('xl/worksheets/sheet1.xml'))
styles=ET.fromstring(z.read('xl/styles.xml'))
def values(sh):
 return [[ ''.join(c.itertext()) for c in row.findall('s:c',N)] for row in sh.findall('s:sheetData/s:row',N)]
def dimensions():
 assert sheet.find('s:dimension',N).get('ref')=='A1:K3'
 assert len(values(sheet))==3 and all(len(r)==11 for r in values(sheet))
test('independent ZIP/XML reader finds the complete 11-column two-finding sheet',dimensions)
def features():
 pane=sheet.find('s:sheetViews/s:sheetView/s:pane',N)
 assert pane.get('state')=='frozen' and pane.get('topLeftCell')=='B2'
 assert pane.get('xSplit')=='1' and pane.get('ySplit')=='1'
 assert sheet.find('s:autoFilter',N).get('ref')=='A1:K3'
test('native frozen header/Deal column and filter range are encoded correctly',features)
def widths():
 assert [float(x.get('width')) for x in sheet.findall('s:cols/s:col',N)]==[26,24,34,24,42,12,16,18,32,18,10]
test('all intended column widths survive XLSX packaging',widths)
def wrapping():
 xfs=styles.find('s:cellXfs',N)
 for cell in sheet.findall('.//s:c',N):
  alignment=xfs[int(cell.get('s'))].find('s:alignment',N);assert alignment.get('wrapText')=='1'
 header=styles.find('s:fonts',N)[1];assert header.find('s:b',N) is not None
 assert [float(r.get('ht')) for r in sheet.findall('s:sheetData/s:row',N)]==[18,28,28]
test('header emphasis, wrapped text and readable row heights are preserved',wrapping)
def literals():
 assert not sheet.findall('.//s:f',N)
 assert all(c.get('t')=='inlineStr' for c in sheet.findall('.//s:c',N))
 rows=values(sheet);assert rows[1][7]=='383876123334' and rows[2][7]=='383876825836'
 assert rows[1][8]=='R2_OVERDUE_CLOSE_DATE' and rows[2][8]=='R1_MISSING_OWNER'
test('IDs and rule values remain literal text without formulas',literals)
def edge():
 e=archive(ROOT/'excel-format-edge-test.xlsx');s=ET.fromstring(e.read('xl/worksheets/sheet1.xml'))
 rows=values(s);assert rows[1][0]=='=HYPERLINK("unsafe")';assert rows[1][2]=='علی & <review> — confirm owner'
 assert not s.findall('.//s:f',N)
test('Unicode/XML characters and formula-like strings round-trip as data',edge)
print(f'{count} independent XLSX checks passed.')
