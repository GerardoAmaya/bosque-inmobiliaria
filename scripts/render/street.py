"""Render fotorrealista de la calle de Bosque Alto (Blender + Cycles).

Uso:
  blender -b --factory-startup --python scripts/render/street.py -- --time day --samples 256 --width 2560
  (--time day|sunset|night, --preview para una prueba rápida de baja resolución)

Cada casa es la maqueta real de su modelo (la misma del interior en la web), con un techo
generado sobre su planta exacta. Escribe:
  public/renders/street-<time>.jpg
  public/renders/street-hotspots.json   (posición en pantalla de cada casa modelo, 0..1)
"""

import argparse
import json
import math
import os
import sys

import bmesh
import bpy
from bpy_extras.object_utils import world_to_camera_view
from mathutils import Matrix, Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
RAW = os.path.join(ROOT, "assets", "models", "raw")
HI = os.path.join(ROOT, "assets", "polyhaven", "hires")
VEG = os.path.join(ROOT, "assets", "polyhaven", "models")
OUT = os.path.join(ROOT, "public", "renders")

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
ap = argparse.ArgumentParser()
ap.add_argument("--time", default="day", choices=["day", "sunset", "night"])
ap.add_argument("--samples", type=int, default=256)
ap.add_argument("--width", type=int, default=2560)
ap.add_argument("--preview", action="store_true")
ap.add_argument("--anim", default="still", choices=["still", "hero", "house", "beauty", "intro"])
ap.add_argument("--model", default="ceiba")
ap.add_argument("--frames", type=int, default=0)
ap.add_argument("--portrait", action="store_true", help="9:16 vertical (vuelos para celular)")
args = ap.parse_args(argv)

HDRI = {
    "day": "kloofendal_48d_partly_cloudy_puresky_4k.hdr",
    "sunset": "belfast_sunset_puresky_4k.hdr",
    "night": "kloppenheim_02_puresky_4k.hdr",
}

# Casas: modelo, archivo, x del centro. El frente mira a la calle (-Y). Las casas modelo van al centro.
HOUSES = [
    {"model": "ceiba", "file": "dollhouse-a.glb", "x": -40.0, "featured": False, "rot": 180},
    {"model": "olivo", "file": "apt-open.glb", "x": -23.5, "featured": True, "rot": 0},
    {"model": "ceiba", "file": "dollhouse-a.glb", "x": -8.5, "featured": True, "rot": 180},
    {"model": "maquilishuat", "file": "maquilishuat-2p.glb", "x": 11.0, "featured": True, "rot": 0, "storeys": True},
    {"model": "olivo", "file": "apt-open.glb", "x": 30.5, "featured": False, "rot": 0},
]
YARD = 7.0  # jardín frontal (m)
BACKYARD = 9.0  # patio trasero (m)
SIDEWALK_Y = -(YARD + 1.4)
STREET_Y = -(YARD + 2.8 + 4.5)

# ── Escena limpia ───────────────────────────────────────────────────────────
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"


def link(obj, coll=None):
    (coll or scene.collection).objects.link(obj)
    return obj


def new_collection(name, exclude=False):
    c = bpy.data.collections.new(name)
    scene.collection.children.link(c)
    if exclude:
        bpy.context.view_layer.layer_collection.children[name].exclude = True
    return c


# ── Materiales PBR ──────────────────────────────────────────────────────────
def pbr(name, tex_id, tile=2.0, tint=None, rough_mult=1.0, hue_shift=None):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    n = nt.nodes
    l = nt.links
    bsdf = n["Principled BSDF"]
    coord = n.new("ShaderNodeTexCoord")
    mapping = n.new("ShaderNodeMapping")
    mapping.inputs["Scale"].default_value = (1 / tile, 1 / tile, 1 / tile)
    l.new(coord.outputs["Object"], mapping.inputs["Vector"])

    def img(kind, colorspace):
        t = n.new("ShaderNodeTexImage")
        t.image = bpy.data.images.load(os.path.join(HI, "textures", tex_id, f"{kind}.jpg"), check_existing=True)
        t.image.colorspace_settings.name = colorspace
        t.projection = "BOX"
        t.projection_blend = 0.2
        l.new(mapping.outputs["Vector"], t.inputs["Vector"])
        return t

    diff = img("diff", "sRGB")
    color_out = diff.outputs["Color"]
    if hue_shift is not None:
        hsv = n.new("ShaderNodeHueSaturation")
        hsv.inputs["Hue"].default_value = hue_shift[0]
        hsv.inputs["Saturation"].default_value = hue_shift[1]
        hsv.inputs["Value"].default_value = hue_shift[2]
        l.new(color_out, hsv.inputs["Color"])
        color_out = hsv.outputs["Color"]
    if tint is not None:
        mix = n.new("ShaderNodeMix")
        mix.data_type = "RGBA"
        mix.blend_type = "MULTIPLY"
        mix.inputs["Factor"].default_value = 1.0
        mix.inputs["B"].default_value = (*tint, 1)
        l.new(color_out, mix.inputs["A"])
        color_out = mix.outputs["Result"]
    l.new(color_out, bsdf.inputs["Base Color"])
    rough = img("rough", "Non-Color")
    if rough_mult != 1.0:
        mul = n.new("ShaderNodeMath")
        mul.operation = "MULTIPLY"
        mul.inputs[1].default_value = rough_mult
        l.new(rough.outputs["Color"], mul.inputs[0])
        l.new(mul.outputs["Value"], bsdf.inputs["Roughness"])
    else:
        l.new(rough.outputs["Color"], bsdf.inputs["Roughness"])
    nor = img("nor", "Non-Color")
    nmap = n.new("ShaderNodeNormalMap")
    l.new(nor.outputs["Color"], nmap.inputs["Color"])
    l.new(nmap.outputs["Normal"], bsdf.inputs["Normal"])
    return m


def flat(name, color, rough=0.6, metal=0.0, emission=None, strength=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*color, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emission:
        b.inputs["Emission Color"].default_value = (*emission, 1)
        b.inputs["Emission Strength"].default_value = strength
    return m


M = {
    "grass": pbr("grass", "leafy_grass", tile=3.0, tint=(0.3, 0.62, 0.14)),
    "hill": flat("hill", (0.12, 0.2, 0.12), rough=1.0),
    "volcano": flat("volcano", (0.2, 0.26, 0.32), rough=1.0),
    "asphalt": pbr("asphalt", "asphalt_02", tile=4.0),
    "concrete": pbr("concrete", "concrete_floor_02", tile=2.5),
    "pavers": pbr("pavers", "large_floor_tiles_02", tile=1.6),
    "plaster": None,
    "fascia": pbr("fascia", "white_plaster_02", tile=2.0, tint=(0.11, 0.115, 0.13)),
    "wood": pbr("wood", "brown_planks_05", tile=1.5),
    "lamp": flat("lamp", (0.03, 0.03, 0.035), rough=0.4, metal=0.8),
    "line": flat("line", (0.85, 0.83, 0.78), rough=0.7),
    "bulb": flat("bulb", (1, 0.95, 0.85), emission=(1, 0.8, 0.55), strength=0.0),
    "frame": flat("frame", (0.04, 0.042, 0.045), rough=0.35, metal=0.85),
}
# Repello blanco cálido con relieve sutil (procedural): más luminoso que la textura escaneada.
pl = bpy.data.materials.new("plaster")
pl.use_nodes = True
pn = pl.node_tree.nodes
pb = pn["Principled BSDF"]
pb.inputs["Base Color"].default_value = (0.86, 0.84, 0.8, 1)
pb.inputs["Roughness"].default_value = 0.88
noise = pn.new("ShaderNodeTexNoise")
noise.inputs["Scale"].default_value = 140
noise.inputs["Detail"].default_value = 8
bump = pn.new("ShaderNodeBump")
bump.inputs["Strength"].default_value = 0.12
pl.node_tree.links.new(noise.outputs["Fac"], bump.inputs["Height"])
pl.node_tree.links.new(bump.outputs["Normal"], pb.inputs["Normal"])
M["plaster"] = pl

glass = bpy.data.materials.new("glass")
glass.use_nodes = True
gb = glass.node_tree.nodes["Principled BSDF"]
gb.inputs["Base Color"].default_value = (0.85, 0.9, 0.92, 1)
gb.inputs["Roughness"].default_value = 0.02
gb.inputs["Transmission Weight"].default_value = 0.92
gb.inputs["IOR"].default_value = 1.45
M["glass"] = glass


def box(name, size, loc, mat, coll=None):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat)
    if coll:
        for c in o.users_collection:
            c.objects.unlink(o)
        coll.objects.link(o)
    return o


def plane(name, size, loc, mat, coll=None):
    bpy.ops.mesh.primitive_plane_add(size=1, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = (size[0], size[1], 1)
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(mat)
    if coll:
        for c in o.users_collection:
            c.objects.unlink(o)
        coll.objects.link(o)
    return o


# ── Importar glTF en una colección ──────────────────────────────────────────
def import_gltf(path, coll):
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    for o in new:
        for c in o.users_collection:
            c.objects.unlink(o)
        coll.objects.link(o)
    return new


def world_bbox(objs):
    pts = [o.matrix_world @ Vector(c) for o in objs if o.type == "MESH" for c in o.bound_box]
    mn = Vector((min(p.x for p in pts), min(p.y for p in pts), min(p.z for p in pts)))
    mx = Vector((max(p.x for p in pts), max(p.y for p in pts), max(p.z for p in pts)))
    return mn, mx


def root_name(o):
    return top_root(o).name


def top_root(o):
    # Raíz importada del glb (hija directa del pivote de la casa).
    while o.parent is not None and not o.parent.name.startswith("pivot_"):
        o = o.parent
    return o


def footprint(mesh_set, mn, mx, z_start):
    """Celdas (CELL) ocupadas por la planta: rayos hacia abajo desde z_start."""
    depsgraph = bpy.context.evaluated_depsgraph_get()
    cells = set()
    x = mn.x - 0.25
    while x <= mx.x + 0.25:
        y = mn.y - 0.25
        while y <= mx.y + 0.25:
            o = Vector((x, y, z_start))
            hit, loc, nrm, idx, obj, mat = scene.ray_cast(depsgraph, o, Vector((0, 0, -1)), distance=z_start + 10)
            # Saltar lo que no es de esta planta (p. ej. un techo de otra pieza) hasta 6 veces.
            tries = 0
            while hit and obj not in mesh_set and tries < 6:
                o = loc + Vector((0, 0, -0.01))
                hit, loc, nrm, idx, obj, mat = scene.ray_cast(depsgraph, o, Vector((0, 0, -1)), distance=z_start + 10)
                tries += 1
            if hit and obj in mesh_set:
                cells.add((round(x / CELL), round(y / CELL)))
            y += CELL
        x += CELL
    return close(cells)


def close(cells, k=1):
    """Cierre morfológico: rellena huecos de una celda (los rayos pasan entre las celosías del cielo)."""
    g = grow(cells, k)
    out = set(cells)
    for c in g:
        if all((c[0] + dx, c[1] + dy) in g for dx in range(-k, k + 1) for dy in range(-k, k + 1)):
            out.add(c)
    return out


def grow(cells, k=1):
    out = set(cells)
    for cx, cy in cells:
        for dx in range(-k, k + 1):
            for dy in range(-k, k + 1):
                out.add((cx + dx, cy + dy))
    return out


def cells_bm(cells):
    bm = bmesh.new()
    for cx, cy in cells:
        x0, y0 = cx * CELL - CELL / 2, cy * CELL - CELL / 2
        v = [bm.verts.new((x0, y0, 0)), bm.verts.new((x0 + CELL, y0, 0)), bm.verts.new((x0 + CELL, y0 + CELL, 0)), bm.verts.new((x0, y0 + CELL, 0))]
        bm.faces.new(v)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    bmesh.ops.dissolve_limit(bm, angle_limit=0.01, verts=bm.verts, edges=bm.edges)
    return bm


def build_shell(h, coll, cells, z_wall, z_floor, z_top, roof_t=0.3, rim_skip=None, soffit_below=None):
    """Techo con alero y pretil + muros exteriores con ventanas, para una planta.

    z_wall: base de los muros; z_floor: piso real (para antepechos); z_top: cielo (arranque del techo).
    """
    tag = f"{h['model']}_{h['x']}_{z_floor:.1f}"
    objs = []
    print("ROOFCELLS", tag, len(cells))
    grown = grow(cells, 1)
    bm = cells_bm(grown)
    boundary = [e for e in bm.edges if e.is_boundary]
    rim_bm = bmesh.new()
    for e in boundary:
        a, b = e.verts
        if rim_skip is not None:
            mid = (a.co + b.co) / 2
            if (round(mid.x / CELL), round(mid.y / CELL)) in rim_skip or (round((mid.x - 0.1) / CELL), round((mid.y - 0.1) / CELL)) in rim_skip:
                continue
        va = rim_bm.verts.new(a.co)
        vb = rim_bm.verts.new(b.co)
        vc = rim_bm.verts.new(b.co + Vector((0, 0, 0.6)))
        vd = rim_bm.verts.new(a.co + Vector((0, 0, 0.6)))
        rim_bm.faces.new((va, vb, vc, vd))
    bmesh.ops.remove_doubles(rim_bm, verts=rim_bm.verts, dist=0.001)
    ret = bmesh.ops.extrude_face_region(bm, geom=bm.faces[:])
    for v in [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]:
        v.co.z += roof_t
    roof_me = bpy.data.meshes.new(f"roof_{tag}")
    bm.to_mesh(roof_me)
    bm.free()
    roof = bpy.data.objects.new(f"roof_{tag}", roof_me)
    roof.location.z = z_top
    roof.data.materials.append(M["plaster"])
    coll.objects.link(roof)
    objs.append(roof)
    rim_me = bpy.data.meshes.new(f"rim_{tag}")
    rim_bm.to_mesh(rim_me)
    rim_bm.free()
    rim = bpy.data.objects.new(f"rim_{tag}", rim_me)
    rim.location.z = z_top + roof_t
    rim.data.materials.append(M["fascia"])
    sol = rim.modifiers.new("solid", "SOLIDIFY")
    sol.thickness = 0.18
    coll.objects.link(rim)
    objs.append(rim)

    if soffit_below:
        # Losa bajo el voladizo de la planta alta.
        sb = cells_bm(soffit_below)
        ret = bmesh.ops.extrude_face_region(sb, geom=sb.faces[:])
        for v in [g for g in ret["geom"] if isinstance(g, bmesh.types.BMVert)]:
            v.co.z += z_floor - z_wall
        me = bpy.data.meshes.new(f"soffit_{tag}")
        sb.to_mesh(me)
        sb.free()
        so = bpy.data.objects.new(f"soffit_{tag}", me)
        so.location.z = z_wall
        so.data.materials.append(M["plaster"])
        coll.objects.link(so)
        objs.append(so)

    T = 0.18
    fb = cells_bm(cells)
    segs = [(e.verts[0].co.copy(), e.verts[1].co.copy()) for e in fb.edges if e.is_boundary]
    print("SEGS", tag, len(segs), "len", round(sum((b - a).length for a, b in segs), 1))
    fb.free()

    def inside(px, py):
        return (round(px / CELL), round(py / CELL)) in cells

    wall_bm = bmesh.new()
    glass_bm = bmesh.new()
    frame_bm = bmesh.new()

    def slab(target, a, b, z0, z1, n, t=T, off=0.0):
        o = n * (off + t / 2)
        c = [a + o - n * t / 2, b + o - n * t / 2, b + o + n * t / 2, a + o + n * t / 2]
        vs = [target.verts.new((p.x, p.y, z0)) for p in c] + [target.verts.new((p.x, p.y, z1)) for p in c]
        for f in ((0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
            target.faces.new([vs[i] for i in f])

    H = z_top
    for a, b in segs:
        d = b - a
        L = d.length
        if L < 0.01:
            continue
        u = d / L
        n = Vector((u.y, -u.x, 0))
        mid = (a + b) / 2
        if inside(mid.x + n.x * 0.3, mid.y + n.y * 0.3):
            n = -n
        street = n.y < -0.7
        if L < 2.0:
            slab(wall_bm, a, b, z_wall, H, n)
            continue
        pier = 0.5 if not street else 0.35
        sill = z_floor + (0.05 if (street and L >= 3.5) else 0.9)
        head = min(z_floor + 2.25, H - 0.3)
        wa, wb = a + u * pier, b - u * pier
        slab(wall_bm, a, wa, z_wall, H, n)
        slab(wall_bm, wb, b, z_wall, H, n)
        slab(wall_bm, wa, wb, z_wall, sill, n)
        slab(wall_bm, wa, wb, head, H, n)
        slab(glass_bm, wa, wb, sill, head, n, t=0.02, off=T * 0.45)
        fr = 0.05
        slab(frame_bm, wa, wb, sill, sill + fr, n, t=0.08, off=T * 0.35)
        slab(frame_bm, wa, wb, head - fr, head, n, t=0.08, off=T * 0.35)
        k = max(1, round((L - 2 * pier) / 1.4))
        for i in range(k + 1):
            pmid = wa + (wb - wa) * (i / k)
            slab(frame_bm, pmid - u * fr / 2, pmid + u * fr / 2, sill, head, n, t=0.08, off=T * 0.35)

    for bm_, mat_, label in ((wall_bm, M["plaster"], "walls"), (glass_bm, M["glass"], "glass"), (frame_bm, M["frame"], "frames")):
        me = bpy.data.meshes.new(f"{label}_{tag}")
        bm_.to_mesh(me)
        bm_.free()
        ob = bpy.data.objects.new(f"{label}_{tag}", me)
        ob.data.materials.append(mat_)
        coll.objects.link(ob)
        objs.append(ob)
    return {"roof": roof, "rim": rim, "objects": objs}


# Escalera de la Maquilishuat (coordenadas glTF del modelo; mismas que src/lib/spaces.ts).
# Separación de la planta alta en la vista "Ambas plantas" (glTF: +x, y abajo). Igual que en la web.
EXPLODE = (17.5, 3.0)
STAIR = {"x_top": 4.44, "x_bottom": 8.84, "z0": -4.45, "z1": -3.3, "height": 3.0, "steps": 18}


def build_stair(h, coll, pivot):
    """Escalera recta dentro de un volumen de vidrio, pegada a la fachada trasera."""
    S = STAIR
    # glTF (x, y, z) → Blender (x, -z, y), en el espacio del pivote de la casa.
    y0, y1 = -S["z1"], -S["z0"]
    bm = bmesh.new()
    run = (S["x_bottom"] - S["x_top"]) / S["steps"]
    rise = S["height"] / S["steps"]
    for i in range(S["steps"]):
        x1 = S["x_bottom"] - i * run
        x0 = x1 - run
        z = (i + 1) * rise
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation(((x0 + x1) / 2, (y0 + y1) / 2, z - 0.04)) @ Matrix.Diagonal((run + 0.02, y1 - y0 - 0.1, 0.08, 1)))
    me = bpy.data.meshes.new(f"stair_{h['x']}")
    bm.to_mesh(me)
    bm.free()
    st = bpy.data.objects.new(f"stair_{h['x']}", me)
    st.data.materials.append(M["wood"])
    coll.objects.link(st)
    # Volumen de vidrio (dos plantas) con marco y losa superior.
    gl = bpy.data.objects.new(f"stair_glass_{h['x']}", bpy.data.meshes.new(f"stair_glass_{h['x']}"))
    bm = bmesh.new()
    cx, cy = (S["x_top"] + S["x_bottom"]) / 2, (y0 + y1) / 2 + 0.05
    w, d, hgt = S["x_bottom"] - S["x_top"], y1 - y0 + 0.1, S["height"] * 2 - 0.2
    for (px, py, sx, sy) in ((cx, y1 + 0.05, w, 0.02), (S["x_top"], cy, 0.02, d), (S["x_bottom"], cy, 0.02, d)):
        bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((px, py, hgt / 2)) @ Matrix.Diagonal((sx, sy, hgt, 1)))
    bm.to_mesh(gl.data)
    bm.free()
    gl.data.materials.append(M["glass"])
    coll.objects.link(gl)
    top = bpy.data.objects.new(f"stair_roof_{h['x']}", bpy.data.meshes.new(f"stair_roof_{h['x']}"))
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0, matrix=Matrix.Translation((cx, cy, hgt + 0.12)) @ Matrix.Diagonal((w + 0.3, d + 0.3, 0.24, 1)))
    bm.to_mesh(top.data)
    bm.free()
    top.data.materials.append(M["fascia"])
    coll.objects.link(top)
    for ob in (st, gl, top):
        ob.parent = pivot
        ob.matrix_parent_inverse.identity()
    return {"steps": st, "glass": gl, "roof": top}


# ── Casas ───────────────────────────────────────────────────────────────────
houses_coll = new_collection("Houses")
CELL = 0.5
house_info = []
cache = {}

for h in HOUSES:
    coll = bpy.data.collections.new(f"house_{h['model']}_{h['x']}")
    houses_coll.children.link(coll)
    objs = import_gltf(os.path.join(RAW, h["file"]), coll)
    meshes = [o for o in objs if o.type == "MESH"]
    roots = [o for o in objs if o.parent is None]
    mn, mx = world_bbox(meshes)
    size = mx - mn
    center = (mn + mx) / 2
    # Raíz: frente de la casa en y = 0 (calle hacia -Y), piso en z = 0.
    pivot = bpy.data.objects.new(f"pivot_{h['model']}_{h['x']}", None)
    coll.objects.link(pivot)
    for r in roots:
        r.parent = pivot
    # Girar (si hace falta que la fachada con ventanas mire a la calle) y luego ubicar.
    pivot.rotation_euler = (0, 0, math.radians(h.get("rot", 0)))
    bpy.context.view_layer.update()
    mn, mx = world_bbox(meshes)
    center = (mn + mx) / 2
    pivot.location = (h["x"] - center.x, -mn.y, -mn.z)
    bpy.context.view_layer.update()
    mn, mx = world_bbox(meshes)
    size = mx - mn

    if h.get("storeys"):
        ground = [o for o in meshes if root_name(o).startswith("planta_baja")]
        upper = [o for o in meshes if root_name(o).startswith("alta_")]
        g_mn, g_mx = world_bbox(ground)
        u_mn, u_mx = world_bbox(upper)
        print("STOREYS ground top", round(g_mx.z, 3), "upper bottom", round(u_mn.z, 3), "upper top", round(u_mx.z, 3))
        z_mid = (g_mx.z + u_mn.z) / 2 if u_mn.z > g_mx.z else g_mx.z + 0.01
        cells_g = footprint(set(ground), mn, mx, z_mid)
        cells_u = footprint(set(upper), mn, mx, mx.z + 5)
        covered = grow(cells_u, 1)
        # Planta baja: techo-losa bajo la planta alta (sin pretil donde la alta se apoya).
        g = build_shell(h, coll, cells_g, 0.0, 0.0, g_mx.z, roof_t=max(0.12, min(0.3, u_mn.z - g_mx.z - 0.03)), rim_skip=covered)
        # Planta alta: muros desde el cielo de la baja (franja de losa continua), ventanas desde su piso.
        u = build_shell(h, coll, cells_u, g_mx.z, u_mn.z, u_mx.z, soffit_below=cells_u - cells_g)
        # La planta alta (modelo + fachada) cuelga de un pivote para poder separarla en la animación.
        upper_pivot = bpy.data.objects.new(f"upper_{h['model']}_{h['x']}", None)
        coll.objects.link(upper_pivot)
        upper_pivot.parent = pivot
        bpy.context.view_layer.update()
        for r in {top_root(o) for o in upper}:
            mw = r.matrix_world.copy()
            r.parent = upper_pivot
            r.matrix_world = mw
        for ob in u["objects"]:
            ob.parent = upper_pivot
            ob.matrix_parent_inverse = upper_pivot.matrix_world.inverted()
        stair = build_stair(h, coll, pivot)
        house_info.append({**h, "min": mn.copy(), "max": mx.copy(), "height": mx.z, "roof": u["roof"], "rim": u["rim"],
                           "upper": upper_pivot, "ground_roof": g["roof"], "ground_rim": g["rim"],
                           "g_min": g_mn.copy(), "g_max": g_mx.copy(), "u_min": u_mn.copy(), "u_max": u_mx.copy(), "stair": stair, "meshes": meshes})
        levels = [(g_mn, g_mx, 0.0), (u_mn, u_mx, 0.0)]
    else:
        cells = footprint(set(meshes), mn, mx, mx.z + 5)
        sh = build_shell(h, coll, cells, 0.0, 0.0, mx.z)
        house_info.append({**h, "min": mn.copy(), "max": mx.copy(), "height": mx.z, "roof": sh["roof"], "rim": sh["rim"], "meshes": meshes})
        levels = [(mn, mx, 0.0)]

    print("HOUSEBOX", h["model"], h["x"], round(mn.x, 2), round(mx.x, 2), round(mn.y, 2), round(mx.y, 2))

    # Luz interior de noche (se escapa por las ventanas), una por planta.
    if args.time == "night":
        for li, (l_mn, l_mx, _) in enumerate(levels):
            light = bpy.data.lights.new(f"interior_{h['x']}_{li}", "AREA")
            light.energy = 1500 if h["model"] != "maquilishuat" else 2400
            light.color = (1.0, 0.78, 0.52)
            light.size = max(l_mx.x - l_mn.x, l_mx.y - l_mn.y) * 0.7
            lo = bpy.data.objects.new(light.name, light)
            lo.location = ((l_mn.x + l_mx.x) / 2, (l_mn.y + l_mx.y) / 2, l_mx.z - 0.15)
            lo.rotation_euler = (math.pi, 0, 0)
            coll.objects.link(lo)
            if h.get("storeys") and li == 1:
                lo.parent = house_info[-1]["upper"]
                lo.matrix_parent_inverse = lo.parent.matrix_world.inverted()

# ── Terreno, jardines, calle ────────────────────────────────────────────────
site = new_collection("Site")
ground = plane("ground", (1200, 1200), (0, 0, -0.02), M["grass"], site)
plane("sidewalk", (600, 2.8), (0, SIDEWALK_Y, 0.06), M["concrete"], site)
box("curb", (600, 0.22, 0.16), (0, -(YARD + 2.85), 0.08), M["concrete"], site)
plane("street", (600, 9), (0, STREET_Y, 0.0), M["asphalt"], site)
plane("sidewalk_far", (600, 2.8), (0, STREET_Y - 5.9, 0.06), M["concrete"], site)
for i in range(70):
    plane(f"line_{i}", (2.6, 0.14), (-276 + i * 8, STREET_Y, 0.012), M["line"], site)

for hi in house_info:
    mn, mx = hi["min"], hi["max"]
    w = mx.x - mn.x
    cx = (mn.x + mx.x) / 2
    # Entrada peatonal con adoquines y entrada del carro.
    for i in range(5):
        plane(f"step_{cx}_{i}", (1.3, 0.55), (cx - w * 0.15, -0.8 - i * 1.3, 0.03), M["pavers"], site)
    plane(f"drive_{cx}", (3.0, YARD), (cx + w * 0.3, -YARD / 2, 0.025), M["pavers"], site)
    # Patio trasero: terraza de adoquín, cerca perimetral.
    plane(f"patio_{cx}", (min(w * 0.7, 9), 3.2), (cx, mx.y + 1.6, 0.03), M["pavers"], site)
    # Cerca solo alrededor del patio trasero (atrás de la casa), como en la realidad.
    box(f"fence_back_{cx}", (w + 4, 0.06, 1.6), (cx, mx.y + BACKYARD, 0.8), M["wood"], site)
    for side in (-1, 1):
        box(f"fence_side_{cx}_{side}", (0.06, BACKYARD + 1.0, 1.6), (cx + side * (w / 2 + 2), mx.y + BACKYARD / 2 - 0.5, 0.8), M["wood"], site)

# ── Vegetación escaneada (instancias de colecciones) ────────────────────────
src = new_collection("VegSources", exclude=True)


def veg_collection(id_):
    if id_ in cache:
        return cache[id_]
    c = bpy.data.collections.new(f"veg_{id_}")
    src.children.link(c)
    path = os.path.join(VEG, id_, f"{id_}.gltf")
    if not os.path.exists(path):
        path = os.path.join(HI, "models", id_, f"{id_}.gltf")
    import_gltf(path, c)
    cache[id_] = c
    return c


def instance(id_, loc, scale=1.0, rot=0.0, coll=site):
    e = bpy.data.objects.new(f"{id_}_inst", None)
    e.instance_type = "COLLECTION"
    e.instance_collection = veg_collection(id_)
    e.location = loc
    e.scale = (scale, scale, scale)
    e.rotation_euler = (0, 0, rot)
    coll.objects.link(e)
    return e


# Árboles de la acera solo en los espacios entre lotes (no tapan las fachadas).
for i, x in enumerate([-50.0, -31.5, -16.0, -0.4, 22.7, 40.0]):
    instance("island_tree_02", (x, -(YARD + 1.0), 0), 1.7 + (i % 2) * 0.25, i * 1.3)
# Al otro lado de la calle: franja verde con árboles y arbustos (área verde del residencial).
for i, x in enumerate(range(-90, 100, 9)):
    instance("island_tree_02" if i % 2 else "tree_small_02", (x + (i % 3), STREET_Y - 10 - (i % 2) * 3, 0), 2.0 if i % 2 else 1.6, i * 0.8)
    instance("shrub_02", (x + 4, STREET_Y - 7.6, 0), 0.5, i)
for hi in house_info:
    mn, mx = hi["min"], hi["max"]
    cx = (mn.x + mx.x) / 2
    instance("tree_small_02", (cx + (mx.x - mn.x) * 0.3, mx.y + BACKYARD - 2.5, 0), 1.5, cx)
    instance("shrub_02", (cx - (mx.x - mn.x) * 0.32, -0.9, 0), 0.55, cx * 0.3)
    instance("shrub_01", (cx + (mx.x - mn.x) * 0.05, -0.5, 0), 1.6, cx)
for row, y in enumerate((30, 40, 52, 66, 82, 100, 122, 148)):
    for i, x in enumerate(range(-160 - row * 30, 420 + row * 40, 7 + row * 2)):
        j = i + row * 7
        instance("island_tree_02" if j % 3 else "tree_small_02", (x + (j % 3) * 1.7, y + (j % 4) * 2.2, 0), (2.5 if j % 3 else 2.0) + row * 0.25, j * 0.9)

# Césped 3D distribuido en los jardines frontales (Geometry Nodes).
grass_src = veg_collection("grass_medium_01")
lawn = plane("lawn_scatter", (150, YARD - 0.6), (0, -YARD / 2, 0.0), M["grass"], site)
gn = lawn.modifiers.new("grass", "NODES")
tree = bpy.data.node_groups.new("GrassScatter", "GeometryNodeTree")
tree.interface.new_socket(name="Geometry", in_out="INPUT", socket_type="NodeSocketGeometry")
tree.interface.new_socket(name="Geometry", in_out="OUTPUT", socket_type="NodeSocketGeometry")
nn = tree.nodes
nl = tree.links
gi = nn.new("NodeGroupInput")
go = nn.new("NodeGroupOutput")
dist = nn.new("GeometryNodeDistributePointsOnFaces")
dist.inputs["Density"].default_value = 6 if args.preview else 42
ci = nn.new("GeometryNodeCollectionInfo")
ci.inputs["Collection"].default_value = grass_src
ci.inputs["Separate Children"].default_value = True
ci.inputs["Reset Children"].default_value = True
inst = nn.new("GeometryNodeInstanceOnPoints")
inst.inputs["Pick Instance"].default_value = True
rnd_rot = nn.new("FunctionNodeRandomValue")
rnd_rot.data_type = "FLOAT_VECTOR"
rnd_rot.inputs["Max"].default_value = (0, 0, 6.283)
rnd_sc = nn.new("FunctionNodeRandomValue")
rnd_sc.data_type = "FLOAT"
float_ins = [s for s in rnd_sc.inputs if s.type == "VALUE" and s.name in ("Min", "Max")]
float_ins[0].default_value = 0.7
float_ins[1].default_value = 1.3
float_out = next(s for s in rnd_sc.outputs if s.type == "VALUE")
join = nn.new("GeometryNodeJoinGeometry")
nl.new(gi.outputs["Geometry"], dist.inputs["Mesh"])
nl.new(dist.outputs["Points"], inst.inputs["Points"])
nl.new(ci.outputs["Instances"], inst.inputs["Instance"])
nl.new(next(s for s in rnd_rot.outputs if s.type == "VECTOR"), inst.inputs["Rotation"])
nl.new(float_out, inst.inputs["Scale"])
nl.new(gi.outputs["Geometry"], join.inputs["Geometry"])
nl.new(inst.outputs["Instances"], join.inputs["Geometry"])
nl.new(join.outputs["Geometry"], go.inputs["Geometry"])
gn.node_group = tree

# ── Postes de luz ───────────────────────────────────────────────────────────
for x in (-40, -10, 20, 50):
    bpy.ops.mesh.primitive_cylinder_add(radius=0.08, depth=6, location=(x, -(YARD + 2.4), 3))
    p = bpy.context.active_object
    p.data.materials.append(M["lamp"])
    box(f"arm_{x}", (0.1, 1.3, 0.08), (x, -(YARD + 2.4) - 0.6, 5.95), M["lamp"], site)
    head = box(f"head_{x}", (0.45, 0.28, 0.1), (x, -(YARD + 2.4) - 1.2, 5.88), M["bulb"], site)
    if args.time != "day":
        L = bpy.data.lights.new(f"street_{x}", "POINT")
        L.energy = 2800 if args.time == "night" else 500
        L.color = (1.0, 0.8, 0.55)
        L.shadow_soft_size = 0.3
        lo = bpy.data.objects.new(L.name, L)
        lo.location = (x, -(YARD + 2.4) - 1.2, 5.6)
        site.objects.link(lo)
if args.time != "day":
    M["bulb"].node_tree.nodes["Principled BSDF"].inputs["Emission Strength"].default_value = 30 if args.time == "night" else 8

# ── Cielo HDRI ──────────────────────────────────────────────────────────────
world = bpy.data.worlds.new("World")
scene.world = world
world.use_nodes = True
wn = world.node_tree.nodes
wl = world.node_tree.links
env = wn.new("ShaderNodeTexEnvironment")
env.image = bpy.data.images.load(os.path.join(HI, "hdri", HDRI[args.time]))
wmap = wn.new("ShaderNodeMapping")
wco = wn.new("ShaderNodeTexCoord")
wmap.inputs["Rotation"].default_value = (0, 0, math.radians({"day": float(os.environ.get("SUNROT", 40)), "sunset": float(os.environ.get("SUNROT", 300)), "night": 0}[args.time]))
wl.new(wco.outputs["Generated"], wmap.inputs["Vector"])
wl.new(wmap.outputs["Vector"], env.inputs["Vector"])
bg = wn["Background"]
bg.inputs["Strength"].default_value = {"day": 1.0, "sunset": 1.1, "night": 1.25}[args.time]
wl.new(env.outputs["Color"], bg.inputs["Color"])

# ── Cámara (con objetivo: Track To) ─────────────────────────────────────────
cam_data = bpy.data.cameras.new("Camera")
cam_data.lens = float(os.environ.get("LENS", 26))
cam_data.sensor_fit = "HORIZONTAL"
cam = bpy.data.objects.new("Camera", cam_data)
scene.collection.objects.link(cam)
CAM0 = Vector((float(os.environ.get("CAMX", -42)), float(os.environ.get("CAMY", -34)), float(os.environ.get("CAMZ", 16))))
TGT0 = Vector((float(os.environ.get("TX", -22)), float(os.environ.get("TY", 4)), float(os.environ.get("TZ", 0.5))))
aim = bpy.data.objects.new("CamTarget", None)
scene.collection.objects.link(aim)
cam.location = CAM0
aim.location = TGT0
track = cam.constraints.new("TRACK_TO")
track.target = aim
track.track_axis = "TRACK_NEGATIVE_Z"
track.up_axis = "UP_Y"
scene.camera = cam

# ── Render ──────────────────────────────────────────────────────────────────
r = scene.render
r.engine = "CYCLES"
r.resolution_x = 1280 if args.preview else args.width
r.resolution_y = int(r.resolution_x * 16 / 9) if args.portrait else int(r.resolution_x * 9 / 16)
r.resolution_percentage = 100
r.use_motion_blur = False
r.image_settings.file_format = "JPEG"
r.image_settings.quality = 88
cy = scene.cycles
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "METAL"
prefs.get_devices()
for d in prefs.devices:
    d.use = d.type == "METAL"
cy.device = "GPU"
cy.samples = 24 if args.preview else args.samples
cy.use_adaptive_sampling = True
cy.use_denoising = True
cy.max_bounces = 6
scene.view_settings.view_transform = "AgX"
try:
    scene.view_settings.look = "AgX - Medium High Contrast"
except TypeError:
    pass
if args.time == "night":
    scene.view_settings.exposure = 0.55  # la noche, un poco más luminosa

os.makedirs(OUT, exist_ok=True)
FRAMES = os.path.join(ROOT, "assets", "renders", "frames")


def featured():
    return [hi for hi in house_info if hi["featured"]]


def spot_of(hi):
    mn, mx = hi["min"], hi["max"]
    top = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, mx.z + 0.6))
    base = Vector(((mn.x + mx.x) / 2, mn.y, 0))
    p_top = world_to_camera_view(scene, cam, top)
    p_base = world_to_camera_view(scene, cam, base)
    left = world_to_camera_view(scene, cam, Vector((mn.x, mn.y, mx.z)))
    right = world_to_camera_view(scene, cam, Vector((mx.x, mn.y, mx.z)))
    return {"model": hi["model"], "x": round(p_top.x, 4), "y": round(1 - p_top.y, 4), "baseY": round(1 - p_base.y, 4), "left": round(left.x, 4), "right": round(right.x, 4)}


def key(obj, frame, path="location", interp="BEZIER"):
    obj.keyframe_insert(data_path=path, frame=frame)
    ad = obj.animation_data
    if ad and ad.action:
        try:
            for fc in ad.action.fcurves:
                for kp in fc.keyframe_points:
                    kp.interpolation = interp
        except AttributeError:
            pass  # Blender 5: las acciones por capas usan BEZIER por defecto


def render_animation(name, n):
    if os.environ.get("NORENDER"):
        for f in (40, n):
            scene.frame_set(f)
            for o in scene.objects:
                if o.type == "MESH" and not o.hide_render:
                    z = (o.matrix_world @ Vector(o.bound_box[6])).z
                    if z > 6.0 and abs((o.matrix_world @ Vector(o.bound_box[0])).x - 17) < 20:
                        print("HIGH", f, o.name, round(z, 2), o.animation_data is not None)
        return
    out_dir = os.path.join(FRAMES, name)
    os.makedirs(out_dir, exist_ok=True)
    scene.frame_start = int(os.environ.get("FROM", 1))
    scene.frame_end = n
    scene.frame_step = int(os.environ.get("STEP", 1))  # STEP>1: prueba rápida con pocos cuadros
    r.fps = 24
    r.filepath = os.path.join(out_dir, "")
    bpy.ops.render.render(animation=True)
    print("FRAMES", out_dir)


if args.anim == "still":
    name = f"street-{args.time}{'-preview' if args.preview else ''}.jpg"
    r.filepath = os.path.join(OUT, name)
    bpy.ops.render.render(write_still=True)
    print("RENDER", r.filepath)
    spots = [spot_of(hi) for hi in featured()]
    with open(os.path.join(OUT, "street-hotspots.json"), "w") as f:
        json.dump({"aspect": r.resolution_x / r.resolution_y, "spots": spots}, f, indent=2)
    print("SPOTS", spots)

elif args.anim == "hero":
    # Recorrido lento de la cámara a lo largo de la calle (se reproduce en ida y vuelta en la web).
    n = args.frames or 192
    cam.location = CAM0
    aim.location = TGT0
    key(cam, 1)
    key(aim, 1)
    cam.location = CAM0 + Vector((7.5, 3.0, -1.6))
    aim.location = TGT0 + Vector((5.0, 1.5, 0.0))
    key(cam, n)
    key(aim, n)
    frames = []
    for f in range(1, n + 1):
        scene.frame_set(f)
        frames.append([spot_of(hi) for hi in featured()])
    with open(os.path.join(OUT, f"street-hero-{args.time}.json"), "w") as fh:
        json.dump({"aspect": r.resolution_x / r.resolution_y, "fps": 24, "frames": frames}, fh)
    render_animation(f"hero-{args.time}", n)

elif args.anim == "intro":
    # Intro de carga (se reproduce una vez): la cámara baja desde el cielo sobre el bosque, en
    # curva, hasta la pose exacta del primer cuadro del loop (CAM0/TGT0), llegando en reposo.
    n = args.frames or 96
    cam.location = CAM0 + Vector((-18.0, -46.0, 62.0))
    aim.location = TGT0 + Vector((6.0, 26.0, 0.0))
    key(cam, 1)
    key(aim, 1)
    cam.location = CAM0 + Vector((-9.0, -16.0, 18.0))
    aim.location = TGT0 + Vector((3.0, 9.0, 0.0))
    key(cam, int(n * 0.55))
    key(aim, int(n * 0.55))
    cam.location = CAM0
    aim.location = TGT0
    key(cam, n)
    key(aim, n)
    frames = []
    for f in range(1, n + 1):
        scene.frame_set(f)
        frames.append([spot_of(hi) for hi in featured()])
    with open(os.path.join(OUT, f"street-intro-{args.time}.json"), "w") as fh:
        json.dump({"aspect": r.resolution_x / r.resolution_y, "fps": 24, "frames": frames}, fh)
    render_animation(f"intro-{args.time}", n)

elif args.anim == "house":
    # Vuelo hacia la casa: el techo se levanta y la cámara sube hasta verla desde arriba.
    # (La de dos plantas termina igual, sobre la casa armada: la web baja de piso desde ahí.)
    hi = next(h for h in featured() if h["model"] == args.model)
    two = "upper" in hi
    n = args.frames or 72
    mn, mx = hi["min"], hi["max"]
    c = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, 0))
    size = max(mx.x - mn.x, mx.y - mn.y)
    half_fov = math.atan(18 / cam_data.lens)  # sensor de 36 mm, ajuste horizontal
    # Todas las casas terminan igual: techo fuera y vista cenital sobre la casa armada (en la de dos
    # plantas se ve la planta alta; la web permite bajar a la planta baja desde ahí).
    end_c, end_w = c, size
    top_h = max(end_w * 0.5 / math.tan(half_fov) * 1.12, size * 1.15) + 2
    if args.portrait:
        # Vertical (celular): la casa entera cabe a lo ancho (campo horizontal estrecho) y a lo alto.
        tan_h = math.tan(half_fov)
        tan_v = tan_h * r.resolution_y / r.resolution_x
        # Se mide desde lo alto de los muros (mx.z), no desde el piso: la planta alta queda más cerca.
        # Los teléfonos son más altos que 9:16 (≈9:19.5): al llenar la pantalla se recortan los lados
        # (queda ~82 % del ancho). La casa debe caber en ese ancho visible.
        tan_hv = tan_h * (16 / 9) / (19.5 / 9)
        top_h = mx.z + max((mx.x - mn.x) / 2 / tan_hv, (mx.y - mn.y) / 2 / tan_v) * 1.06
    cam.location = CAM0
    # Vertical: arranca desde la misma calle pero mirando ya a la casa elegida (el cuadro vertical
    # centrado en la calle la dejaría fuera).
    aim.location = (c + Vector((0, 0, 1.0))) if args.portrait else TGT0
    key(cam, 1)
    key(aim, 1)
    mid = int(n * (0.4 if two else 0.45))
    cam.location = c + Vector((-size * 0.6, -size * 1.3, size * 0.75 + 5))
    aim.location = c + Vector((0, 0, 1.0))
    key(cam, mid)
    key(aim, mid)
    cam.location = end_c + Vector((0, -0.6, top_h))
    aim.location = end_c
    key(cam, n)
    key(aim, n)

    def lift(obj, f0, f1, dz=7):
        # Sube y desaparece (no debe quedar entre la cámara cenital y la casa).
        z0 = obj.location.z
        key(obj, f0)
        obj.location.z = z0 + dz
        key(obj, f1)
        for f, hide in ((f1 - 1, False), (f1, True)):
            obj.hide_render = hide
            obj.keyframe_insert(data_path="hide_render", frame=f)
        obj.hide_render = False

    # Cielos falsos del modelo (celosías, losas delgadas a ~2.4 m sobre cada piso): se ocultan con el techo.
    hide_at = int(n * 0.4)
    for o in hi["meshes"]:
        a = o.matrix_world @ Vector(o.bound_box[0])
        b = o.matrix_world @ Vector(o.bound_box[6])
        lo, hi_z = min(a.z, b.z), max(a.z, b.z)
        floor = 3.0 if (two and lo > 2.95) else 0.0
        if lo - floor > 2.2 and hi_z - lo < 0.6:
            for f, hide in ((hide_at - 1, False), (hide_at, True)):
                o.hide_render = hide
                o.keyframe_insert(data_path="hide_render", frame=f)
            print("CEILING", o.name)
    # Cielos dentro de la malla de estructura (p. ej. la Olivo): se separan las caras horizontales
    # anchas cerca del techo (no los remates delgados de los muros) y se ocultan con el techo.
    for o in list(hi["meshes"]):
        if o.type != "MESH" or o.hide_render:
            continue
        mw = o.matrix_world
        floor = 3.0 if (two and (mw @ Vector(o.bound_box[0])).z > 2.95) else 0.0
        bm = bmesh.new()
        bm.from_mesh(o.data)
        cut = []
        for f in bm.faces:
            nrm = (mw.to_3x3() @ f.normal).normalized()
            if abs(nrm.z) < 0.9:
                continue
            ws = [mw @ v.co for v in f.verts]
            cz = sum(p.z for p in ws) / len(ws)
            if cz - floor < 2.5:
                continue
            if min(max(p.x for p in ws) - min(p.x for p in ws), max(p.y for p in ws) - min(p.y for p in ws)) < 0.6:
                continue
            cut.append(f)
        if not cut:
            bm.free()
            continue
        keep = {f.index for f in cut}
        bm2 = bm.copy()
        bmesh.ops.delete(bm, geom=cut, context="FACES")
        bm.to_mesh(o.data)
        bm.free()
        bmesh.ops.delete(bm2, geom=[f for f in bm2.faces if f.index not in keep], context="FACES")
        me = bpy.data.meshes.new(o.data.name + "_cielo")
        bm2.to_mesh(me)
        bm2.free()
        for m in o.data.materials:
            me.materials.append(m)
        ceil = bpy.data.objects.new(o.name + "_cielo", me)
        for c in o.users_collection:
            c.objects.link(ceil)
        ceil.parent = o.parent
        ceil.matrix_parent_inverse = o.matrix_parent_inverse.copy()
        ceil.matrix_basis = o.matrix_basis.copy()
        for f, hide in ((hide_at - 1, False), (hide_at, True)):
            ceil.hide_render = hide
            ceil.keyframe_insert(data_path="hide_render", frame=f)
        print("CEILING-SPLIT", o.name, len(cut))
    for obj in (hi["roof"], hi["rim"]):
        lift(obj, int(n * 0.28), int(n * 0.62))
    render_animation(f"house-{args.model}-{args.time}{'-portrait' if args.portrait else ''}", n)

elif args.anim == "beauty":
    # Fotos de cada modelo para la landing: exterior cercano y vista cenital sin techo.
    r.resolution_x = args.width
    r.resolution_y = int(args.width * 9 / 16)
    beauty = os.path.join(OUT, "models")
    os.makedirs(beauty, exist_ok=True)
    # Los árboles de la acera tapan las fachadas desde cerca: fuera de estas fotos.
    for o in scene.objects:
        if o.instance_type == "COLLECTION" and -16 < o.location.y < -4:
            o.hide_render = True
    for hi in featured():
        mn, mx = hi["min"], hi["max"]
        c = Vector(((mn.x + mx.x) / 2, (mn.y + mx.y) / 2, 0))
        w = mx.x - mn.x
        size = max(w, mx.y - mn.y)
        cam_data.lens = 30
        cam.location = Vector((c.x - w * 0.55 - 4, mn.y - size * 0.9 - 6, 5.5 if "upper" in hi else 4.2))
        aim.location = Vector((c.x + w * 0.05, c.y, 2.4 if "upper" in hi else 1.4))
        hi["roof"].hide_render = False
        hi["rim"].hide_render = False
        r.filepath = os.path.join(beauty, f"{hi['model']}-exterior{'-night' if args.time == 'night' else ''}.jpg")
        bpy.ops.render.render(write_still=True)
        print("BEAUTY", r.filepath)
        if True:  # vista cenital sin techo (la web usa solo noche)
            cam_data.lens = 35
            cam.location = c + Vector((0, -0.4, size * 1.25 + 6))
            aim.location = c
            hi["roof"].hide_render = True
            hi["rim"].hide_render = True
            if "upper" in hi:
                # Las dos plantas lado a lado, como en la web.
                cam.location = Vector((c.x + EXPLODE[0] / 2, c.y - 0.4, (size + EXPLODE[0]) * 0.95 + 6))
                aim.location = Vector((c.x + EXPLODE[0] / 2, c.y, 0))
                hi["upper"].location.x += EXPLODE[0]
                hi["upper"].location.z -= EXPLODE[1]
                hi["ground_roof"].hide_render = True
                hi["ground_rim"].hide_render = True
                hi["stair"]["roof"].hide_render = True
            r.filepath = os.path.join(beauty, f"{hi['model']}-top{'-night' if args.time == 'night' else ''}.jpg")
            bpy.ops.render.render(write_still=True)
            print("BEAUTY", r.filepath)
            hi["roof"].hide_render = False
            hi["rim"].hide_render = False
    # Toma de la calle a la altura de los ojos (para la landing): desde la acera de enfrente,
    # con las tres casas modelo y las ventanas encendidas.
    for hi in featured():
        hi["roof"].hide_render = False
        hi["rim"].hide_render = False
        if "upper" in hi:
            hi["upper"].location.x -= EXPLODE[0]
            hi["upper"].location.z += EXPLODE[1]
            for o in (hi["ground_roof"], hi["ground_rim"], hi["stair"]["roof"]):
                o.hide_render = False
    fx = [((h["min"].x + h["max"].x) / 2) for h in featured()]
    for name, cx_, lens, cz in (("street-eye", (min(fx) + max(fx)) / 2, 22, 1.65), ("maquilishuat-eye", fx[-1], 30, 1.5)):
        cam_data.lens = lens
        cam.location = Vector((cx_ - (6 if name == "street-eye" else 9), STREET_Y - 5.2, cz))
        aim.location = Vector((cx_, 5.0, 2.6 if name == "street-eye" else 3.0))
        r.filepath = os.path.join(beauty, f"{name}{'-night' if args.time == 'night' else ''}.jpg")
        bpy.ops.render.render(write_still=True)
        print("BEAUTY", r.filepath)
