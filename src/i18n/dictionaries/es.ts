// Diccionario en español (idioma principal). Su forma define el tipo `Dictionary`: el diccionario
// inglés debe tener exactamente las mismas claves (una clave faltante o de más no compila).
// Los textos de datos (modelos, amenidades, estados…) se toman del inventario para no duplicarlos:
// el inventario sigue siendo la fuente en español y los IDs no cambian.
import { AMENITIES, MODELS, ORIENTATION_LABEL, STATUS_LABEL } from '@/lib/inventory';

const amenity = (id: string) => {
  const a = AMENITIES.find((x) => x.id === id)!;
  return { name: a.name, description: a.description, hours: a.hours };
};

const es = {
  meta: {
    title: 'Bosque Alto — Casas en Santa Tecla',
    description: 'Tres modelos de casa en maqueta 3D con plano y medidas reales, y un asesor con IA que calcula tu cuota según salario y prima.',
    creditsTitle: 'Créditos 3D — Bosque Alto',
    creditsDescription: 'Autores y licencias de los modelos 3D usados en Bosque Alto.',
    notFoundTitle: 'Página no encontrada — Bosque Alto',
  },

  locale: {
    label: 'Idioma',
    names: { es: 'Español', en: 'English' },
    short: { es: 'ES', en: 'EN' },
  },

  /** Datos del proyecto e inventario, por ID. */
  data: {
    delivery: 'Diciembre 2027',
    status: { ...STATUS_LABEL },
    orientation: { ...ORIENTATION_LABEL },
    /** Característica del lote según su orientación (inventory.ts → FEATURES). */
    feature: {
      N: 'Vista al volcán',
      E: 'Sol de mañana',
      S: 'Frente a área verde',
      O: 'Atardeceres y lote esquinero',
    },
    models: {
      olivo: { tagline: MODELS.olivo.tagline, description: MODELS.olivo.description },
      ceiba: { tagline: MODELS.ceiba.tagline, description: MODELS.ceiba.description },
      maquilishuat: { tagline: MODELS.maquilishuat.tagline, description: MODELS.maquilishuat.description },
    },
    amenities: {
      access: amenity('access'),
      pool: amenity('pool'),
      park: amenity('park'),
      clubhouse: amenity('clubhouse'),
      gym: amenity('gym'),
    },
    /** Nombre corto de cada amenidad (plano del conjunto). */
    amenityShort: { access: 'Acceso', pool: 'Piscina', park: 'Parque central', clubhouse: 'Casa club', gym: 'Gimnasio' },
    /** Cinta de amenidades (sin "24/7" ni "al aire libre"). */
    amenityMarquee: { access: 'Acceso controlado', pool: 'Piscina y ranchos', park: 'Parque central', clubhouse: 'Casa club', gym: 'Gimnasio' },
    levels: { baja: 'Planta baja', alta: 'Planta alta' },
    /** Espacios de las casas: la clave es el nombre en spaces.ts (ID estable). */
    rooms: {
      Sala: 'Sala',
      'Cocina y comedor': 'Cocina y comedor',
      Habitación: 'Habitación',
      Vestidor: 'Vestidor',
      Baño: 'Baño',
      Lavandería: 'Lavandería',
      'Patio de servicio': 'Patio de servicio',
      Comedor: 'Comedor',
      Cocina: 'Cocina',
      Terraza: 'Terraza',
      'Baño social': 'Baño social',
      'Habitación 3': 'Habitación 3',
      Pasillo: 'Pasillo',
      'Habitación 2': 'Habitación 2',
      'Habitación principal': 'Habitación principal',
      'Suite de visitas': 'Suite de visitas',
      Servicios: 'Servicios',
      'Terraza social': 'Terraza social',
      'Suite 1': 'Suite 1',
      'Baño suite 1': 'Baño suite 1',
      'Suite 2': 'Suite 2',
      'Baño suite 2': 'Baño suite 2',
      Balcón: 'Balcón',
      'Family room': 'Family room',
      'Suite principal': 'Suite principal',
      'Vestidor y baño principal': 'Vestidor y baño principal',
    },
  },

  topbar: {
    crumbsLabel: 'Ubicación',
    models: 'Modelos',
    model: (name: string) => `Modelo ${name}`,
    plan: 'Plano 2D',
    brandTop: (name: string) => `${name}, ir al inicio`,
    brandBack: (name: string) => `${name}, volver al inicio`,
  },

  nav: {
    label: 'Secciones',
    sections: {
      residencial: 'Residencial',
      modelos: 'Modelos',
      disponibilidad: 'Disponibilidad',
      ubicacion: 'Ubicación',
      financiamiento: 'Financiamiento',
      proceso: 'Proceso',
    },
    cta: 'Agendar visita',
    openMenu: 'Abrir menú',
    closeMenu: 'Cerrar menú',
    menu: 'Menú',
  },

  hero: {
    eyebrow: (location: string, delivery: string) => `${location} · Entrega ${delivery.toLowerCase()}`,
    title: ['Tu casa, antes', 'de que exista.'],
    lead: (homes: number, city: string) => `${homes} casas en ${city}. Abre cada modelo en 3D, recórrelo espacio por espacio y mira el plano con medidas reales.`,
    pick: 'Elige un modelo',
    count: (available: number, total: number) => `${available} de ${total} disponibles`,
    rowAria: (name: string, area: number, bedrooms: number, from: string | null) =>
      `Explorar el modelo ${name} en 3D: ${area} m², ${bedrooms} ${bedrooms === 1 ? 'habitación' : 'habitaciones'}, ${from ? `desde ${from}` : 'agotado'}`,
    rowMeta: (area: number, bedrooms: number) => `${area} m² · ${bedrooms} hab`,
    soldOut: 'Agotado',
    ask: '¿Cuánto puedo pagar?',
    askCta: 'Pregúntale al asesor',
  },

  street: {
    label: 'Calle de Bosque Alto',
    enter: (name: string) => `Entrar al modelo ${name}`,
    meta: (area: number, bedrooms: number, baths: string) => `${area} m² · ${bedrooms} hab · ${baths} baños`,
    from: (price: string) => `desde ${price}`,
    soldOut: 'Agotado',
    go: 'Entrar →',
  },

  manifesto: {
    eyebrow: 'El residencial',
    srTitle: 'Qué es Bosque Alto',
    statement: (homes: number) => `${homes} casas entre cafetales y aire de montaña, a minutos de todo. Un residencial para vivir despacio sin alejarte de la ciudad.`,
    accent: ['cafetales', 'montaña', 'despacio'],
    seal: 'Santa Tecla · 900 m sobre el mar · Bosque Alto · casas entre cafetales · ',
    stats: {
      homes: 'casas en total',
      models: 'modelos de casa',
      taken: 'vendido o reservado',
      delivery: 'entrega en diciembre',
    },
    link: 'Conoce los modelos',
  },

  models: {
    eyebrow: 'Modelos',
    srTitle: 'Tres modelos de casa',
    tablist: 'Modelos de casa',
    stageAria: (name: string) => `Maqueta 3D del modelo ${name}, sin techo, con sus espacios amueblados. Arrastra o usa las flechas para girarla.`,
    drag: 'Arrastra para girar',
    liftDown: 'Bajar la planta alta',
    liftUp: 'Ver la planta baja',
    liftHint: 'o pasa el cursor',
    spec: (area: number, bedrooms: number, baths: number, bathsText: string, levels: number) =>
      [
        `${area} m²`,
        `${bedrooms} ${bedrooms === 1 ? 'habitación' : 'habitaciones'}`,
        `${bathsText} ${baths === 1 ? 'baño' : 'baños'}`,
        `${levels} ${levels === 1 ? 'planta' : 'plantas'}`,
      ].join(' · '),
    from: 'Desde',
    basePrice: 'Precio base',
    available: (n: number) => `${n} disponibles`,
    soldOut: 'Agotado',
    explore: 'Explorar en 3D',
    lots: 'Ver lotes',
  },

  availability: {
    eyebrow: 'Disponibilidad',
    title: ['Elige tu lote,', 'antes que alguien más.'],
    available: 'disponibles',
    reserved: 'reservadas',
    sold: 'vendidas',
    filter: 'Filtrar por modelo',
    all: 'Todos',
    onlyAvailable: 'Solo disponibles',
    house: (id: string) => `Casa ${id}`,
    model: (name: string) => `Modelo ${name}`,
    soldPrice: 'Vendida',
    line: (price: string, land: number, orientation: string) => `${price} · terreno ${land} m² · ${orientation.toLowerCase()}`,
    soldNote: 'Esta casa ya tiene dueño. Prueba con las disponibles del mismo modelo.',
    explore: (id: string) => `Explorar ${id} en 3D`,
    idleTitle: 'Plano del conjunto',
    free: (available: number, total: number) => `${available} de ${total} casas libres`,
    idleNote: 'Pasa el cursor (o toca) una casa para ver su precio, terreno y orientación. Las disponibles se abren directo en 3D.',
    legend: 'Leyenda',
    srUnits: 'Casas del residencial',
    srUnit: (id: string, model: string, status: string, price: string | null) => `Casa ${id}, modelo ${model}, ${status}${price ? `, ${price}` : ''}`,
    srAmenities: 'Amenidades',
    amenityLine: (name: string, description: string, hours: string) => `${name}: ${description} Horario: ${hours}.`,
  },

  location: {
    eyebrow: 'Ubicación',
    title: ['Santa Tecla,', 'a la altura justa.'],
    lead: 'A 900 metros sobre el nivel del mar, con el clima fresco del volcán y la Carretera al Puerto a un minuto. Colegios, parques y servicios a menos de diez minutos.',
    mapTitle: 'Mapa ilustrado de Santa Tecla con Bosque Alto y puntos de interés cercanos',
    volcano: 'Volcán de San Salvador',
    coffee: 'Cafetales',
    town: 'Santa Tecla',
    mapNote: 'Mapa ilustrativo, no a escala.',
    from: 'Desde tu puerta',
    unit: 'minutos en auto',
    min: 'min',
    disclaimer: 'Tiempos aproximados fuera de hora pico. Datos de demostración.',
    pois: {
      cafetalito: { name: 'Parque El Cafetalito', kind: 'Parque y senderos' },
      colegios: { name: 'Colegios y universidades', kind: 'Educación' },
      carmen: { name: 'Paseo El Carmen', kind: 'Gastronomía y cultura' },
      salud: { name: 'Hospital y clínicas', kind: 'Salud' },
      merliot: { name: 'Supermercados y plazas', kind: 'Compras diarias' },
      cuscatlan: { name: 'Antiguo Cuscatlán', kind: 'Centros comerciales' },
      ss: { name: 'Centro de San Salvador', kind: 'Ciudad' },
      playa: { name: 'Playas de La Libertad', kind: 'Mar' },
      aeropuerto: { name: 'Aeropuerto Internacional', kind: 'Vuelos' },
    },
    roads: {
      ca1: 'Carretera Panamericana',
      puerto: 'Carretera al Puerto',
      merliot: 'Hacia Antiguo Cuscatlán',
      chiltiupan: 'Calle Chiltiupán',
    },
  },

  finance: {
    eyebrow: 'Financiamiento',
    title: ['Haz los números', 'antes de enamorarte.'],
    lead: (rate: string, minDown: string, ratio: string) =>
      `Tasa referencial de ${rate} anual, prima mínima del ${minDown} y una cuota de hasta el ${ratio} de tu ingreso, como suelen pedir los bancos.`,
    monthly: 'Cuota mensual estimada',
    perMonth: '/ mes',
    parts: { pi: 'Capital e intereses', insurance: 'Seguros', hoa: 'Mantenimiento' },
    loan: 'Préstamo',
    minIncome: 'Ingreso mínimo para esta casa',
    fits: (max: string) => `Con tu ingreso calificas para casas de hasta ${max}.`,
    byDown: (max: string) => `Con esta prima, el banco financiaría hasta ${max}. Sube la prima o elige otro modelo.`,
    byIncome: (max: string) => `Con tu ingreso alcanzarías casas de hasta ${max}. Prueba un plazo más largo o una prima mayor.`,
    fitLabel: 'Modelos según tu ingreso',
    qualifies: 'calificas',
    requires: (income: string) => `requiere ${income}`,
    advisor: 'Hablar con el asesor IA',
    see3d: (name: string) => `Ver ${name} en 3D`,
    model: 'Modelo',
    price: 'Precio de la casa',
    down: (amount: string) => `Prima · ${amount}`,
    term: 'Plazo',
    years: (n: number) => `${n} años`,
    income: 'Ingreso familiar mensual',
    fine: (closing: string) =>
      `Cálculo referencial. No constituye una oferta de crédito; tasa, seguros y aprobación dependen del banco. Gastos de cierre aprox. ${closing}.`,
  },

  process: {
    eyebrow: 'Proceso de compra',
    title: ['De la reserva', 'a las llaves.'],
    steps: [
      { t: 'Reserva', when: 'Día 1', d: 'Eliges tu casa y la separas con $1,000. Si cambias de opinión en los primeros 15 días, te devolvemos el monto completo.' },
      { t: 'Promesa de venta', when: 'Semanas 2 a 4', d: 'Firmamos la promesa ante notario y defines cómo pagar la prima: de contado o en cuotas sin intereses hasta la entrega.' },
      { t: 'Financiamiento', when: 'Meses 2 a 6', d: 'Te acompañamos con bancos aliados: precalificación, avalúo y aprobación del crédito, sin filas ni papeleo repetido.' },
      { t: 'Entrega de llaves', when: 'Diciembre 2027', d: 'Recorremos juntos tu casa terminada, firmas la escritura y recibes las llaves con un año de garantía en acabados.' },
    ],
    worksTitle: 'Avance de obra',
    works: {
      earthworks: 'Terracería y muros',
      utilities: 'Calle, agua y drenajes',
      clubhouse: 'Casa club y piscina',
      homes: 'Casas, fase 1',
    },
    worksNote: 'Datos de demostración, actualizados en noviembre de 2026.',
  },

  contact: {
    kicker: 'Agenda tu visita',
    title: ['Ven a caminar', 'la calle antes', 'de que exista.'],
    lead: 'Te mostramos el terreno, la casa modelo y los acabados reales en la sala de ventas. La visita dura unos 45 minutos y no tiene compromiso.',
    address: 'Carretera al Puerto de La Libertad, Santa Tecla',
    hours: 'Lunes a sábado 9:00 – 17:00 · domingo 10:00 – 15:00',
    name: 'Nombre',
    phone: 'Teléfono',
    email: 'Correo (opcional)',
    modelField: 'Modelo de interés',
    unsure: 'Aún no sé',
    modelOption: (name: string, area: number) => `${name} · ${area} m²`,
    date: 'Fecha preferida',
    slots: 'Horario',
    slot: { morning: 'Mañana', midday: 'Mediodía', afternoon: 'Tarde' },
    submit: 'Solicitar visita',
    fine: 'Demostración: este formulario no envía ni guarda tus datos.',
    errors: {
      name: 'Escribe tu nombre.',
      phone: 'Escribe un teléfono de al menos 8 dígitos.',
      email: 'Revisa el correo.',
      date: 'Elige una fecha a partir de hoy.',
    },
    thanks: (name: string) => `¡Gracias, ${name}!`,
    demoStrong: 'Esto es una demostración:',
    demo: 'tu solicitud no se envió a nadie y no guardamos tus datos. En el sitio real, un asesor te escribiría para confirmar la visita.',
    meanwhile: 'Mientras tanto, el asesor IA puede responder tus dudas sobre modelos, precios y cuotas.',
    advisor: 'Hablar con el asesor IA',
    again: 'Nueva solicitud',
  },

  footer: {
    tag: (location: string, delivery: string) => `Casas en ${location}. Entrega ${delivery.toLowerCase()}.`,
    explore: 'Explorar',
    visit: 'Visítanos',
    visitLines: ['Carretera al Puerto de La Libertad', 'Santa Tecla, El Salvador', 'Lunes a sábado, 9:00 – 17:00'],
    info: 'Información',
    credits: 'Créditos de modelos 3D',
    top: 'Volver arriba ↑',
    legal: (name: string) =>
      `Sitio de demostración. ${name} es un proyecto ficticio: precios, disponibilidad, tiempos y avances son datos de ejemplo. Las maquetas 3D son modelos de referencia.`,
  },

  space: {
    modes: { '3d': 'Maqueta', plan: 'Plano', measure: 'Medir' },
    unitEyebrow: (id: string, status: string) => `Casa ${id} · ${status}`,
    soldOut: 'Agotado',
    from: 'desde',
    available: (n: number) => `${n} disponibles`,
    area: (m2: number) => `${m2} m²`,
    land: (m2: number) => `terreno ${m2} m²`,
    bedrooms: (n: number) => `${n} hab.`,
    baths: (n: number) => `${n} baños`,
    parking: (n: number) => `${n} parqueos`,
    storeys: '2 plantas',
    viewLabel: 'Vista de la casa',
    measureHint: 'Toca dos puntos de la maqueta para medir la distancia real.',
    quote: 'Cotizar con el asesor',
    back: '← Volver a los modelos',
    /** Hoja inferior en teléfonos: mostrar u ocultar la ficha completa. */
    more: 'Ver ficha y cotizar',
    less: 'Ocultar ficha',
  },

  tour: {
    label: 'Recorrido por espacios',
    count: (n: number) => `${n} espacios`,
    both: 'Ambas plantas',
    title: 'Recorre la casa',
    hint: 'Toca un espacio del plano o usa ‹ ›',
    prev: 'Espacio anterior',
    next: 'Espacio siguiente',
    all: 'Ver toda la casa',
    allTitle: 'Toda la casa',
    steps: 'Espacios',
    focus: (name: string) => `Enfocar ${name}`,
  },

  floors: {
    label: 'Plantas de la casa',
    keys: { alta: 'RePág', baja: 'AvPág' },
    /** Rótulo corto de la píldora de plantas en teléfonos. */
    short: 'Planta',
  },

  portal: {
    eyebrow: 'Bosque Alto · Santa Tecla',
    model: (name: string) => `Modelo ${name}`,
    opening: (label: string) => `Abriendo ${label}`,
    entering: (label: string) => `Entrando a ${label}`,
    preparing: 'Preparando la maqueta…',
  },

  loader: { title: 'Preparando las maquetas' },

  notice: {
    close: 'Cerrar aviso',
    loadError: 'No pudimos cargar ese modelo en 3D. Revisa tu conexión e inténtalo de nuevo.',
  },

  advisor: {
    launcher: 'Asesor IA',
    /** Rótulo corto del botón del asesor en el encabezado (teléfonos). */
    short: 'IA',
    eyebrow: 'Bosque Alto',
    title: 'Asesor IA',
    reset: 'Nueva conversación',
    close: 'Cerrar asesor',
    closeTitle: 'Cerrar (Esc)',
    log: 'Conversación con el asesor',
    welcome: { before: 'Encuentra tu ', em: 'casa', after: ' en Bosque Alto.' },
    welcomeLead: 'Cuéntame tu ingreso mensual, tu prima y qué buscas. Te muestro qué casas te alcanzan, cuánto pagarías al mes y puedes recorrer cada modelo en 3D.',
    starters: [
      'Gano $2,500 al mes y tengo $15,000 de prima',
      '¿Qué diferencia hay entre Olivo y Ceiba?',
      'Muéstrame casas Maquilishuat disponibles',
      '¿Qué amenidades tiene Bosque Alto?',
    ],
    you: 'Tú: ',
    thinking: 'Consultando inventario…',
    stopped: 'Respuesta detenida.',
    retry: 'Reintentar',
    inputLabel: 'Escribe tu pregunta',
    placeholder: 'Pregunta por precios, cuotas o disponibilidad…',
    stop: 'Detener respuesta',
    send: 'Enviar mensaje',
    hint: 'Estimaciones referenciales · no constituyen aprobación de crédito',
    errors: {
      unavailable: 'El asesor no está disponible en este momento. Intenta de nuevo en unos minutos.',
      rate_limited: 'Hiciste muchas consultas seguidas. Espera un momento y vuelve a intentarlo.',
      invalid: 'No pudimos procesar ese mensaje. Prueba escribirlo de otra forma o inicia una nueva conversación.',
      network: 'Se perdió la conexión. Revisa tu internet e inténtalo de nuevo.',
    },
    card: {
      title: (id: string, model: string) => `Casa ${id} · Modelo ${model}`,
      meta: (area: number, land: number, bedrooms: number) => `${area} m² construidos · ${land} m² terreno · ${bedrooms} hab`,
      sold: 'Casa vendida',
      view: 'Ver en 3D',
      viewAria: (id: string) => `Ver casa ${id} en 3D`,
      quote: 'Cotizar',
      quoteAria: (id: string) => `Cotizar casa ${id}`,
      quoteMessage: (id: string) => `Quiero una cotización de la casa ${id}.`,
    },
  },

  error: {
    title: 'Algo se cruzó en el portal',
    body: 'Ocurrió un error inesperado. Puedes intentarlo de nuevo; si persiste, recarga la página.',
    retry: 'Reintentar',
  },

  notFound: {
    eyebrow: 'Error 404',
    title: 'Esta página no existe',
    body: 'Puede que el enlace esté mal escrito o que la página se haya movido.',
    back: '← Volver al inicio',
  },

  credits: {
    home: 'Volver a Bosque Alto',
    eyebrow: 'Créditos',
    title: 'Modelos 3D',
    intro:
      'Bosque Alto es un proyecto de portafolio. Los modelos 3D son obra de sus autores y se usan bajo licencia Creative Commons Attribution; fueron optimizados (compresión de geometría y texturas) sin otros cambios de diseño. El inventario, los precios y la marca son ficticios. La calle de la portada es un render hecho en Blender (Cycles) con las mismas maquetas.',
    by: 'por',
    /** Uso de cada modelo de credits.json, por slug. */
    uses: {
      'dollhouse-a': 'Modelo Ceiba (maqueta)',
      'dollhouse-floor': 'Modelo Maquilishuat (maqueta)',
      'apt-open': 'Modelo Olivo (maqueta)',
    },
    renderTitle: 'Render y panorámicas',
    renderIntro: 'Recursos de Poly Haven usados en el render de la calle. Dominio público (CC0).',
    panoramas: {
      homecoming_center_rooftop: 'Vista desde la ventana · día',
      kloofendal_48d_partly_cloudy_puresky: 'Cielo del render · día',
      belfast_sunset_puresky: 'Cielo del render · atardecer',
      kloppenheim_02_puresky: 'Cielo del render · noche',
      island_tree_02: 'Árboles del render',
      tree_small_02: 'Árboles del render',
      shrub_01: 'Plantas del render',
      shrub_02: 'Arbustos del render',
      grass_medium_01: 'Césped 3D del render',
      leafy_grass: 'Textura de pasto',
      asphalt_02: 'Textura de asfalto',
      concrete_floor_02: 'Textura de aceras',
      large_floor_tiles_02: 'Textura de adoquines',
      brown_planks_05: 'Textura de cercas',
    },
    back: '← Volver a la torre',
  },
};

export type Dictionary = typeof es;
/** Nombre (ID) de un espacio de las casas: spaces.ts solo acepta nombres con traducción. */
export type RoomName = keyof Dictionary['data']['rooms'];

export default es;
