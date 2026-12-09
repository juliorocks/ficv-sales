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
dir_ids={m['aluno_id'] for m in mat if 'teologia' in ((m.get('nome_turma') or '')+(m.get('nome_curso') or '')).lower()}
print('matriculas',len(mat),'alunos teologia',len(dir_ids))
H=get("ac_historico?select=*&order=aluno_id")
M=get("ac_moodle_cursos?select=*&order=aluno_id")
LG=get("ac_historico_legado?aluno_id=not.is.null&select=*&order=id")
MAN=get("ac_historico_manual?select=aluno_id,curso")
json.dump({'mat':[m for m in mat if m['aluno_id'] in dir_ids],'H':[x for x in H if x['aluno_id'] in dir_ids],'M':[x for x in M if x['aluno_id'] in dir_ids],'LG':[x for x in LG if x['aluno_id'] in dir_ids],'MAN':MAN},open(S+'/teo_all.json','w'))
print(len(H),len(M),len(LG),len(MAN))
