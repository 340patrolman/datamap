# 데이터 압축지도·보여주기에 쓰는 얼굴 한 줄과 서 있는 그림(오려 낸 그림에서 · 할머니는 허리 위만)
from rig import *; from PIL import Image
def hair(a,k,box):                         # 머리칼만 은빛으로
    f=a.astype(np.float32); c=f[...,:3]; v=c.max(2); yy,xx=np.mgrid[0:a.shape[0],0:a.shape[1]]; m=np.zeros(a.shape[:2],np.float32)
    for x0,y0,x1,y1 in box: m=np.maximum(m,((xx>=x0)&(xx<x1)&(yy>=y0)&(yy<y1)).astype(np.float32))
    m*=np.clip((128-v)/30,0,1)*np.clip((v-22)/22,0,1); m=cv2.GaussianBlur(m,(0,0),1.2)[...,None]; g=c.mean(2,keepdims=True)*1.55+74; f[...,:3]=np.clip(c*(1-m*k)+np.concatenate([g*1.0,g*.985,g*.97],2)*m*k,0,255); return f.astype(np.uint8)
def crop(a,b): 
    x0,y0,x1,y1=b; H,W=a.shape[:2]; o=np.zeros((y1-y0,x1-x0,4),np.uint8); sx0,sy0,sx1,sy1=max(0,x0),max(0,y0),min(W,x1),min(H,y1); o[sy0-y0:sy1-y0,sx0-x0:sx1-x0]=a[sy0:sy1,sx0:sx1]; return o
def cell(a,b,n=96):
    f=pm(crop(a,b)); f=cv2.resize(f,(n,n),interpolation=cv2.INTER_AREA); yy=np.mgrid[0:n,0:n][0]; f*=np.clip((n-1-yy)/5,0,1)[...,None]; return f
def save(f,p,q=84): al=np.maximum(f[...,3:],1e-3); c=np.dstack([np.clip(f[...,2::-1]/al,0,1),f[...,3]]); Image.fromarray((np.clip(c,0,1)*255+.5).astype(np.uint8),'RGBA').save(p,quality=q,alpha_quality=92,method=6)
cop,boy,girl,man,gran=[rd('fig_'+n) for n in('cop','boy','girl','man','gran')]; HB=[(0,0,477,128),(60,100,190,235),(312,100,420,230)]
hf=cv2.imread('head_f0.png',-1); hf=(np.dstack([hf[...,:3],hf[...,3]])).astype(np.uint8)
C=[cell(cop,(80,-10,445,355)),cell(hf,(0,-6,650,644)),cell(boy,(-10,-10,390,390)),cell(girl,(30,-10,440,400)),cell(man,(68,-10,418,340)),cell(hair(man,.38,HB),(68,-10,418,340)),cell(hair(man,.95,HB),(68,-10,418,340)),cell(gran,(48,-10,408,350))]
two=np.zeros((96,96,4),np.float32); a=cell(man,(68,-10,418,340),66); b=cell(girl,(30,-10,440,400),60); two[6:72,2:68]=a; r=two[34:94,36:96]; r*=1-b[...,3:]; r+=b; C.append(two)
S=np.concatenate(C,1); save(S,'faces.webp'); bg=np.float32([246,247,248])/255; v=S[...,:3]*1+bg*(1-S[...,3:]); cv2.imwrite('fc.png',(np.concatenate([v,cv2.resize(v,None,fx=.27,fy=.27,interpolation=cv2.INTER_AREA)[:, :] if False else v*0],0)*255).astype(np.uint8)[:96])
for n,a,h in(('cop',label(pm(cop),(341,535,86,60),2.5),420),('boy',pm(boy),300),('girl',pm(girl),260),('man',pm(man),400)):
    k=h/a.shape[0]; save(cv2.resize(a,None,fx=k,fy=k,interpolation=cv2.INTER_AREA),f'st_{n}.webp')
g=pm(gran)[:640]; save(cv2.resize(g,None,fx=.42,fy=.42,interpolation=cv2.INTER_AREA),'st_gran.webp')
import os; print({n:os.path.getsize(n) for n in('faces.webp','st_cop.webp','st_boy.webp','st_girl.webp','st_man.webp','st_gran.webp')})
