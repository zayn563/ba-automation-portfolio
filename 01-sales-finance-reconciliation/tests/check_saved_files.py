"""Read-only ZIP/XML checks of the actual delivered XLSX files."""
from pathlib import Path
import zipfile,json,csv,xml.etree.ElementTree as ET
ROOT=Path(__file__).resolve().parent.parent
N={'s':'http://schemas.openxmlformats.org/spreadsheetml/2006/main'}
tests=[]
def check(name,condition):
    assert condition,name
    tests.append({'name':name,'status':'PASS'})
def sheet(z,i):return ET.fromstring(z.read(f'xl/worksheets/sheet{i}.xml'))
def cells(z,i):return {c.get('r'):c for c in sheet(z,i).findall('.//s:c',N)}
def strings(z):
    if 'xl/sharedStrings.xml' not in z.namelist():return []
    return [''.join(n.itertext()) for n in ET.fromstring(z.read('xl/sharedStrings.xml')).findall('s:si',N)]
def value(c,ss):
    if c is None:return ''
    if c.get('t')=='inlineStr':return ''.join(c.find('s:is',N).itertext())
    v=c.find('s:v',N)
    if v is None or v.text is None:return ''
    if c.get('t')=='s':return ss[int(v.text)]
    if c.get('t') in ('str','e'):return v.text
    if c.get('t')=='b':return v.text=='1'
    n=float(v.text)
    return int(n) if n.is_integer() else n
fixtures=json.loads((ROOT/'tests/fixture_data.json').read_text())
for scenario in fixtures:
    for f in scenario['files']:
        with zipfile.ZipFile(ROOT/'test_files'/f['file']) as z:
            check(f['file']+': ZIP checksum',z.testzip() is None)
            ss=strings(z);cc=cells(z,1)
            actual=[[value(cc.get(chr(65+j)+str(i+1)),ss) for j in range(len(row))] for i,row in enumerate(f['rows'])]
            check(f['file']+': actual cells agree with tested fixtures',actual==f['rows'])
            check(f['file']+': no Excel errors',all(c.get('t')!='e' for c in cc.values()))
with zipfile.ZipFile(ROOT/'workbook/Reconciliation_Template.xlsx') as z:
    formulas={i:{a:c.find('s:f',N).text for a,c in cells(z,i).items() if c.find('s:f',N)is not None} for i in range(1,7)}
results=json.loads((ROOT/'tests/example_results.json').read_text())
for filename in sorted((ROOT/'examples').glob('*.xlsx')):
    r=results[{'Baseline_Reconciliation':'01_equal_totals_hidden_errors','B_Corrected_Reconciliation':'14_B_corrected'}[filename.stem]];summary=r['summary']
    with zipfile.ZipFile(filename) as z:
        check(filename.name+': ZIP checksums',z.testzip() is None)
        for part in z.namelist():
            if part.endswith('.xml') or part.endswith('.rels'):ET.fromstring(z.read(part))
        check(filename.name+': all XML parses',True)
        for i in range(1,7):
            cc=cells(z,i)
            native={a:c.find('s:f',N).text for a,c in cc.items() if c.find('s:f',N)is not None}
            check(filename.name+f': sheet {i} preserves every authored formula',native==formulas[i])
            check(filename.name+f': sheet {i} contains no cached Excel error',all(c.get('t')!='e' for c in cc.values()))
        ss=strings(z);cc=cells(z,1)
        check(filename.name+': current comparison and saved case log are distinguished',value(cc.get('B9'),ss)=='Current comparison exceptions' and 'local investigation log' in value(cc.get('D33'),ss))
        settings=cells(z,5)
        check(filename.name+': workspace metadata survives export',value(settings.get('B21'),ss)=='Workspace' and value(settings.get('C21'),ss)=='flow-demo')
        check(filename.name+': cached summary is the reconciled result',[value(cc.get(a),ss) for a in ['C8','C9','C10','C12','C13','C14']]==[summary['matched'],summary['to_investigate'],summary['quarantined'],summary['compared_sales'] if summary['compared_sales'] is not None else 'n.a.',summary['compared_finance'] if summary['compared_finance'] is not None else 'n.a.',summary['net_difference'] if summary['net_difference'] is not None else 'n.a.'])
        for i,source in [(3,'Sales'),(4,'Finance')]:
            cc=cells(z,i);expected=[x for x in r['source_rows'] if x['source']==source]
            saved=[value(cc.get('J'+str(7+k)),ss) for k in range(len(expected))]
            check(filename.name+': all '+source+' rows retained including invalid and duplicate rows',saved==[x['source_file']+' ['+x['file_id']+']' for x in expected])
        tables=[ET.fromstring(z.read(n)) for n in z.namelist() if n.startswith('xl/tables/') and n.endswith('.xml')]
        check(filename.name+': three native filterable tables',len(tables)==3 and all(t.find('s:autoFilter',N)is not None for t in tables))
        calc=ET.fromstring(z.read('xl/workbook.xml')).find('s:calcPr',N)
        check(filename.name+': automatic calculation settings',calc is not None and calc.get('calcMode')=='autoNoTable' and calc.get('iterateCount')=='100' and calc.get('iterateDelta')=='0.001')
        check(filename.name+': no external workbook relationships',not any(b'TargetMode="External"' in z.read(n) for n in z.namelist() if n.endswith('.rels')))
for source in ['Sales','Finance']:
    with zipfile.ZipFile(ROOT/'templates'/f'{source}_Template.xlsx') as z:
        cc=cells(z,1);ss=strings(z);headers={value(c,ss):a[:-1] for a,c in cc.items() if a.endswith('1') and a[0].isalpha() and not a.endswith('11') and c.find('s:v',N)is not None}
        styles=ET.fromstring(z.read('xl/styles.xml'));xfs=styles.find('s:cellXfs',N)
        for field in ['invoice_id','invoice_date','outlet_id']+(['posting_date'] if source=='Finance' else []):
            col=next(a[:-1] for a,c in cc.items() if a.endswith('1') and value(c,ss)==field)
            style=xfs[int(cc[col+'2'].get('s','0'))]
            numfmt=style.get('numFmtId')
            custom=styles.find("s:numFmts/s:numFmt[@numFmtId='"+numfmt+"']",N)
            check(source+': '+field+' input formatted as text',numfmt=='49' or (custom is not None and custom.get('formatCode')=='@'))
with (ROOT/'storage_setup/Reconciliation_Investigation_Store_v2.csv').open(newline='') as file:
    reader=csv.DictReader(file);seed=list(reader)
    check('Seed CSV: exact five string-column names and one root row',reader.fieldnames==['store_key','revision','payload','last_event','updated_at'] and len(seed)==1)
    check('Seed CSV: valid empty state at r0',seed[0]['revision']=='r0' and seed[0]['store_key']=='invoice_investigation_v2' and json.loads(seed[0]['payload'])==json.loads((ROOT/'reference/empty_state.json').read_text()))
check('Complete input set: 56 scenario workbooks and two blank templates',len(list((ROOT/'test_files').rglob('*.xlsx')))==56 and len(list((ROOT/'templates').glob('*.xlsx')))==2)
(ROOT/'checks/Saved_File_Checks.json').write_text(json.dumps({'passed':len(tests),'failed':0,'tests':tests},indent=2))
print(json.dumps({'saved_file_checks':len(tests),'status':'PASS'}))
