from PIL import Image, ImageDraw, ImageFilter, ImageChops
import os, math
R='/Users/n2/Desktop/SolUpi/frontend/images/'
OUT='/Users/n2/Desktop/SolUpi/frontend/assets/images/'
for d in ['logos','photos','illustrations','backgrounds']: os.makedirs(OUT+d,exist_ok=True)
def open_(n): return Image.open(n+'.png').convert('RGBA')
def circle(im,size=192,inset=7):
  im=im.resize((size,size),Image.LANCZOS); ss=4
  m=Image.new('L',(size*ss,size*ss),0); ImageDraw.Draw(m).ellipse((inset*ss,inset*ss,(size-inset)*ss,(size-inset)*ss),fill=255)
  im.putalpha(m.resize((size,size),Image.LANCZOS)); return im
def key(im,soft=(10,34)):
  # bg colour = median of the four corners; alpha ramps with colour distance
  px=im.load(); w,h=im.size; cs=[px[1,1],px[w-2,1],px[1,h-2],px[w-2,h-2]]
  bg=tuple(sorted(c[i] for c in cs)[1] for i in range(3))
  a=Image.new('L',im.size); ap=a.load(); lo,hi=soft
  for y in range(h):
    for x in range(w):
      r,g,b,_=px[x,y]; d=math.sqrt((r-bg[0])**2+(g-bg[1])**2+(b-bg[2])**2)
      ap[x,y]=int(max(0,min(1,(d-lo)/(hi-lo)))*255)
  im.putalpha(a); return im
logos={'logo_starbucks':'starbucks','logo_amazon':'amazon','logo_amazon_dark':'amazon-dark','logo_swiggy':'swiggy','logo_zomato':'zomato',
 'logo_blinkit':'blinkit','logo_ola':'ola','logo_upi_arrow':'upi-arrow','logo_usdt':'usdt','logo_usdc':'usdc','usdc_big':'usdc-lg','logo_solana_circle2':'solana'}
for k,v in logos.items(): circle(open_(k)).save(OUT+'logos/'+v+'.png',optimize=True)
for k,v in {'photo_mom':'mom','photo_priya':'priya'}.items(): circle(open_(k),inset=3).save(OUT+'photos/'+v+'.png',optimize=True)
# UPI wordmark (rectangular, keyed)
up=open_('logo_upi_word'); up=up.resize((up.width*3,up.height*3),Image.LANCZOS); key(up,(14,60)).save(OUT+'logos/upi-wordmark.png')
def feather(im,edge=28):
  w,h=im.size; m=Image.new('L',(w,h),0); d=ImageDraw.Draw(m)
  for i in range(edge): d.rectangle((i,i,w-1-i,h-1-i),outline=int(255*(i+1)/edge))
  d.rectangle((edge,edge,w-1-edge,h-1-edge),fill=255)
  a=im.getchannel('A'); im.putalpha(ImageChops.multiply(a,m)); return im
# illustrations
def trim(im,box): return im.crop(box)
key(trim(open_('onb_wallet'),(0,0,438,375)),(8,30)).save(OUT+'illustrations/onboarding-wallet.png',optimize=True)
feather(trim(open_('onb_phone'),(0,0,455,440)),36).save(OUT+'illustrations/onboarding-scan.png',optimize=True)
feather(open_('promo_upi_phone'),20).save(OUT+'illustrations/promo-upi-scan.png',optimize=True)
key(open_('success_check'),(6,26)).save(OUT+'illustrations/success-check.png',optimize=True)
key(open_('allset_receipt'),(6,22)).save(OUT+'illustrations/receipt-done.png',optimize=True)
# splash wave: paint out 'Powered by Solana' + home indicator by reflecting rows above
w=open_('splash_wave'); W,H=w.size
def patch(img,x0,y0,x1,y1):
  h=y1-y0; src=img.crop((x0,y0-h,x1,y0)).transpose(Image.FLIP_TOP_BOTTOM)
  m=Image.new('L',(x1-x0,h),255).filter(ImageFilter.GaussianBlur(0)); img.paste(src,(x0,y0))
patch(w,230,1690-760-8,620,1745-760+8)
patch(w,280,1820-760,560,1845-760)
w=w.crop((0,140,W,H)).convert('RGB'); w.save(OUT+'backgrounds/wave.jpg',quality=88)
# camera
open_('camera_feed').convert('RGB').resize((690,674),Image.LANCZOS).save(OUT+'backgrounds/camera-feed.jpg',quality=86)
sf=open_('scanner_full').convert('RGB').filter(ImageFilter.GaussianBlur(28))
sf=ImageChops.multiply(sf,Image.new('RGB',sf.size,(150,150,150))); sf.save(OUT+'backgrounds/camera-ambient.jpg',quality=80)
print('done')
