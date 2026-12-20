"""Offline CPU preview of the supplied GLBs; Blender 4.x, no actor likeness generation.
Usage: blender -b -t 4 --python scripts/render-wardrobe-fallback.py
"""
import bpy
from pathlib import Path
from mathutils import Vector
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/'public'/'models'/'portraits'
OUT.mkdir(exist_ok=True)
names={'gus':'Gustavo_Fring (3).glb','saul':'Saul_Goodman.glb','walter':'Walter.glb','jesse':'Jesse.glb'}
def aim(obj,point):
    obj.rotation_euler=(Vector(point)-obj.location).to_track_quat('-Z','Y').to_euler()
def light(name,loc,energy,color,size,target):
    d=bpy.data.lights.new(name,'AREA');d.energy=energy;d.color=color;d.shape='DISK';d.size=size
    o=bpy.data.objects.new(name,d);bpy.context.collection.objects.link(o);o.location=loc;aim(o,target)
for character,filename in names.items():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(ROOT/'public'/'models'/filename))
    bpy.context.view_layer.update()
    pts=[o.matrix_world @ Vector(c) for o in bpy.context.scene.objects if o.type=='MESH' for c in o.bound_box]
    lo=Vector([min(p[i] for p in pts) for i in range(3)]);hi=Vector([max(p[i] for p in pts) for i in range(3)])
    mid=(lo+hi)*.5;h=hi.z-lo.z
    target=Vector((mid.x,mid.y,lo.z+.73*h))
    sign=1 if character=='gus' else -1
    scene=bpy.context.scene;scene.render.engine='CYCLES';scene.cycles.device='CPU';scene.cycles.samples=48;scene.cycles.use_denoising=False
    scene.render.resolution_x=384;scene.render.resolution_y=450;scene.render.resolution_percentage=100
    scene.render.threads_mode='FIXED';scene.render.threads=4
    scene.world=bpy.data.worlds.new('Studio');scene.world.use_nodes=True
    scene.world.node_tree.nodes['Background'].inputs[0].default_value=(.115,.18,.17,1)
    scene.world.node_tree.nodes['Background'].inputs[1].default_value=.72
    scene.view_settings.view_transform='AgX';scene.view_settings.exposure=-1.05
    bpy.ops.object.camera_add(location=(mid.x+.1*h,mid.y+sign*2.25*h,target.z+.04*h))
    camera=bpy.context.object;camera.data.type='ORTHO';camera.data.ortho_scale=.61*h;aim(camera,target);scene.camera=camera
    light('Key',target+Vector((-.7*h,sign*1.1*h,.85*h)),250*h*h,(1,.83,.65),.8*h,target)
    light('Fill',target+Vector((.7*h,sign*.7*h,.25*h)),110*h*h,(.66,.85,1),1.0*h,target)
    light('Rim',target+Vector((.3*h,-sign*.65*h,.5*h)),160*h*h,(.40,.85,.78),.6*h,target)
    scene.render.image_settings.file_format='JPEG';scene.render.image_settings.quality=91
    scene.render.filepath=str(OUT/(character+'.jpg'))
    bpy.ops.render.render(write_still=True)
    print('portrait',character,lo,hi,flush=True)
