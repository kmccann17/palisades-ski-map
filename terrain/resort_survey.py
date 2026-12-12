"""Stitch the USGS Sierra Nevada B22 surveys before computing snow retention."""
from pathlib import Path
from contextlib import ExitStack
import sys
import numpy as np
from PIL import Image
import rasterio
from rasterio.merge import merge
from pyproj import Transformer
from scipy.ndimage import gaussian_filter, map_coordinates

assets=Path(__file__).resolve().parents[1]/'free-ski/assets'
W,H=4096,5120
u,v=np.arange(W+1),np.arange(H+1)
lon=(2717+u/1024)*360/16384-180
lat=np.degrees(np.arctan(np.sinh(np.pi*(1-(6249+v/1024)/8192))))
step=40075016.686*np.cos(np.radians(lat[H//2]))/16384/1024

def smooth(a,b,v):
    t=np.clip((v-a)/(b-a),0,1)
    return t*t*(3-2*t)

def tile(i,j):
    a=np.asarray(Image.open(assets/f'dem/14/{i}/{j}.png'),dtype='f4')
    return a[:,:,0]*256+a[:,:,1]+a[:,:,2]/256-32768

with ExitStack() as stack:
    surveys=[stack.enter_context(rasterio.open(path)) for path in sys.argv[1:5]]
    assert all(src.crs.to_epsg()==26910 for src in surveys)
    raw,transform=merge(surveys,bounds=(732700,4334600,741300,4344500))
    assert raw.min()>1400 and raw.max()<3300
    raw=gaussian_filter(raw[0],.72)
project=Transformer.from_crs(4326,26910,always_xy=True)
base=np.block([[tile(i,j) for i in range(2717,2722)] for j in range(6249,6255)])
canopy=np.fromfile(assets/'canopy.bin',dtype='u1').reshape(601,601).astype('f4')/255
z=np.empty((H+1,W+1),dtype='f4')
trees=np.empty_like(z)
margin=np.minimum(np.minimum(u,W-u)[None,:],np.minimum(v,H-v)[:,None]).astype('f4')*step
blend=smooth(12,122,margin)
# Stream the projection in strips. Only the outside edge fades to the old grid.
for start in range(0,H+1,192):
    rows=slice(start,start+192)
    x,y=np.meshgrid(lon,lat[rows])
    e,n=project.transform(x,y)
    col,row=(~transform)*(e,n)
    assert min(col.min(),row.min())>2 and col.max()<raw.shape[1]-2 and row.max()<raw.shape[0]-2
    h=map_coordinates(raw,[row-.5,col-.5],order=1)
    orig=map_coordinates(base,np.meshgrid(v[rows]/2,u/2,indexing='ij'),order=1)
    z[rows]=orig+(h-orig)*blend[rows]
    trees[rows]=map_coordinates(canopy,[300+(39.175-y)*111319.49/16,300+(x+120.252)*86298/16],order=1)
del raw,base,margin
dy,dx=np.gradient(z,step)
slope=np.degrees(np.arctan(np.hypot(dx,dy)))
lee=np.clip((dy-dx)*.88,-1,1)
del dy,dx
hollow=np.tanh((gaussian_filter(z,6)-z)*.45)
crest=np.tanh((z-gaussian_filter(z,15))*.25)
rng=np.random.default_rng(2219)
def noise(r):
    a=gaussian_filter(rng.standard_normal(z.shape,dtype='f4'),r)
    return a/a.std()
hold=(1-.93*smooth(34,64,slope))*(.77+.52*smooth(1880,2640,z))
drift=np.clip(1+.35*lee+.37*hollow+.12*noise((5,11))+.05*noise((1.2,3.2))-.15*trees,.22,2.)
lip=smooth(.12,.8,lee)*smooth(.16,.86,crest)*(1-smooth(46,68,slope))
load=hold*drift*blend
deep=(lip*1.35+.28*np.maximum(hollow,0))*blend
assert np.isfinite(z).all() and load.max()*3.81<10.2
np.savez(sys.argv[5],z=z,load=load,deep=deep,slope=slope,step=step)
print('Survey', z.shape,step,z.min(),z.max(),load.max(),deep.max())
