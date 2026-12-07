#!/usr/bin/env python3
"""Importa os históricos de Direito feitos à mão pela secretaria (.docx) para public.ac_historico_manual.
Uso: python3 -I scripts/historico-manual-import.py <pasta com os .docx> [--gravar]   (sem --gravar só mostra)
Liga ao aluno pelo "Nº matrícula" (= RA em ac_alunos). Idempotente (upsert por aluno+curso).
Lê SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY de .env.local."""
import sys, os, re, glob, html, json, zipfile, unicodedata, urllib.request, urllib.parse

def env():
    d = {}
    for l in open(os.path.join(os.path.dirname(__file__), '..', '.env.local')):
        m = re.match(r'^([A-Z_]+)=(.*)$', l.strip())
        if m: d[m.group(1)] = m.group(2).strip('"\'')
    return d

def celulas(r):
    return [html.unescape(''.join(re.findall(r'<w:t[^>]*>([^<]*)</w:t>', c))).strip() for c in re.findall(r'<w:tc>.*?</w:tc>', r, flags=re.S)]

def ler(f):
    x = zipfile.ZipFile(f).read('word/document.xml').decode()
    cab, linhas, soltos = {}, [], []
    ident, em_ident = [], False
    for r in re.findall(r'<w:tr[ >].*?</w:tr>', x, flags=re.S):
        c = celulas(r)
        if c == ['IDENTIFICAÇÃO']: em_ident = True; continue
        if c == ['PROCESSO SELETIVO']: em_ident = False
        if em_ident: ident.append(c)
        if len(c) == 7 and re.match(r'^\d{4}(\.\d)?$', c[0]):
            sem = re.match(r'(\d+)', c[1])
            linhas.append(dict(periodo=c[0], semestre=int(sem.group(1)) if sem else None, disciplina=c[2], ch=c[3], freq=c[4], media=c[5], sit=c[6]))
        elif len(c) == 2 and c[0].endswith(':'):
            cab[c[0][:-1].strip()] = c[1]
        elif len(c) != 7:
            for t in c:
                m = re.match(r'^([^:]{2,40}):\s*(.*)$', t)
                if m: cab[m.group(1)] = m.group(2)
                elif t: soltos.append(t)
    # linhas de total/ENADE vêm em células soltas sem rótulo na mesma linha; os rótulos "Total de Horas-Aula" etc. ficam em cab
    cab['identificacao'] = ident  # linhas do bloco IDENTIFICAÇÃO como estão no .docx (rótulo e valor juntos)
    return cab, linhas

def main():
    pasta, gravar = sys.argv[1], '--gravar' in sys.argv
    e = env(); url, key = e['VITE_SUPABASE_URL'].rstrip('/'), e['SUPABASE_SERVICE_ROLE_KEY']
    H = {'apikey': key, 'Authorization': 'Bearer ' + key, 'Content-Type': 'application/json'}
    out = []
    for f in sorted(glob.glob(os.path.join(pasta, '*.docx'))):
        n = unicodedata.normalize('NFC', os.path.basename(f))
        if 'Direito' not in n or 'Hist' not in n: continue
        cab, linhas = ler(f)
        ra = re.sub(r'\D', '', cab.get('Nº matrícula', ''))
        if not ra or not linhas: print('PULADO (sem RA/linhas):', n); continue
        q = urllib.request.Request(f"{url}/rest/v1/ac_alunos?ra=eq.{ra}&select=aluno_id,nome", headers=H)
        a = json.load(urllib.request.urlopen(q))
        if len(a) != 1: print('PULADO (RA não casa com 1 aluno):', ra, n, len(a)); continue
        feitas = sum(1 for l in linhas if l['sit'])
        print(f"{a[0]['nome'][:38]:38} RA {ra} aluno {a[0]['aluno_id']}  {len(linhas)} linhas, {feitas} com situação  [{n[:50]}]")
        out.append(dict(aluno_id=a[0]['aluno_id'], curso='direito', arquivo=n, cabecalho=cab, linhas=linhas))
    if gravar and out:
        r = urllib.request.Request(f"{url}/rest/v1/ac_historico_manual?on_conflict=aluno_id,curso", data=json.dumps(out).encode(), method='POST',
                                   headers={**H, 'Prefer': 'resolution=merge-duplicates,return=minimal'})
        print('gravado:', urllib.request.urlopen(r).status, len(out))

main()
