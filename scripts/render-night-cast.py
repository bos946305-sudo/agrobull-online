"""Render an optional 4 s transparent character reel. Run from the project root.
blender -b -t 4 -P scripts/render-night-cast.py -- /output/directory
"""
import bpy, sys
from pathlib import Path
from mathutils import Vector
project = Path(__file__).resolve().parents[1]
output = Path(sys.argv[sys.argv.index('--')+1]).resolve()
output.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.open_mainfile(filepath=str(project/'art'/'red.blend'))
sc=bpy.context.scene
with bpy.data.libraries.load(str(project/'art'/'vega.blend'),link=False) as (src,dst):
    dst.objects=[name for name in src.objects if not name.startswith(('Area','Camera','Light'))]
for obj in dst.objects:
    if obj: sc.collection.objects.link(obj)
for n in (0,1):
    base=bpy.data.objects['Breath'+('.001' if n else '')]
    base.location.x=.58 if n else -.58
    base.rotation_euler.z=-.16 if n else .16
    if n:
        for obj in [base,*base.children_recursive]:
            if not obj.animation_data or not obj.animation_data.action:continue
            for fc in obj.animation_data.action.fcurves:
                fc.modifiers.new('CYCLES')
                for k in fc.keyframe_points:
                    k.co.x-=34;k.handle_left.x-=34;k.handle_right.x-=34
                fc.update()
sc.camera.location=(0,-5.8,2.12)
sc.camera.rotation_euler=(Vector((0,0,1.913))-sc.camera.location).to_track_quat('-Z','Y').to_euler()
sc.camera.data.ortho_scale=2.46
sc.render.film_transparent=True
sc.render.resolution_x=960
sc.render.resolution_y=540
sc.cycles.samples=7
sc.cycles.max_bounces=2
sc.cycles.use_adaptive_sampling=True
sc.cycles.use_animated_seed=False
sc.render.use_persistent_data=True
sc.render.image_settings.file_format='PNG'
sc.render.image_settings.color_mode='RGBA'
sc.render.filepath=str(output/'frame-')
bpy.ops.render.render(animation=True)
