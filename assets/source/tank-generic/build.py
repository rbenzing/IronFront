"""Generic main battle tank, built entirely by this script.

Run by `npm run assets` as:
  blender -b --factory-startup -P build.py -- <out.glb>

No downloaded or copied geometry, no real maker's name, logo or marking.
A pipeline proof and a fixture for the loader, not final art.

Units: metres.  glTF axes: +Y up, the gun points toward +Z (forward), so the
vehicle's length runs along Z, its width along X.  (Blender's own frame is
Z up, -Y forward; the exporter converts.)

Node hierarchy (names are part of the contract with the renderer):
  hull
    turret              pivot at the turret ring, rotates about +Y
      barrel            pivot at the trunnion, pitches about X
    track.L, track.R
    wheel.L0..L5, wheel.R0..R5   axis along X
"""
import sys

import bmesh
import bpy
from mathutils import Matrix

out_path = sys.argv[sys.argv.index('--') + 1]

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def blender(x, f, z):
    """Design frame (x right, f forward, z up) to Blender (x, -y forward, z)."""
    return (x, -f, z)


def make_object(name, bm, material, parent=None, location=(0.0, 0.0, 0.0)):
    mesh = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(obj)
    if parent is not None:
        obj.parent = parent
    obj.location = blender(*location)
    return obj


def prism(profile, half_width, offset=(0.0, 0.0)):
    """A side-view polygon [(f, z), ...] extruded across x in [-half_width, +half_width]."""
    bm = bmesh.new()
    left = [bm.verts.new(blender(-half_width, f + offset[0], z + offset[1])) for f, z in profile]
    right = [bm.verts.new(blender(half_width, f + offset[0], z + offset[1])) for f, z in profile]
    bm.faces.new(left)
    bm.faces.new(right)
    n = len(profile)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((left[i], left[j], right[j], right[i]))
    return bm


def cylinder(radius, length, axis, centre=(0.0, 0.0, 0.0), segments=16):
    """A capped cylinder along 'x' or 'f' (forward) through `centre` (design frame)."""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segments,
                          radius1=radius, radius2=radius, depth=length)
    # create_cone points along Blender Z; turn it onto Blender X or -Y.
    turn = Matrix.Rotation(1.5707963267948966, 4, 'Y' if axis == 'x' else 'X')
    bmesh.ops.transform(bm, matrix=turn, verts=bm.verts)
    bmesh.ops.translate(bm, vec=blender(*centre), verts=bm.verts)
    return bm


def material(name, colour, roughness, metallic):
    m = bpy.data.materials.new(name)
    # Blender 5.x creates the node tree (with a Principled BSDF) by default.
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Base Color'].default_value = colour
    bsdf.inputs['Roughness'].default_value = roughness
    bsdf.inputs['Metallic'].default_value = metallic
    return m


paint = material('paint', (0.27, 0.31, 0.19, 1.0), 0.85, 0.0)
rubber = material('running_gear', (0.07, 0.07, 0.065, 1.0), 0.95, 0.0)

# Hull: side profile (f, z), 2.4 m wide, sloped glacis, hull top at 1.75 m.
hull = make_object('hull', prism(
    [(-3.9, 0.6), (3.5, 0.6), (3.9, 1.0), (2.6, 1.75), (-3.6, 1.75), (-3.9, 1.4)], 1.2), paint)

# Turret: pivot on the hull roof, 0.3 m behind the hull centre.
turret = make_object('turret', prism(
    [(-1.9, 0.0), (1.5, 0.0), (2.0, 0.25), (1.5, 0.62), (-1.6, 0.62), (-2.0, 0.35)], 1.2),
    paint, parent=hull, location=(0.0, -0.3, 1.75))

# Barrel: 120 mm class gun, 4.2 m, pivot at the trunnion on the turret's front face.
barrel = make_object('barrel', cylinder(0.08, 4.2, 'f', centre=(0.0, 2.1, 0.0)),
                     paint, parent=turret, location=(0.0, 1.9, 0.35))

# Running gear: a track slab and six road wheels per side (3.7 m overall width).
track_profile = [(-3.6, 0.0), (3.4, 0.0), (3.8, 0.55), (3.4, 1.05), (-3.6, 1.05), (-3.9, 0.5)]
for side, sx in (('L', -1.0), ('R', 1.0)):
    make_object('track.' + side, prism(track_profile, 0.32), rubber, parent=hull, location=(sx * 1.53, 0.0, 0.0))
    for i, f in enumerate((-3.0, -1.8, -0.6, 0.6, 1.8, 3.0)):
        make_object('wheel.%s%d' % (side, i), cylinder(0.42, 0.54, 'x'), rubber,
                    parent=hull, location=(sx * 1.58, f, 0.45))

bpy.ops.export_scene.gltf(filepath=out_path, export_format='GLB')
