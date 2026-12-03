import json,glob,os,html
R='/home/claude/isole-x/qcm'
items=[]
for f in sorted(glob.glob(os.path.join(R,'_outils','*.json'))):
    d=json.load(open(f));items.append((d['niveau'],d['titre'],d['slug'],len(d['questions'])))
items.sort()
li=''.join(f'<a href="{s}/"><small>{html.escape(n)}</small><b>{html.escape(t)}</b><span>{q} questions</span></a>' for n,t,s,q in items)
open(os.path.join(R,'index.html'),'w').write(f'''<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>QCM STI2D</title>
<link href="https://fonts.googleapis.com/css2?family=Lexend:wght@400;600&display=swap" rel="stylesheet"><style>
body{{margin:0;background:#f4f1ea;color:#1d2433;font-family:Lexend,system-ui,sans-serif}}.w{{max-width:760px;margin:0 auto;padding:20px 14px}}h1{{font-size:22px}}
.g{{display:grid;gap:10px;grid-template-columns:repeat(auto-fill,minmax(220px,1fr))}}a{{display:flex;flex-direction:column;gap:4px;background:#fffdf8;border:1px solid #ddd6c8;border-radius:14px;padding:14px;text-decoration:none;color:inherit}}
a:hover{{border-color:#2456c9}}small{{color:#5d6778;font-size:12px;text-transform:uppercase}}span{{color:#2456c9;font-size:14px}}</style></head>
<body><div class="w"><h1>QCM d’électricité · STI2D</h1><div class="g">{li}</div></div></body></html>''')
print(len(items))
