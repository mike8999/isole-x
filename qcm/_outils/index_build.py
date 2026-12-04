import glob,os,re,html,sys
sys.path.insert(0,os.path.dirname(__file__));from rebuild import lire,R
items=[]
for p in glob.glob(os.path.join(R,'*','index.html')):
    if re.search(r'-v\d+/index\.html$',p):continue
    d=lire(p);items.append((d['niveau'],d['titre'],os.path.basename(os.path.dirname(p)),len(d['questions'])))
items.sort()
s=open(os.path.join(R,'index.html')).read()
li=''.join(f'<a href="{s_}/"><small>{html.escape(n)}</small><b>{html.escape(t)}</b><span>{q} questions</span></a>' for n,t,s_,q in items)
print(len(items))
s=re.sub(r'<div class="g">.*?</div>',lambda m:'<div class="g">'+li+'</div>',s,count=1,flags=re.S)
open(os.path.join(R,'index.html'),'w').write(s)
