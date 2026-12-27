# Registrazione inventata: una lista di titoli finti scorre con soste, tratti continui e un prezzo che cambia a meta'.
import subprocess,sys
from PIL import Image,ImageDraw,ImageFont
out='/home/claude/prova/test/tmp'; W,H=886,1920
f=lambda s,b=False: ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans'+('-Bold' if b else '')+'.ttf',s)
N=['ALFA INVENTATA','Beta World UCITS ETF Acc','Gamma Bond UCITS ETF','DELTA FINTA SPA','Epsilon Europe UCITS ETF','Zeta Small Cap UCITS','ETA ROBOTICA','Theta Emerging UCITS ETF','IOTA ENERGIA','Kappa Health UCITS ETF','LAMBDA PROVA','Mi Quantum UCITS ETF']
def rows(extra=0):
    r=[]
    for i,n in enumerate(N):
        cost=100000+i*13750; g=(12345-i*2510)+(extra if i==2 else 0); r.append((n,str(3+i*2),g,cost))
    return r
eu=lambda c,sign=False:(('+' if c>=0 and sign else '-' if c<0 else '')+f"{abs(c)//100:,}".replace(',','.')+f",{abs(c)%100:02d}")
def page(r,num):
    im=Image.new('RGB',(W,520+150*len(r)+80),'white'); d=ImageDraw.Draw(im); d.text((310,40),'Portafoglio',font=f(42),fill='#0055a0'); d.text((45,140),'Dossier '+num,font=f(27),fill='#0055a0')
    G=sum(x[2] for x in r); C=sum(x[3] for x in r); d.text((52,215),'VALORIZZAZIONE €',font=f(23),fill='#555'); d.text((590,215),'VAR €',font=f(23),fill='#555'); d.text((770,215),'VAR %',font=f(23),fill='#555')
    d.text((52,260),eu(C+G),font=f(37),fill='#222'); d.text((647,260),eu(G,True),font=f(37),fill='#008a00',anchor='ra'); d.text((834,260),eu(round(G/C*10000),True)+'%',font=f(37),fill='#008a00',anchor='ra')
    for i,(n,q,g,c) in enumerate(r):
        y=370+150*i; col='#008a00' if g>=0 else '#b52424'; d.text((36,y),n,font=f(27),fill='#0055a0'); d.text((36,y+49),'Q.ta '+q,font=f(27),fill='#808080'); d.text((643,y+49),eu(g,True)+' €',font=f(27,True),fill=col,anchor='ra'); d.text((850,y+49),eu(round(g/c*10000),True)+'%',font=f(27,True),fill=col,anchor='ra'); d.line((36,y+105,850,y+105),fill='#ddd',width=2)
    return im,eu(C+G)
def film(name,num,extra,black=False):
    p0,_=page(rows(),num); p1,t1=page(rows(extra),num); fps=10; ys=[]; top=p0.height-(H-90); y=0; ys+= [0]*12
    while y<top:
        for k in range(20): y=min(top,y+30); ys.append(y)
        ys+=[y]*(8 if (y//600)%2 else 1)
    ys+=[top]*8+list(range(top,0,-60))+[0]*12
    for ext,cod in (('webm',['-c:v','libvpx','-b:v','4M']),('mp4',['-c:v','libx264','-pix_fmt','yuv420p','-crf','20'])):
        p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s',f'{W}x{H}','-r',str(fps),'-i','-',*cod,f'{out}/{name}.{ext}'],stdin=subprocess.PIPE)
        for i,yy in enumerate(ys):
            im=Image.new('RGB',(W,H),'black' if black else 'white')
            if not black:
                src=p0 if i<len(ys)//2 else p1; im.paste(src.crop((0,yy,W,yy+H-90)),(0,90)); ImageDraw.Draw(im).text((60,30),f'9:{41+i//60}',font=f(28,True),fill='#b52424')
            p.stdin.write(im.tobytes())
        p.stdin.close(); p.wait()
    print(name,len(ys)/fps,'s',t1)
film('reg','12345678',0); film('regvivo','12345678',777); film('nero','1',0,True)

# Lista movimenti inventata che scorre, per la lettura da registrazione.
def scorri():
    import os, subprocess
    from PIL import Image
    T='test/tmp'; a=Image.open(f'{T}/mov1.png'); b=Image.open(f'{T}/mov2.png'); full=Image.new('RGB',(1206,980+368*7+900),'white'); full.paste(a.crop((0,0,1206,980+368*4-10)),(0,0)); full.paste(b.crop((0,322,1206,322+368*5)),(0,980+368*2-8))
    top=full.height-2622; ys=[0]*12
    y=0
    while y<top: y=min(top,y+45); ys.append(y)
    ys+= [top]*14
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','rgb24','-s','884x1922','-r','12','-i','-','-c:v','libvpx','-b:v','6M','-deadline','realtime',f'{T}/movimenti.webm'],stdin=subprocess.PIPE)
    for y in ys: p.stdin.write(full.crop((0,y,1206,y+2622)).resize((884,1922)).tobytes())
    p.stdin.close(); p.wait(); print('movimenti', len(ys)/12, 's')
scorri()
