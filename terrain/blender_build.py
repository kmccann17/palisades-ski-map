"""Run in a dedicated bpy process. Bake the editable surface into the web grid."""
import sys, math, os
from pathlib import Path
import numpy as np
import bpy
from mathutils import Vector

source,scene_file,web_file=sys.argv[-3:]
survey=np.load(source)
resort=survey['z'].shape==(5121,4097)
stride=2 if resort and not os.getenv('FULL_RES') else 1
d={k:survey[k][::stride,::stride].copy() for k in ('z','load','deep','slope')}
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene
scene.name='Palisades Tahoe   /   Olympic Valley + Alpine Meadows' if resort else 'KT-22   /   The Fingers'
scene.unit_settings.system='METRIC'
z=d['z']
ny,nx=z.shape
step=float(survey['step'])*stride
y,x=np.mgrid[:ny,:nx].astype("f4")
pos=np.stack(((x-(nx-1)/2)*step,((ny-1)/2-y)*step,z-2100),-1).astype('f4').reshape(-1,3)
i=(y[:-1,:-1]*nx+x[:-1,:-1]).astype('i4')
faces=np.stack((i,i+nx,i+nx+1,i+1),-1).reshape(-1,4)
del x,y,i
mesh=bpy.data.meshes.new(f'USGS 3DEP • {step:.2f} m sample spacing')
mesh.vertices.add(len(pos))
mesh.vertices.foreach_set('co',pos.ravel())
mesh.loops.add(faces.size)
mesh.loops.foreach_set('vertex_index',faces.ravel())
mesh.polygons.add(len(faces))
mesh.polygons.foreach_set('loop_start',np.arange(0,faces.size,4,dtype='i4'))
mesh.polygons.foreach_set('use_smooth',np.ones(len(faces),dtype=bool))
mesh.update(calc_edges=True)
obj=bpy.data.objects.new('Palisades Tahoe  |  Snow surface' if resort else 'KT-22  |  Snow surface',mesh)
scene.collection.objects.link(obj)
bpy.context.view_layer.objects.active=obj
obj.select_set(True)
obj['Datum offset (m)']=2100
obj['Source']='USGS 3DEP CA SierraNevada B22 • 10 x73–74 y434–435' if resort else 'USGS 1M 10 x73y435 CA SierraNevada B22 • tile 14/2719/6250'
obj['Snow (in)']=72.0
obj.id_properties_ui('Snow (in)').update(min=0,max=150)
def drive(target,prop,expr):
    dr=target.driver_add(prop).driver
    var=dr.variables.new();var.name='depth';var.targets[0].id=obj;var.targets[0].data_path='["Snow (in)"]'
    dr.expression=expr
obj.shape_key_add(name='Survey ground')
for name,field,scale,expr in [('Snowpack • 150 in','load',3.81,'depth/150'),('Lee drifts','deep',1.,'(depth/150)**2')]:
    key=obj.shape_key_add(name=name)
    q=pos.copy()
    q[:,2]+=d[field].ravel()*scale
    key.data.foreach_set('co',q.ravel())
    drive(key,'value',expr)
for field in ('load','slope'):
    mesh.attributes.new(field,'FLOAT','POINT').data.foreach_set('value',d[field].ravel())
mat=bpy.data.materials.new('Sierra • wind slab, powder and granite')
mat.use_nodes=True
obj.data.materials.append(mat)
nodes=mat.node_tree.nodes
link=mat.node_tree.links.new
shader=nodes.get('Principled BSDF')
def node(kind,x,y):
    a=nodes.new('ShaderNode'+kind);a.location=(x,y);return a
def mathnode(op,a,b,x,y):
    v=node('Math',x,y);v.operation=op
    for k,p in enumerate((a,b)):
        if isinstance(p,(int,float)):v.inputs[k].default_value=p
        else:link(p,v.inputs[k])
    return v.outputs[0]
attr=node('Attribute',-1160,460);attr.attribute_name='load'
amount=node('Value',-1160,220);drive(amount.outputs[0],'default_value','depth*.0254')
depth=mathnode('MULTIPLY',attr.outputs['Fac'],amount.outputs[0],-930,430)
tex=node('TexCoord',-1300,-170)
noise=node('TexNoise',-1020,-140)
noise.inputs['Scale'].default_value=.35
noise.inputs['Detail'].default_value=6
link(tex.outputs['Object'],noise.inputs['Vector'])
rough=mathnode('MULTIPLY',noise.outputs['Fac'],.47,-750,20)
coverage=mathnode('SUBTRACT',depth,rough,-525,400)
ramp=node('ValToRGB',-310,405)
r=ramp.color_ramp
r.elements[0].color=(.09,.078,.069,1)
r.elements[1].position=.32;r.elements[1].color=(.92,.965,1,1)
r.elements.new(.12).color=(.36,.435,.49,1)
link(coverage,ramp.inputs[0]);link(ramp.outputs[0],shader.inputs['Base Color'])
bump=node('Bump',-230,-130)
bump.inputs['Strength'].default_value=.36;bump.inputs['Distance'].default_value=.24
link(noise.outputs['Fac'],bump.inputs['Height']);link(bump.outputs['Normal'],shader.inputs['Normal'])
# Hard scoured snow has a narrower specular lobe than fresh powder.
micro=node('TexNoise',-1020,-510)
micro.inputs['Scale'].default_value=13.
micro.inputs['Detail'].default_value=3.
link(tex.outputs['Object'],micro.inputs['Vector'])
crust=node('Bump',-490,-350)
crust.inputs['Distance'].default_value=.016
crust.inputs['Strength'].default_value=.23
link(micro.outputs['Fac'],crust.inputs['Height'])
link(crust.outputs['Normal'],bump.inputs['Normal'])
roughness=node('MapRange',-200,-540)
roughness.inputs['From Max'].default_value=1.5
roughness.inputs['To Min'].default_value=.39
roughness.inputs['To Max'].default_value=.84
link(depth,roughness.inputs['Value'])
link(roughness.outputs[0],shader.inputs['Roughness'])
shader.inputs['Subsurface Weight'].default_value=.045
scene.world=bpy.data.worlds.new('Sierra sky')
scene.world.use_nodes=True
bg=scene.world.node_tree.nodes.get('Background')
bg.inputs[0].default_value=(.47,.64,.93,1)
bpy.ops.object.light_add(type='SUN')
sun=bpy.context.object;sun.name='Tahoe • winter sun';sun.data.angle=.035
for frame,name,az,alt,energy,color,sky in [(1,'Dawn',118,8,3,(1,.58,.36),.35),(2,'Daylight',158,26,4.4,(1,.93,.84),.62),(3,'Dusk',238,7,3.2,(1,.47,.24),.26),(4,'Night',210,32,.25,(.44,.64,1),.045)]:
    a,h=map(math.radians,(az,alt))
    sun.rotation_euler=Vector((math.sin(a)*math.cos(h),math.cos(a)*math.cos(h),math.sin(h))).to_track_quat('Z','Y').to_euler()
    sun.data.energy=energy;sun.data.color=color;bg.inputs[1].default_value=sky
    sun.keyframe_insert('rotation_euler',frame=frame);sun.data.keyframe_insert('energy',frame=frame);sun.data.keyframe_insert('color',frame=frame)
    bg.inputs[1].keyframe_insert('default_value',frame=frame);scene.timeline_markers.new(name,frame=frame)
scene.frame_start=1;scene.frame_end=4;scene.frame_set(2)
bpy.ops.object.camera_add(location=(920,720,540))
cam=bpy.context.object;cam.name='KT-22 • northeast approach'
cam.rotation_euler=(Vector((370,-234,120))-cam.location).to_track_quat('-Z','Y').to_euler()
cam.data.lens=57;cam.data.clip_end=8000;scene.camera=cam
if resort:
    cam.name='Palisades Tahoe • both valleys'
    cam.location=(9600,1500,7400)
    cam.rotation_euler=(Vector((0,0,70))-cam.location).to_track_quat('-Z','Y').to_euler()
    cam.data.type='ORTHO'
    cam.data.ortho_scale=11800
    cam.data.clip_end=32000
    # Neutral vertical cut faces surround the surveyed ground.
    border=np.r_[np.arange(nx),np.arange(2*nx-1,ny*nx,nx),np.arange(ny*nx-2,(ny-1)*nx-1,-1),np.arange((ny-2)*nx,0,-nx)]
    rim=pos[border].copy()
    foot=rim.copy();foot[:,2]=-430
    count=len(rim)
    sides=bpy.data.meshes.new('Survey boundary')
    sides.from_pydata(np.vstack([rim,foot]).tolist(),[],[(a,(a+1)%count,(a+1)%count+count,a+count) for a in range(count)])
    sk=bpy.data.objects.new('Survey boundary',sides);scene.collection.objects.link(sk)
    slate=bpy.data.materials.new('Slate');slate.diffuse_color=(.065,.095,.14,1);sides.materials.append(slate)
    # Keep the lighting from the sky, but use charcoal for the camera background.
    wn=scene.world.node_tree.nodes;wl=scene.world.node_tree.links
    mix=wn.new('ShaderNodeMixShader');ray=wn.new('ShaderNodeLightPath')
    backdrop=wn.new('ShaderNodeBackground');backdrop.inputs[0].default_value=(.015,.027,.05,1)
    wl.new(ray.outputs['Is Camera Ray'],mix.inputs[0]);wl.new(bg.outputs[0],mix.inputs[1]);wl.new(backdrop.outputs[0],mix.inputs[2])
    wl.new(mix.outputs[0],wn.get('World Output').inputs['Surface'])
scene.render.engine='CYCLES';scene.cycles.samples=16
scene.render.resolution_x=1600;scene.render.resolution_y=1000;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG'
bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
for area in bpy.context.screen.areas:
    if area.type=='VIEW_3D':
        v=area.spaces.active;v.clip_end=32000;v.region_3d.view_distance=1600;v.region_3d.view_perspective='CAMERA';v.overlay.show_overlays=False
# Sample Blender's shape keys on the integer Mapbox DEM grid.
def extract(key):
    p=np.empty_like(pos);key.data.foreach_get('co',p.ravel())
    return p[:,2].reshape(ny,nx)[:-1:2//stride,:-1:2//stride].copy()
base,loaded,lee=map(extract,mesh.shape_keys.key_blocks)
packed=np.zeros((*base.shape,4),dtype='u1')
packed[:,:,:2]=np.round((base+2100-1500)*32).astype('<u2').view('u1').reshape(*base.shape,2)
packed[:,:,2]=np.clip(np.round((loaded-base)*25),0,255)
packed[:,:,3]=np.clip(np.round((lee-base)*100),0,255)
if resort:
    # Tile-major order, west to east, north to south.
    packed.reshape(5,512,4,512,4).transpose(0,2,1,3,4).copy().tofile(web_file)
else:
    packed.tofile(web_file)
del d,pos,q,base,loaded,lee
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(Path(scene_file).resolve()),compress=True)
print('Exported',len(faces),'quads and',packed.nbytes,'web bytes',flush=True)
if os.getenv('KT_PREVIEW'):
    scene.render.filepath=os.environ['KT_PREVIEW']
    bpy.ops.render.render(write_still=True)
