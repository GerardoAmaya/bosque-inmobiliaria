// Codifica los videos de la portada para la web (H.264, sin audio, moov al inicio).
//
//   hero-<time>    recorrido de la calle en ida y vuelta (ping-pong) sin costura: 0…N-1 y N-2…1
//   intro-<time>   una sola pasada: la cámara baja del bosque y termina en el cuadro 1 del recorrido
//   house-<m>-<t>  vuelo a cada casa (Maquilishuat: 96 cuadros; las demás: 72)
//   house-<m>-<t>-portrait  el mismo vuelo en vertical para teléfonos (1080×1920, una variante)
//
// Variantes por ancho (public/renders/video/<nombre><sufijo>.mp4):
//   -2560   solo si la fuente tiene ≥ 2560 px (pantallas retina grandes)
//   (sin sufijo) la base: 1600 px (portada e intro) o 1920 px (vuelos a las casas), o la fuente si es menor
//   -mobile 960 px
//
// Fuentes:
//   por defecto  cuadros de Blender en assets/renders/frames/<nombre>/0001.jpg…
//                Salta las secuencias que faltan, están incompletas, se están escribiendo o mezclan
//                tamaños (el primer y el último cuadro deben medir lo mismo).
//   --from-mp4 <dir>  vuelve a comprimir videos ya codificados (<dir>/<nombre>.mp4, la portada ya en
//                ida y vuelta). Útil para ganar compresión sin los cuadros.
//
// Se puede correr las veces que haga falta: salta lo que ya está al día (--force para rehacer).
//
// Uso:
//   node scripts/render/encode.mjs [--frames <dir> | --from-mp4 <dir>] [--out <dir>]
//                                  [--only hero|intro|house|portrait] [--hero-frames 192] [--intro-frames 96]
//                                  [--house-frames N] [--force]
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const TIMES = ['night', 'day'];
const MODELS = ['olivo', 'ceiba', 'maquilishuat'];
const FPS = 24;

const argv = process.argv.slice(2);
const arg = (name, fallback) => {
  const i = argv.indexOf(`--${name}`);
  return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : fallback;
};
const flag = (name) => argv.includes(`--${name}`);

const FRAMES = path.resolve(arg('frames', path.join(ROOT, 'assets', 'renders', 'frames')));
const FROM_MP4 = arg('from-mp4', null) && path.resolve(arg('from-mp4'));
const OUT = path.resolve(arg('out', path.join(ROOT, 'public', 'renders', 'video')));
const ONLY = arg('only', null);
const HERO_FRAMES = Number(arg('hero-frames', 192));
const INTRO_FRAMES = Number(arg('intro-frames', 96));
const HOUSE_DEFAULT = { olivo: 72, ceiba: 72, maquilishuat: 96 };
const houseFrames = (model) => Number(arg('house-frames', HOUSE_DEFAULT[model]));
const FORCE = flag('force');

if (spawnSync('ffmpeg', ['-version']).status !== 0) {
  console.error('Falta ffmpeg en el PATH.');
  process.exit(1);
}

/**
 * Calidad por tipo y variante (CRF de x264, preset veryslow, tune film). Ajustado para que la
 * portada base (1600 px, 16 s en ida y vuelta) pese ~9–10 MB y la de 2560 ~14 MB.
 * keyint: la portada y el intro llevan GOP de 12 cuadros (0.5 s): la web busca dentro del video
 * (rebobinado antes del vuelo, adelantar el intro) y así cada búsqueda decodifica poco.
 */
const KINDS = {
  hero: { base: 1600, crf: { 2560: 27, base: 26, mobile: 28 }, keyint: 12 },
  intro: { base: 1600, crf: { 2560: 25, base: 24, mobile: 27 }, keyint: 12 },
  house: { base: 1920, crf: { 2560: 24, base: 23, mobile: 26 }, keyint: 24 },
  // Vuelo vertical para teléfonos (1080×1920): una sola variante.
  portrait: { base: 1080, crf: { base: 25 }, keyint: 24, single: true },
};

const x264 = (keyint) => [
  '-an', '-c:v', 'libx264', '-preset', 'veryslow', '-tune', 'film', '-profile:v', 'high', '-pix_fmt', 'yuv420p',
  '-x264-params', `keyint=${keyint}:min-keyint=${keyint}:scenecut=0`, '-movflags', '+faststart',
];

const rel = (p) => (p.startsWith(ROOT) ? path.relative(ROOT, p) : p);
// Los JPEG de Blender vienen en rango completo (yuvj): se pasan a rango de video (tv) estándar.
const TV = 'scale=in_range=pc:out_range=tv,format=yuv420p';

function probeSize(file) {
  const r = spawnSync('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', file], { encoding: 'utf8' });
  const [w, h] = r.stdout.trim().split(',').map(Number);
  return w && h ? { w, h } : null;
}

/** Cuadros de una secuencia (0001.jpg…), o el motivo para saltarla. */
function sequence(dir, expected) {
  if (!existsSync(dir)) return { skip: 'no existe todavía' };
  const files = readdirSync(dir).filter((f) => /^\d{4}\.(jpe?g|png)$/i.test(f)).sort();
  if (files.length < expected) return { skip: `incompleta (${files.length}/${expected} cuadros)` };
  const use = files.slice(0, expected);
  // Blender escribe los cuadros uno a uno: el último no debe estar a medio escribir.
  const last = path.join(dir, use[use.length - 1]);
  if (Date.now() - statSync(last).mtimeMs < 5000) return { skip: 'se está escribiendo' };
  // Un re-render en curso deja la carpeta con cuadros de dos tamaños: no se codifica.
  const a = probeSize(path.join(dir, use[0]));
  const b = probeSize(last);
  if (!a || !b) return { skip: 'no se pudo leer el tamaño de los cuadros' };
  if (a.w !== b.w || a.h !== b.h) return { skip: `tamaños mezclados (${a.w}×${a.h} y ${b.w}×${b.h}): re-render en curso` };
  const newest = Math.max(...use.map((f) => statSync(path.join(dir, f)).mtimeMs));
  return { files: use, ext: path.extname(use[0]), newest, width: a.w };
}

/** Video ya codificado como fuente (--from-mp4). */
function mp4Source(name) {
  const file = path.join(FROM_MP4, `${name}.mp4`);
  if (!existsSync(file)) return { skip: `no existe ${rel(file)}` };
  const size = probeSize(file);
  if (!size) return { skip: 'no se pudo leer el video' };
  return { file, newest: statSync(file).mtimeMs, width: size.w };
}

const upToDate = (out, newest) => !FORCE && existsSync(out) && statSync(out).mtimeMs > newest && statSync(out).size > 0;

function ffmpeg(args, label) {
  const t = Date.now();
  const out = args[args.length - 1];
  const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'inherit', 'inherit'] });
  if (r.status !== 0) throw new Error(`ffmpeg falló: ${label}`);
  const mb = (statSync(out).size / 1e6).toFixed(2);
  console.log(`  ✓ ${rel(out)}  ${mb} MB  (${((Date.now() - t) / 1000).toFixed(1)} s)`);
}

/** Variantes que corresponden a una fuente de cierto ancho. */
function variants(kind, width) {
  const k = KINDS[kind];
  const list = [];
  if (k.single) return [{ suffix: '', width: Math.min(k.base, width), crf: k.crf.base }];
  if (width >= 2560) list.push({ suffix: '-2560', width: 2560, crf: k.crf[2560] });
  list.push({ suffix: '', width: Math.min(k.base, width), crf: k.crf.base });
  list.push({ suffix: '-mobile', width: 960, crf: k.crf.mobile });
  return list;
}

mkdirSync(OUT, { recursive: true });
let made = 0;
let skipped = 0;

/**
 * Codifica todas las variantes de una secuencia.
 * `loop`: la fuente son cuadros de la portada → se arma la ida y vuelta.
 */
function encode(kind, name, expected, { loop = false } = {}) {
  const src = FROM_MP4 ? mp4Source(name) : sequence(path.join(FRAMES, name), expected);
  if (src.skip) {
    skipped++;
    console.log(`  · ${name}: ${src.skip}`);
    return;
  }
  for (const v of variants(kind, src.width)) {
    const out = path.join(OUT, `${name}${v.suffix}.mp4`);
    if (upToDate(out, src.newest)) {
      console.log(`  = ${rel(out)} al día`);
      continue;
    }
    const scale = v.width < src.width ? `scale=${v.width}:-2:flags=lanczos,` : '';
    let input;
    let filter;
    if (FROM_MP4) {
      input = ['-i', src.file];
      filter = ['-vf', `${scale}format=yuv420p`];
    } else {
      input = ['-framerate', String(FPS), '-start_number', '1', '-i', path.join(FRAMES, name, `%04d${src.ext}`)];
      const n = src.files.length;
      if (loop) {
        // Ida 0…N-1 y vuelta N-2…1: al repetir, el cuadro 0 sigue al 1 sin cuadros duplicados.
        // (La web asume este orden: cuadro = t < N ? t : 2N-2-t, con 2N-2 cuadros en total.)
        filter = ['-filter_complex', `[0:v]trim=end_frame=${n},${scale}${TV}[s];[s]split[a][b];[b]reverse,trim=start_frame=1:end_frame=${n - 1},setpts=PTS-STARTPTS[r];[a][r]concat=n=2:v=1:a=0`];
      } else {
        filter = ['-vf', `trim=end_frame=${n},${scale}${TV}`];
      }
    }
    ffmpeg([...input, ...filter, ...x264(KINDS[kind].keyint), '-crf', String(v.crf), '-r', String(FPS), out], name);
    made++;
  }
}

const only = (part) => !ONLY || ONLY === part;
if (FROM_MP4) console.log(`Fuente: videos en ${rel(FROM_MP4)}`);

if (only('hero')) {
  console.log('Portada (ida y vuelta):');
  for (const time of TIMES) encode('hero', `hero-${time}`, HERO_FRAMES, { loop: true });
}
if (only('intro')) {
  console.log('Intro de la portada (una pasada):');
  for (const time of TIMES) encode('intro', `intro-${time}`, INTRO_FRAMES);
}
if (only('house')) {
  console.log('Vuelo a cada casa:');
  for (const time of TIMES) for (const model of MODELS) encode('house', `house-${model}-${time}`, houseFrames(model));
}
if (only('portrait')) {
  console.log('Vuelo a cada casa, vertical (teléfonos):');
  for (const time of TIMES) for (const model of MODELS) encode('portrait', `house-${model}-${time}-portrait`, houseFrames(model));
}

console.log(`\n${made} video(s) codificado(s), ${skipped} secuencia(s) pendiente(s). Salida: ${rel(OUT)}`);
