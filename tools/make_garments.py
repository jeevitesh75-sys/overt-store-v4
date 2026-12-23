"""Procedural garment cutouts. Run: python3 tools/make_garments.py  (needs numpy, pillow, scipy)"""
import json, os, numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
from scipy.ndimage import gaussian_filter, distance_transform_edt, map_coordinates, zoom
W,H=1200,1400; CX=600
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','assets','garments')
rng=np.random.default_rng(4)
YY,XX=np.mgrid[0:H,0:W].astype(np.float32)

def noise(cell,sx=1,sy=1,seed=None):
    r=rng if seed is None else np.random.default_rng(seed)
    cw,ch=max(1,int(cell*sx)),max(1,int(cell*sy))
    a=r.standard_normal((H//ch+4,W//cw+4)).astype(np.float32)
    return zoom(a,(ch,cw),order=3)[:H,:W]

def spline(p,n=14):
    p=np.array(p,float); out=[]; m=len(p)
    for i in range(m):
        p0,p1,p2,p3=p[(i-1)%m],p[i],p[(i+1)%m],p[(i+2)%m]
        # repeated points make a sharp corner
        for t in np.linspace(0,1,n,endpoint=False):
            out.append(.5*((2*p1)+(-p0+p2)*t+(2*p0-5*p1+4*p2-p3)*t*t+(-p0+3*p1-3*p2+p3)*t**3))
    return out
def mask(pts,smooth=True):
    im=Image.new('L',(W*2,H*2),0); d=ImageDraw.Draw(im)
    q=spline(pts) if smooth else pts
    d.polygon([(x*2,y*2) for x,y in q],fill=255)
    return np.asarray(im.resize((W,H),Image.LANCZOS),np.float32)/255
def stroke(pts,w,smooth=False):
    im=Image.new('L',(W*2,H*2),0); d=ImageDraw.Draw(im)
    d.line([(x*2,y*2) for x,y in pts],fill=255,width=int(w*2),joint='curve')
    return np.asarray(im.resize((W,H),Image.LANCZOS),np.float32)/255
def mir(p): return [(2*CX-x,y) for x,y in p]
def sym(right): # right half listed top -> bottom
    return right+[(2*CX-x,y) for x,y in reversed(right) if abs(x-CX)>1]
def solid(c): return np.ones((H,W,3),np.float32)*np.array(c,np.float32)/255

def folds(list_,seed):
    """height field made of soft ridges: (x1,y1,x2,y2,width,depth)"""
    h=np.zeros((H,W),np.float32)
    for x1,y1,x2,y2,wd,dp in list_:
        dx,dy=x2-x1,y2-y1; L=dx*dx+dy*dy+1e-6
        t=np.clip(((XX-x1)*dx+(YY-y1)*dy)/L,0,1)
        d=np.hypot(XX-x1-t*dx,YY-y1-t*dy)
        h+=dp*np.exp(-(d/wd)**2)*np.sin(np.pi*(t*.8+.1))
    h+=noise(90,1,2.6,seed)*5+noise(34,1,2,seed+1)*1.6
    return gaussian_filter(h,5)

class Canvas:
    def __init__(s): s.rgb=np.zeros((H,W,3),np.float32); s.a=np.zeros((H,W),np.float32)
    def paint(s,m,col,a=1.0):
        k=(m*a)[...,None]
        s.rgb=s.rgb*(1-k)+col*k; s.a=np.maximum(s.a,m*a)
    def layer(s,m,albedo,hf,shadow=.35,sheen=0.0,grain=.028,rim=1.0):
        # cast shadow on layers underneath
        sh=gaussian_filter(np.roll(m,(14,6),(0,1)),14)*s.a*(1-m)*shadow
        s.rgb*=1-sh[...,None]
        gy,gx=np.gradient(hf)
        lum=1+np.clip((gx*.55+gy*.4)*.3,-.34,.3)
        d=distance_transform_edt(m>.5).astype(np.float32)
        lum*=1-.3*rim*np.exp(-d/16)-.08*rim*np.exp(-d/55)
        lum*=1.04-.1*np.clip((YY-200)/1100,0,1)
        g=(rng.standard_normal((H,W)).astype(np.float32))
        g=gaussian_filter(g,.7)*grain*1.6+noise(5,1,1)*grain*.35
        col=albedo*(lum+g)[...,None]
        if sheen: col+=(np.clip(gx*.5+gy*.3,0,1)*sheen)[...,None]
        k=m[...,None]
        s.rgb=s.rgb*(1-k)+np.clip(col,0,1)*k; s.a=np.maximum(s.a,m)
    def seam(s,pts,m,dark=.28,w=3,dash=False,off=7):
        l=stroke(pts,w)*m
        s.rgb*=1-(l*dark)[...,None]
        l2=stroke([(x,y+off) for x,y in pts],1.6)*m
        if dash: l2*=((XX+YY)%14<9)
        s.rgb+= (l2*.09)[...,None]
    def save(s,name,widen=1.0):
        arr=np.dstack([np.clip(s.rgb,0,1),np.clip(s.a,0,1)])
        im=Image.fromarray((arr*255).astype(np.uint8),'RGBA')
        if widen!=1:
            big=im.resize((int(W*widen),H),Image.LANCZOS); im=Image.new('RGBA',(W,H))
            im.paste(big,((W-big.width)//2,0))
        box=im.getchannel('A').point(lambda v:255 if v>10 else 0).getbbox()
        im.crop(box).save(os.path.join(OUT,name+'.png'),optimize=True)
        meta[name]={'x':box[0],'y':box[1],'w':box[2]-box[0],'h':box[3]-box[1]}
        print(name,meta[name])
meta={}

def inner_neck(c,col,w=92,top=188,depth=74):
    m=mask([(CX-w,top+8),(CX,top-6),(CX+w,top+8),(CX+w*.55,top+depth*.8),(CX,top+depth),(CX-w*.55,top+depth*.8)])
    c.layer(m,solid(col),folds([],9),shadow=0,rim=1.6)
def band(c,pts,width,col,m,ribs=True,seed=3):
    b=stroke(pts,width,True)
    alb=solid(col)
    if ribs: alb*=(1+.07*np.sin(XX*.9))[...,None]
    c.layer(b,alb,folds([],seed),shadow=.25,rim=.5)

def body_folds(j=0):
    return [(470,420,520,900,26,26),(720,470,690,1000,30,-30),(430,330,560,520,22,18),(770,330,650,540,22,-16),
            (520,900,470,1180,34,30),(640,760,700,1190,30,26),(560,1000,600,1200,20,-22),(400,1080,620,1040+j,26,14),
            (340,300,440,470,16,24),(860,300,760,470,16,-24)]

def tee(name,albedo,neck_col,collar_col,graphic=None,seed=11,base=None):
    c=Canvas()
    body=mask([(690,188),(800,225),(905,268),(895,330),(852,470),(838,640),(850,900),(868,1140),(866,1180),
               (740,1192),(600,1180),(470,1194),(334,1178),(332,1140),(350,900),(362,640),(348,470),(305,330),(295,268),(400,225),(510,188),(555,232),(600,252),(645,232)])
    inner_neck(c,neck_col)
    hf=folds(body_folds(),seed)
    alb=albedo(hf)
    if graphic is not None: graphic(alb,hf)
    c.layer(body,alb,hf)
    for sx in (1,-1):
        p=[(800,226),(905,268),(985,370),(1062,560),(1068,590),(945,646),(930,640),(880,540),(842,455),(820,330)]
        if sx<0: p=mir(p)
        sl=mask(p)
        d=sx
        hs=folds([(CX+d*240,300,CX+d*400,560,18,22),(CX+d*300,330,CX+d*330,590,20,-18),(CX+d*230,430,CX+d*330,470,16,16)],seed+5+sx)
        a=albedo(hs)
        c.layer(sl,a,hs,shadow=.3)
        hem=[(1062,572),(938,628)]; hem=mir(hem) if sx<0 else hem
        c.seam(hem,sl,.3,3,True)
    c.seam([(362,1150),(470,1163),(600,1150),(740,1163),(840,1150)],body,.22,3,True)
    band(c,[(508,192),(535,226),(568,250),(600,256),(632,250),(665,226),(692,192)],25,collar_col,body)
    c.save(name)

# 01 core tee
def core_g(alb,hf):
    cx,cy=742,430
    pts=[]
    for i in range(16):
        r=50 if i%2==0 else 17; a=i*np.pi/8+.15
        pts.append((cx+r*np.cos(a),cy+r*np.sin(a)*1.05))
    m=mask(pts,False)[...,None]; alb[:]=alb*(1-m)+solid((232,98,34))*m
    t=Image.new('L',(W,H),0); d=ImageDraw.Draw(t)
    f=ImageFont.load_default(size=26); d.text((742,496),'OVERT / 04',font=f,fill=255,anchor='mm')
    k=(np.asarray(t,np.float32)/255)[...,None]; alb[:]=alb*(1-k)+solid((30,30,30))*k
tee('core-tee',lambda hf:solid((236,233,224)),(188,184,174),(226,222,212),core_g)

# 05 solar tee
def tiedye(hf):
    dx,dy=XX-585,YY-580+hf*1.5
    dx=dx+noise(70,seed=21)*7; dy=dy+noise(70,seed=22)*7
    r=np.hypot(dx,dy)+1; a=np.arctan2(dy,dx)
    v=np.sin(3*a-r/24+noise(26,seed=23)*.18+noise(4,9,1,seed=24)*.3+np.sin(a*46+noise(30,seed=25)*3)*.38)
    t=np.clip(v*.85+.5+noise(90,seed=26)*.12,0,1)[...,None]
    lime=solid((206,240,28)); dark=solid((18,62,34)); mid=solid((92,148,24))
    col=np.where(t<.5,dark*(1-t*2)+mid*t*2,mid*(2-t*2)+lime*(t*2-1))
    col=col*(1-np.clip(1-r/70,0,1)[...,None])+solid((238,252,130))*np.clip(1-r/70,0,1)[...,None]
    return col.astype(np.float32)
tee('solar-tee',tiedye,(24,62,30),(34,82,36),seed=31)

# 03 velocity tank
def tank():
    c=Canvas()
    out=[(690,190),(765,212),(788,235),(778,330),(792,450),(840,535),(846,580),(838,900),(862,1190),(835,1215),(790,1192),(750,1222),(690,1196),(640,1214),(560,1192),(500,1220),(455,1194),(405,1216),(338,1190),(362,900),(354,580),(360,535),(408,450),(422,330),(412,235),(435,212),(510,190),(545,250),(600,276),(655,250)]
    body=mask(out)
    inner_neck(c,(34,34,36),depth=96)
    hf=folds(body_folds(),41)
    wash=noise(120,seed=42)*.045+noise(30,seed=43)*.025+noise(7,seed=44)*.02
    alb=solid((58,58,61))+wash[...,None]
    streak=noise(3,22,1,seed=45)
    X=XX+hf; Yw=YY
    paint=np.zeros((H,W),np.float32)
    for y0,slope,th,x1,x2 in [(640,-.34,44,385,845),(760,-.40,26,370,740),(590,-.22,15,520,850),(850,-.36,11,360,600)]:
        line=y0+slope*(X-600)+34*np.sin(X/95)
        u=np.clip((X-x1)/(x2-x1),0,1)
        d=np.abs(Yw-line+noise(16,seed=46)*9)
        width=th*np.maximum(np.sin(np.pi*u),0)**.7+1
        rough=np.clip(noise(5,7,1,seed=47)*.55+.75,0,1)
        paint=np.maximum(paint,np.clip((width-d)/8,0,1)*rough*((X>x1)&(X<x2)))
    sp=(noise(7,seed=48)>2.2).astype(np.float32)*np.exp(-((YY-(690-.34*(XX-600)))/110)**2)
    paint=np.clip(paint+gaussian_filter(sp,.8),0,1)[...,None]
    alb=alb*(1-paint)+solid((226,223,214))*paint
    c.layer(body,alb.astype(np.float32),hf,grain=.06)
    for x,y,a,b in [(548,352,34,9),(770,1112,46,13),(430,1010,20,6)]:
        hole=np.clip(1.4-np.hypot((XX-x+noise(6,seed=50)*5)/a,(YY-y+noise(6,seed=51)*4)/b),0,1)
        c.rgb=c.rgb*(1-np.clip(hole*3,0,1)[...,None])+solid((20,20,22))*np.clip(hole*3,0,1)[...,None]
        for k in range(-2,3): c.paint(stroke([(x-a*.6,y+k*4),(x+a*.6,y+k*4+rng.integers(-4,4))],1.6)*(hole>0),solid((140,140,138)),.6)
    for side in (lambda p:p, mir):
        band(c,side([(766,216),(785,238),(777,330),(791,448),(838,533)]),15,(44,44,47),body,False)
    band(c,[(508,193),(540,240),(570,268),(600,276),(630,268),(660,240),(692,193)],22,(46,46,49),body)
    c.save('velocity-tank',1.28)
tank()

# 04 away jersey
def jersey():
    c=Canvas(); blue=(22,52,178)
    body=mask([(690,188),(810,228),(905,268),(890,340),(848,480),(838,700),(858,1000),(872,1175),(740,1196),(600,1188),(460,1196),(328,1175),(342,1000),(362,700),(352,480),(310,340),(295,268),(390,228),(510,188),(560,250),(600,296),(640,250)])
    inner_neck(c,(12,26,96),depth=100)
    mesh=lambda: solid(blue)*(1+.045*((np.sin(XX*1.25)*np.sin(YY*1.25))))[...,None]
    hf=folds(body_folds(30),61); c.layer(body,mesh(),hf,sheen=.11)
    c.seam([(360,520),(440,450),(600,425),(760,450),(840,520)],body,.3,3,True)
    for sx,side in ((1,lambda p:p),(-1,mir)):
        sl=mask(side([(800,228),(905,268),(995,400),(1085,590),(1080,615),(950,672),(935,660),(885,545),(845,465),(815,330)]))
        hs=folds([(CX+sx*240,300,CX+sx*400,570,18,22),(CX+sx*300,340,CX+sx*330,600,20,-18)],66+sx)
        c.layer(sl,mesh(),hs,sheen=.11)
        for k in range(3):
            o=k*27
            st=stroke(side([(725+o*.9,197+o*.25),(815+o,240),(915+o*.85,330-o*.3),(1090-o*.2,585-o*1.0)]),13)*np.clip(body+sl,0,1)
            c.paint(st*.97,np.clip(solid((238,238,232))*(1+np.gradient(hs)[1]*.12)[...,None],0,1))
        c.seam(side([(1076,588),(946,650)]),sl,.3,4,True)
    band(c,[(508,193),(548,246),(600,300),(652,246),(692,193)],22,(232,226,208),body)
    for side in (lambda p:p,mir):
        flap=mask(side([(694,184),(694,184),(734,214),(716,268),(668,300),(668,300),(604,304),(604,304),(652,252),(684,196)]))
        c.layer(flap,solid((236,230,213)),folds([],70),shadow=.4,rim=.5)
    c.seam([(372,1150),(600,1160),(830,1150)],body,.25,4,True)
    c.save('away-jersey')
jersey()

# 02 track jacket (varsity)
def rib(c,pts,seed,stripes=True):
    m=mask(pts,False); ys=[p[1] for p in pts]; y0,y1=min(ys),max(ys)
    alb=solid((17,17,19))
    if stripes:
        v=(YY-y0)/(y1-y0)
        s=(((v>.2)&(v<.36))|((v>.62)&(v<.78)))[...,None]
        alb=np.where(s,solid((228,219,196)),alb).astype(np.float32)
    alb=alb*(1+.13*np.sin(XX*.75))[...,None]
    c.layer(m,alb,folds([],seed),shadow=.3,rim=.7)
def jacket():
    c=Canvas(); black=(25,25,28); cream=(229,220,196)
    body=mask([(690,190),(810,228),(898,275),(880,360),(850,500),(846,800),(848,1070),(836,1110),(600,1120),(364,1110),(352,1070),(354,800),(350,500),(320,360),(302,275),(390,228),(510,190),(560,240),(600,262),(640,240)])
    inner_neck(c,(10,10,12))
    hf=folds(body_folds(),81)
    wool=solid(black)*(1+noise(4,seed=82)*.09)[...,None]
    c.layer(body,wool.astype(np.float32),hf,grain=.05)
    for side in (lambda p:p,mir):
        sl=mask(side([(792,228),(905,275),(975,400),(1030,640),(1058,900),(1055,985),(945,1005),(925,940),(892,700),(852,520),(818,350)]))
        sx=1 if side([(700,0)])[0][0]>600 else -1
        hs=folds([(CX+sx*260,320,CX+sx*380,900,24,30),(CX+sx*300,600,CX+sx*420,640,18,28),(CX+sx*310,720,CX+sx*440,690,16,-26),(CX+sx*330,860,CX+sx*440,900,18,24)],84+sx)
        c.layer(sl,solid(cream),hs,shadow=.5,sheen=.08)
        rib(c,side([(945,985),(1055,968),(1042,1060),(958,1074)]),86)
        c.seam(side([(778,800),(742,905)]),body,.7,13,False,11)
    rib(c,[(360,1092),(600,1102),(840,1092),(832,1192),(600,1200),(368,1192)],87)
    c.paint(stroke([(600,262),(600,1198)],3),solid((0,0,0)),.8)
    c.paint(stroke([(625,270),(625,1096)],2)*body,solid((90,90,96)),.6)
    for y in range(330,1180,128):
        r=np.hypot(XX-612,YY-y)
        c.paint(np.clip(15-r,0,1),solid((222,214,192))*(1-(YY-y+XX-612)[...,None]*.008))
        c.paint(np.clip(5-r,0,1),solid((130,124,110)))
    col=stroke([(505,196),(545,238),(600,262),(655,238),(695,196)],44,True)
    v=stroke([(505,196),(545,238),(600,262),(655,238),(695,196)],30,True)-stroke([(505,196),(545,238),(600,262),(655,238),(695,196)],18,True)
    c.layer(col,np.where((v>.5)[...,None],solid(cream),solid((17,17,19))).astype(np.float32),folds([],88),rim=.5)
    c.save('track-jacket')
jacket()

# 06 transit hood
def hoodie():
    c=Canvas(); navy=(23,31,52)
    fl=lambda s: (solid(navy)*(1+noise(3,seed=s)*.06)[...,None]).astype(np.float32)
    hood_back=mask([(600,150),(700,163),(775,225),(790,330),(720,420),(600,450),(480,420),(410,330),(425,225),(500,163)])
    body=mask([(720,235),(830,262),(925,315),(900,420),(868,560),(860,850),(862,1090),(850,1120),(600,1128),(350,1120),(338,1090),(340,850),(332,560),(300,420),(275,315),(370,262),(480,235),(600,300)])
    hf=folds(body_folds(),91); c.layer(body,fl(92),hf,sheen=.05,grain=.05)
    for sx,side in ((1,lambda p:p),(-1,mir)):
        sl=mask(side([(810,258),(930,318),(1000,450),(1052,700),(1075,950),(1068,1040),(955,1055),(938,980),(905,720),(862,560),(838,380)]))
        hs=folds([(CX+sx*260,350,CX+sx*390,950,28,34),(CX+sx*300,640,CX+sx*440,690,20,32),(CX+sx*320,780,CX+sx*460,740,17,-30),(CX+sx*340,910,CX+sx*460,950,20,28)],94+sx)
        c.layer(sl,fl(95),hs,shadow=.55,sheen=.05,grain=.05)
        cuff=mask(side([(955,1035),(1070,1020),(1052,1120),(968,1132)]),False)
        c.layer(cuff,fl(96)*(1+.14*np.sin(XX*.7))[...,None],folds([],97))
    hem=mask([(342,1100),(600,1110),(858,1100),(848,1196),(600,1204),(352,1196)],False)
    c.layer(hem,fl(98)*(1+.14*np.sin(XX*.7))[...,None],folds([],99))
    c.layer(hood_back,fl(100),folds([(470,230,520,420,22,26),(730,230,680,420,22,-26)],101),shadow=.5,sheen=.06,grain=.05)
    lining=mask([(600,205),(668,225),(705,290),(668,372),(600,425),(532,372),(495,290),(532,225)])
    c.layer(lining,solid((9,13,25)),folds([(560,250,600,400,18,20)],102),shadow=0,rim=1.8)
    for side in (lambda p:p,mir):
        flap=mask(side([(668,212),(752,240),(766,330),(700,420),(610,465),(604,430),(668,372),(705,290)]))
        c.layer(flap,fl(103),folds([(720,250,650,430,16,22)],104),shadow=.6,sheen=.07,grain=.05,rim=.8)
    c.paint(stroke([(600,440),(600,1196)],9),solid((8,10,18)),.9)
    c.paint(stroke([(600,445),(600,1190)],4)*((YY%9)<5),solid((112,120,140)),.9)
    c.paint(mask([(592,452),(608,452),(611,505),(589,505)],False),solid((120,126,142)))
    for side in (lambda p:p,mir):
        c.paint(stroke(side([(648,400),(664,500),(657,600),(668,690)]),9),solid((52,62,90)))
        c.paint(stroke(side([(668,690),(670,728)]),11),solid((132,138,152)))
        pk=side([(660,830),(792,880),(826,1096)])
        c.seam(pk,body,.55,7,True,10)
    c.save('transit-hood')
hoodie()

# hanger (same coordinate space; pivot on the rail = (600,44))
def hanger():
    S=4; im=Image.new('RGBA',(W*S,400*S),(0,0,0,0)); d=ImageDraw.Draw(im)
    P=lambda p:[(x*S,y*S) for x,y in p]
    hook=[(600+34*np.cos(a),70+34*np.sin(a)) for a in np.radians(np.linspace(165,405,60))]
    hook+=[(612,108),(601,122),(600,150)]
    def line(p,w,col):
        d.line(P(p),fill=col,width=w*S,joint='curve')
        for x,y in (p[0],p[-1]): d.ellipse(P([(x-w/2,y-w/2),(x+w/2,y+w/2)]),fill=col)
    line(hook,11,(52,54,58,255)); line(hook,4,(150,154,160,255))
    wood=spline([(600,142),(628,148),(700,182),(820,236),(880,268),(884,292),(862,300),(760,262),(680,236),(600,228),(520,236),(440,262),(338,300),(316,292),(320,268),(380,236),(500,182),(572,148)])
    d.polygon(P(wood),fill=(17,17,19,255))
    line([(330,272),(500,190),(585,152)],5,(84,86,92,255))
    im=im.resize((W,400),Image.LANCZOS); im.save(os.path.join(OUT,'hanger.png'),optimize=True)
hanger()
json.dump(meta,open(os.path.join(OUT,'layout.json'),'w'),indent=1)
