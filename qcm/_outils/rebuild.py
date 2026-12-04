"""Applique template.html à tous les QCM en gardant les questions déjà en ligne
(la page index.html fait foi : elle peut avoir été modifiée en mode professeur)."""
import json,glob,os,re,html,sys
R=os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
T=open(os.path.join(R,'_outils','template.html')).read()
def lire(p):
    s=open(p).read();a=s.index('const D=')+8;b=s.index('\nconst $=',a)
    return json.loads(s[a:b].rstrip().rstrip(';'))
def ecrire(d,p):
    t=T.replace('__TITRE__',html.escape(d['titre'])).replace('__NIVEAU__',html.escape(d['niveau'])).replace('__DATA__',json.dumps(d,ensure_ascii=False).replace('</','<\\/'))
    open(p,'w').write(t)
if __name__=='__main__':
    for p in sorted(glob.glob(os.path.join(R,'*','index.html'))):
        if re.search(r'-v\d+/index\.html$',p):continue
        ecrire(lire(p),p);print('ok',os.path.relpath(p,R))
