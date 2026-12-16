import os,json,urllib.request
U=os.environ['VITE_SUPABASE_URL'];K=os.environ['SUPABASE_SERVICE_ROLE_KEY'];S=os.environ['SAIDA']
def get(path):
    out=[];off=0
    while True:
        rq=urllib.request.Request(f"{U}/rest/v1/{path}",headers={'apikey':K,'Authorization':'Bearer '+K,'Range':f'{off}-{off+999}','Range-Unit':'items'})
        r=json.load(urllib.request.urlopen(rq));out+=r
        if len(r)<1000:break
        off+=1000
    return out
mat=get("sponte_matriculas?select=aluno_id,turma_id,nome_turma,situacao,data_matricula,nome_curso&aluno_id=not.is.null&order=id")
M=get("ac_moodle_cursos?select=*&order=aluno_id")
import re
ids={m['aluno_id'] for m in mat if re.search(r'p[óo]s\s*(ead|tnt|lc|mis|cp|posmu|poscp|postnt|poslc)',(m.get('nome_turma') or '').lower()) and re.search(r'tnt|\blc\b|poslc|posmu|\bmis\b|poscp|\bcp\b',(m.get('nome_turma') or '').lower())}
ids|={x['aluno_id'] for x in M if re.search(r'POS(TNT|MU|MIS|LC|CP)',(x.get('nome') or '').upper())}
H=get("ac_historico?select=*&order=aluno_id")
json.dump({'mat':[m for m in mat if m['aluno_id'] in ids],'H':[x for x in H if x['aluno_id'] in ids],'M':[x for x in M if x['aluno_id'] in ids]},open(S+'/pos_all.json','w'))
print('alunos pos',len(ids))
