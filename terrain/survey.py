"""Resample the USGS 1 m bare-earth survey on the local Mercator tile."""
from pathlib import Path
import sys
import numpy as np
from PIL import Image
import rasterio
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, map_coordinates

assets=Path(__file__).resolve().parents[1]/'free-ski/assets'
N=1024
y,x=np.mgrid[:N+1,:N+1].astype('f8')
lon=(2719+x/N)*360/16384-180
lat=np.degrees(np.arctan(np.sinh(np.pi*(1-(6250+y/N)/8192))))
step=40075016.686*np.cos(np.radians(lat[N//2,0]))/16384/N
def smooth(a,b,v):
    t=np.clip((v-a)/(b-a),0,1)
    return t*t*(3-2*t)
with rasterio.open(sys.argv[1]) as src:
    e,n=Transformer.from_crs(4326,src.crs,always_xy=True).transform(lon,lat)
    cols,rows=(~src.transform)*(e,n)
    left,top=int(cols.min())-6,int(rows.min())-6
    win=rasterio.windows.Window(left,top,int(cols.max())-left+8,int(rows.max())-top+8)
    raw=src.read(1,window=win)
    assert raw.min()>1400 and raw.max()<3300
    dem=map_coordinates(gaussian_filter(raw,.72),[rows-top-.5,cols-left-.5],order=1)
def tile(i,j):
    a=np.asarray(Image.open(assets/f'dem/14/{i}/{j}.png'),dtype='f4')
    return a[:,:,0]*256+a[:,:,1]+a[:,:,2]/256-32768
base=np.block([[tile(i,j) for i in (2719,2720)] for j in (6250,6251)])
base=map_coordinates(base,[y/2,x/2],order=1)
margin=np.minimum.reduce([x,y,N-x,N-y])*step
blend=smooth(12,122,margin)
z=dem*blend+base*(1-blend)
dy,dx=np.gradient(z,step)
slope=np.degrees(np.arctan(np.hypot(dx,dy)))
# Prevailing southwest wind. Lower the snow load on windward ribs and
# deposit it in hollows and along the leeward side of the crest.
lee=np.clip((dy-dx)*.88,-1,1)
hollow=np.tanh((gaussian_filter(z,6)-z)*.45)
crest=np.tanh((z-gaussian_filter(z,15))*.25)
rng=np.random.default_rng(2219)
def noise(r):
    a=gaussian_filter(rng.normal(size=z.shape),r)
    return a/a.std()
swell=noise((5,11))
ripple=noise((1.2,3.2))
canopy=np.fromfile(assets/'canopy.bin',dtype='u1').reshape(601,601).astype(float)/255
trees=map_coordinates(canopy,[300+(39.175-lat)*111319.49/16,300+(lon+120.252)*86298/16],order=1)
hold=(1-.93*smooth(34,64,slope))*(.77+.52*smooth(1880,2640,z))
drift=np.clip(1+.35*lee+.37*hollow+.12*swell+.05*ripple-.15*trees,.22,2.0)
lip=smooth(.12,.8,lee)*smooth(.16,.86,crest)*(1-smooth(46,68,slope))
load=hold*drift*blend
deep=(lip*1.35+.28*np.maximum(hollow,0))*blend
assert np.isfinite(z).all()
np.savez(sys.argv[2],z=z.astype('f4'),load=load.astype('f4'),deep=deep.astype('f4'),slope=slope.astype('f4'),step=step)
print('Pitch',step,'heights',z.min(),z.max(),'drift',load.max(),deep.max())
