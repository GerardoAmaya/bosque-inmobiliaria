"""Convierte la maqueta Maquilishuat (una planta larga de ~30 m) en una casa de dos plantas.

La planta original tiene tres bloques: ala oeste (suites 1 y 2), centro social y ala este
(family room + suite principal). Las dos alas suben encima del centro:

  planta_baja  = centro  (sala, comedor, cocina, servicios, suite 3, terraza social)
  alta_oeste   = ala oeste, desplazada sobre el centro (voladizo de ~2 m sobre la entrada)
  alta_este    = ala este, desplazada sobre el centro

Los cortes van sobre zonas abiertas de la planta (ver scripts/models/README o la vista cenital).
Los valores deben coincidir con `storeys` en src/lib/spaces.ts.

  blender -b --factory-startup --python scripts/models/split-maquilishuat.py
  pnpm exec gltf-transform optimize assets/models/raw/maquilishuat-2p.glb public/models/maquilishuat-2p.glb \
      --compress meshopt --texture-compress webp --flatten false --join false
"""
import os

import bmesh
import bpy
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SRC = os.path.join(ROOT, "assets", "models", "raw", "dollhouse-floor.glb")
OUT = os.path.join(ROOT, "assets", "models", "raw", "maquilishuat-2p.glb")

# Coordenadas glTF (x igual en Blender; la altura glTF y es z en Blender).
CUT_W = -1.9    # entre el baño de la suite 2 y la sala
CUT_E = 12.25   # entre la suite 3 y el family room
FLOOR_H = 3.0   # altura de entrepiso (cielo 2.67 + losa)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=SRC)
meshes = [o for o in bpy.data.objects if o.type == "MESH"]

# Hornear transformaciones para cortar en coordenadas del mundo.
for o in meshes:
    o.data = o.data.copy()
    mw = o.matrix_world.copy()
    o.parent = None
    o.matrix_world = mw
    o.data.transform(o.matrix_world)
    o.matrix_world.identity()
for o in [o for o in bpy.data.objects if o.type != "MESH"]:
    bpy.data.objects.remove(o)

xmax = max((v.co.x for o in meshes for v in o.data.vertices), default=0)
JOIN = CUT_E - (xmax - CUT_E)  # el ala este termina justo donde termina el centro
OFF_W = JOIN - CUT_W
OFF_E = JOIN - CUT_E
print(f"SPLIT xmax={xmax:.3f} join={JOIN:.3f} offW={OFF_W:.3f} offE={OFF_E:.3f}")

groups = {name: bpy.data.objects.new(name, None) for name in ("planta_baja", "alta_oeste", "alta_este")}
for g in groups.values():
    bpy.context.scene.collection.objects.link(g)
groups["alta_oeste"].location = (OFF_W, 0, FLOOR_H)
groups["alta_este"].location = (OFF_E, 0, FLOOR_H)


def piece(x):
    return "alta_oeste" if x < CUT_W else "alta_este" if x > CUT_E else "planta_baja"


for o in meshes:
    bm = bmesh.new()
    bm.from_mesh(o.data)
    for cx in (CUT_W, CUT_E):
        geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(cx, 0, 0), plane_no=(1, 0, 0))
    bm.to_mesh(o.data)
    bm.free()
    by = {}
    for f in o.data.polygons:
        by.setdefault(piece(f.center.x), []).append(f.index)
    for name, faces in by.items():
        keep = set(faces)
        me = o.data.copy()
        bm = bmesh.new()
        bm.from_mesh(me)
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in keep], context="FACES")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        bm.to_mesh(me)
        bm.free()
        if not me.polygons:
            continue
        ob = bpy.data.objects.new(f"{o.name}__{name}", me)
        bpy.context.scene.collection.objects.link(ob)
        ob.parent = groups[name]
        # Hijo en coordenadas locales del grupo (el grupo lleva el desplazamiento).
        ob.matrix_parent_inverse.identity()
    bpy.data.objects.remove(o)

# Escalera recta (volumen de vidrio en la fachada trasera): sube de x≈JOIN+4.4 a x≈JOIN.
stair_parent = groups["planta_baja"]
zmin = min(v.co.z for o in bpy.data.objects if o.type == "MESH" for v in o.data.vertices)
gltf_back = min(-(v.co.y) for o in bpy.data.objects if o.type == "MESH" for v in o.data.vertices)
print("BACK(gltf z min)", round(gltf_back, 3), "zmin", round(zmin, 3))
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(filepath=OUT, export_format="GLB", export_apply=False, export_yup=True)
print("WROTE", OUT)
