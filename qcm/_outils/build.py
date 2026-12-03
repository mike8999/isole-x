import json,base64,sys,os,html
src,imgdir,out=sys.argv[1:4]
d=json.load(open(src))
names=set()
for q in d['questions']:
    if q.get('img'):names.add(q['img'])
    for o in q['options']:
        if isinstance(o,dict):names.add(o['img'])
d['img']={n:'data:image/'+('png' if n.endswith('.png') else 'jpeg')+';base64,'+base64.b64encode(open(os.path.join(imgdir,n),'rb').read()).decode() for n in names}
t=open(os.path.join(os.path.dirname(__file__),'template.html')).read()
t=t.replace('__TITRE__',html.escape(d['titre'])).replace('__NIVEAU__',html.escape(d['niveau'])).replace('__DATA__',json.dumps(d,ensure_ascii=False).replace('</','<\\/'))
os.makedirs(os.path.dirname(out),exist_ok=True);open(out,'w').write(t);print(out,len(t))
