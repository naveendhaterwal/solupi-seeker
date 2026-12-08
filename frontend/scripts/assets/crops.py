import json,sys
from PIL import Image, ImageDraw
R='/Users/n2/Desktop/SolUpi/frontend/images/'
IM={'home':'142a89f5-6f59-4735-add0-75fdf5596842.png','splash':'7befdbbd-fe30-4746-8f7e-37aa48f9ddba.png','brand':'9528cceb-8cbc-4763-a8fb-892a1a27cfbf.png',
'success':'260d2bc8-dafc-406d-8e33-16ca53214043.png','onb':'2f8bb573-93ba-4a2d-bb36-3189fce4a845.png','allset':'399dd5f0-0162-4526-bc03-2053c2fd9ea2.png',
'merchant':'549ffaf1-6194-4bd4-b785-9a5348aa0af9.png','wallet1':'6020c72f-7e86-4f2f-a150-0c86647cb3d1.png','confirm':'7458702b-7e42-4c49-ae6b-22680d150d13.png',
'send':'7f60a0e1-0b70-4db6-9ee8-a763c9ce353c.png','profile':'a88869e4-b565-47dc-ad0f-c0011da5980b.png','activity':'cba74d6c-04b4-4c78-aed9-02b5ee991712.png',
'wallet2':'de9380ad-0729-4235-afd0-d985fd20761f.png','scan':'fafdcfb0-8d95-402b-9892-c44307fcac99.png'}
spec=json.load(open(sys.argv[1]))
tiles=[]
for name,(src,box) in spec.items():
  c=Image.open(R+IM[src]).convert('RGBA').crop(tuple(box)); c.save(name+'.png'); tiles.append((name,c))
W=1100; x=y=0; rowh=0; pos=[]
for n,c in tiles:
  t=c.copy(); t.thumbnail((260,260))
  if x+t.width>W: x=0; y+=rowh+30; rowh=0
  pos.append((n,t,x,y)); x+=t.width+20; rowh=max(rowh,t.height)
sheet=Image.new('RGB',(W,y+rowh+30),(200,120,200)); d=ImageDraw.Draw(sheet)
for n,t,x,y in pos: sheet.paste(t,(x,y),t); d.text((x,y+t.height+4),n,fill=(0,0,0))
sheet.save('sheet.png')
