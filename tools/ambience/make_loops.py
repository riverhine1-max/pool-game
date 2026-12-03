import subprocess, numpy as np, soundfile as sf, sys, json
SR=22050
def load(f):
    subprocess.run(['ffmpeg','-y','-v','error','-i',f,'-ac','1','-ar',str(SR),'tmp.wav'],check=True)
    x,_=sf.read('tmp.wav'); return x.astype(np.float64)
def best(x,L,step=1.0):
    n=int(L*SR); w=int(SR*0.25); best=None
    for s in np.arange(0,max(0.01,len(x)/SR-L-3),step):
        a=int(s*SR); seg=x[a:a+n+int(3*SR)]
        if len(seg)<n: break
        r=np.array([np.sqrt(np.mean(seg[i:i+SR]**2)+1e-12) for i in range(0,n-SR,SR//2)])
        db=20*np.log10(r+1e-9); sh=np.array([np.sqrt(np.mean(seg[i:i+w]**2)+1e-12) for i in range(0,n,w)]); shd=20*np.log10(sh+1e-9)
        score=np.std(db)+0.6*(shd.max()-np.median(shd))
        if best is None or score<best[0]: best=(score,s)
    return best
def loopify(x,s,L,c=2.5):
    a=int(s*SR); n=int(L*SR); k=int(c*SR); seg=x[a:a+n+k]
    out=seg[:n].copy(); fi=np.linspace(0,1,k)**1; fo=1-fi
    out[:k]=seg[:k]*np.sqrt(fi)+seg[n:n+k]*np.sqrt(fo)       # equal-power crossfade of the tail into the head
    return out
def write(name,x,target_db=-26):
    r=np.sqrt(np.mean(x**2)); x=x*10**(target_db/20)/r; x=np.clip(x,-0.98,0.98)
    sf.write('tmp2.wav',x,SR); subprocess.run(['ffmpeg','-y','-v','error','-i','tmp2.wav','-ac','1','-ar',str(SR),'-c:a','libmp3lame','-b:a','40k',name+'.mp3'],check=True)
def lp(x,fc):
    X=np.fft.rfft(x); f=np.fft.rfftfreq(len(x),1/SR); X*=1/(1+(f/fc)**6); return np.fft.irfft(X,len(x))
job=sys.argv[1]
if job=='bar':
    x=load('bar3.mp3'); sc,s=best(x,26); print('bar3',sc,s); write('amb_cornerbar',loopify(x,s,26))
elif job=='bowl':
    x=load('bowl.mp3'); sc,s=best(x,28); print('bowl',sc,s); write('amb_bowling',loopify(x,s,28))
elif job=='roof':
    x=load('roof1.mp3'); sc,s=best(x,26); print('roof',sc,s); write('amb_rooftop',loopify(x,s,26))
elif job=='back':
    x=load('bar2.mp3'); y=lp(x,1500); r=load('room.mp3'); sc,s=best(r,18); rr=r[int(s*SR):int(s*SR)+len(y)]
    n=min(len(y),len(rr)); mix=y[:n]*0.8/np.sqrt(np.mean(y[:n]**2))+rr[:n]*0.9/np.sqrt(np.mean(rr[:n]**2)); L=(n/SR)-3
    write('amb_backroom',loopify(mix,0,L,2.0))
