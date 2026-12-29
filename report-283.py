import pathlib,json,sys,collections
R=pathlib.Path(sys.argv[1])
by=collections.Counter()
aftershots=0
for browser in ['chromium','webkit']:
 for w in (844,667):
  base=R/browser
  files=list((base/(str(w)+'-before')).glob('*-report.json'))
  assert len(files)==11,(browser,w,len(files))
  for f in files:
   a=json.loads(f.read_text());b=json.loads((base/(str(w)+'-after')/f.name).read_text())
   assert a['name']=='before' and b['name']=='after'
   for field in ['id','frames','digest','seen','score','calm','seed','at','end','width','dpr','height','shots']:
    assert a[field]==b[field], (a['id'],field)
   assert a['calm']==(w==667)
   by[(browser,w)]+=a['frames']
   aftershots+=len(a['shots'])
print('Matched per-frame game traces',by,'pairs',sum(by.values()),'matched checkpoints',aftershots)
rows = []
for title, key, file in [
    ("Waiting for the rebound", "lane", "lane-7879.67.png"),
    ("Turning back on defence", "turn", "turn-2661.00.png"),
    ("Lowering the shooting wrist", "turn", "turn-2664.00.png"),
    ("Showing a hand in profile", "glance-left", "glance-left-2796.00.png"),
]:
    rows.append(f"<h2>{title}</h2>")
    for browser in ["chromium", "webkit"]:
        for w in [844, 667]:
            motion = "reduced" if w == 667 else "normal"
            rows.append(f"<p>{browser.title()} · {w} px · {motion} motion</p><section>")
            for when in ["before", "after"]:
                folder = f"{browser}/{w}-{when}"
                assert (R / folder / file).is_file()
                rows.append(f'<figure><a href="{folder}/{key}-report.json">{when.title()}</a><a href="{folder}/{file}"><img loading="lazy" alt="{title}, {when}" src="{folder}/{file}"></a></figure>')
            rows.append("</section>")
page = """<!doctype html><html lang="en"><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Red #53 · match comparison</title>
<style>body{font:17px/1.45 system-ui,sans-serif;margin:3vw auto;width:94%;max-width:1720px;background:#0c1624;color:#f5f6fa}
a{display:block;color:#89e4d3;margin-bottom:8px}section{display:grid;grid-template-columns:1fr 1fr;gap:20px}
img{width:100%;image-rendering:pixelated}figure{margin:0}h2{margin-top:48px;color:#ffdb96}
@media(max-width:780px){section{grid-template-columns:1fr}}</style>
<h1>Red #53 · match comparison</h1>
<p>Find Wesrett in red beside the blond player in blue. On the second play, watch him run left under the scoring call.</p>
<p>Open each picture at game size. The captions link to frame counts, scores, ball positions and drawing cues. Each browser folder has all eleven plays.</p>
"""
page += f'<p>{sum(by.values()):,} matching frame pairs · {aftershots} pairs of screenshots</p>'
(R / "index.html").write_text(page + "\n".join(rows) + "</html>")
