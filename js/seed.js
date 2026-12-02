// Datos iniciales de Kevin (precarga). Todo es editable desde la app.
//
// Categorías en dos niveles:
//   Grupo (categoría)  → lo que ves en el resumen, el presupuesto y los anillos.
//   Detalle (ítem)     → cada cosa concreta, con su tope, su día de pago y si está paga o no.

export const BLOCKS = {
  comp: { id: 'comp', name: 'Lo fijo', short: 'Lo fijo', color: 'var(--ring-violet)', hint: 'Lo que se paga sí o sí: compromisos, mercado, transporte e imprevistos' },
  ahorro: { id: 'ahorro', name: 'Bolsillos', short: 'Bolsillos', color: 'var(--ring-green)', hint: 'Mudanza, Diciembre, Lia y USD' },
  gastos: { id: 'gastos', name: 'Gastos', short: 'Gastos', color: 'var(--ring-orange)', hint: 'Necesarios, con tope' },
  disp: { id: 'disp', name: 'Día a día', short: 'Día a día', color: 'var(--ring-teal)', hint: 'Tu plata sin culpa, por semana' },
};

export const SEED_VERSION = 8; // v8: Hold (por si acaso) y diciembre como lo armó Kevin
export const HOLD_POCKET = () => ({ id: 'p_hold', name: 'Hold', emoji: '🛟', account: 'nu', target: 0, deadline: null, note: 'Por si acaso: solo emergencias de verdad (salud, carro, algo urgente). Crece como fondo de emergencia' });

// v6: simplificación. 4 sobres: Mudanza · Lo fijo · Día a día · Diciembre
export const DIC_GUIDE = [
  { name: 'Regalos (Sharol y los demás)', amount: 700000 },
  { name: 'Medellín', amount: 450000 },
  { name: 'Frías y fiestas', amount: 400000 },
  { name: 'Cumpleaños (28)', amount: 200000 },
];
export const DICIEMBRE_POCKET = () => ({ id: 'p_diciembre', name: 'Diciembre', emoji: '🎄', account: 'nu', target: 0, deadline: '2026-12-31', absorbsPeriod: '2026-12', linkItems: ['regalos', 'eventos', 'viajes', 'salidas'], guide: DIC_GUIDE, note: 'Regalos, Medellín, frías y fiestas y tu cumple. Todo junto: tú decides en qué' });
export const FIXED_GROUPS = ['transporte', 'mercado', 'imprevistos', 'salud', 'casa', 'eventos', 'viajes'];

// v5: ahijada (bolsillo que se acumula, $100.000/mes desde enero), "Gasolina y transporte" y bolsillos de diciembre
export const GAS_ITEM = () => ({ id: 'gasolina', name: 'Gasolina y transporte', emoji: '⛽', keywords: ['gasolina', 'tanqueo', 'tanquear', 'tanquee', 'tanqueé', 'tanquie', 'tankie', 'tankee', 'gasolinera', 'terpel', 'primax', 'combustible', 'echar gasolina', 'uber', 'didi', 'taxi', 'indriver', 'indrive', 'cabify', 'carrera', 'transporte', 'bus', 'transmetro', 'buseta', 'colectivo'], cap: 220000, account: 'nu' });
export const AHIJADA_ITEM = () => ({ id: 'ahijada', name: 'Lia', emoji: '👧', keywords: ['lia', 'ahijada', 'mi ahijada', 'la niña', 'padrino'] });
export const DIC_POCKETS = () => [
  { id: 'p_ahijada', name: 'Lia', emoji: '👧', account: 'nu', target: 0, deadline: null, monthly: 100000, startPeriod: '2027-01', linkItem: 'ahijada', note: 'Su plata: planes, detalles o lo que necesite. Lo que no se gaste se acumula pa\' ella' },
  { id: 'p_frias', name: 'Frías y fiestas', emoji: '🍻', account: 'nu', target: 500000, deadline: '2026-12-31', note: 'Salidas, trago, el 24 y el 31' },
  { id: 'p_cumple', name: 'Cumpleaños', emoji: '🎂', account: 'nu', target: 300000, deadline: '2026-12-28', note: 'Tu cumple: llega con plata y sin contar pesos' },
];

// Pago puntual de diciembre 2026 (aparece solo en ese mes)
export const ANDREA_DIC = () => ({ id: 'r_andrea_2026_12', name: 'Andrea', amount: 144000, account: 'nu', category: 'creditos', item: null, day: null, active: true, once: '2026-12', note: 'Solo este mes' });

// v3: NU es la cuenta principal (exenta de 4x1000). Nequi: pateos, iCloud, HBO y un colchón fijo.
export const NEQUI_ITEMS = ['r_pateos', 'r_icloud', 'r_hbo'];

const it = (id, name, emoji, keywords, extra = {}) => ({ id, name, emoji, keywords, ...extra });
const cat = (id, name, block, emoji, items, extra = {}) => ({ id, name, block, emoji, items, keywords: [], ...extra });

export function seedCategories() {
  return [
    // ---------- Compromisos ----------
    cat('suscripciones', 'Suscripciones', 'comp', '📺', [
      it('spotify', 'Spotify', '🎧', ['spotify']),
      it('icloud', 'iCloud', '☁️', ['icloud', 'icloud+', 'almacenamiento apple']),
      it('hbo', 'HBO', '🎬', ['hbo', 'max', 'hbo max']),
      it('claude', 'Claude', '✳️', ['claude', 'anthropic']),
      it('otra_sub', 'Otra suscripción', '📲', ['netflix', 'youtube', 'disney', 'prime', 'suscripcion', 'suscripción', 'membresia', 'membresía', 'chatgpt', 'apple music']),
    ]),
    cat('cuidado', 'Cuidado personal', 'comp', '💈', [
      it('motiladas', 'Motiladas', '💇🏽‍♂️', ['motilada', 'motiladas', 'motilar', 'motile', 'motilé', 'peluqueria', 'peluquería', 'barberia', 'barbería', 'barbero', 'corte', 'cerquillo']),
      it('unas', 'Uñas', '💅🏽', ['uñas', 'manicure', 'pedicure', 'manicurista']),
      it('gym', 'Gimnasio', '🏋️', ['gym', 'gimnasio', 'gimnacio', 'mensualidad gym']),
      it('aseo_personal', 'Aseo personal', '🧴', ['desodorante', 'shampoo', 'champu', 'champú', 'crema', 'perfume', 'colonia', 'cuchilla', 'afeitar', 'jabon de baño', 'cepillo', 'crema dental']),
    ]),
    cat('hogar', 'Hogar y servicios', 'comp', '🏠', [
      it('internet', 'Internet', '🌐', ['internet', 'wifi', 'fibra', 'movistar', 'movistar hogar', 'claro hogar', 'tigo']),
      it('gas', 'Gas', '🔥', ['gas', 'gases', 'recibo del gas']),
      it('celular', 'Celular', '📱', ['celular', 'plan del cel', 'plan', 'datos', 'recarga', 'minutos']),
      it('servicios', 'Luz y agua', '💡', ['luz', 'agua', 'energia', 'energía', 'air-e', 'aire', 'triple a', 'acueducto', 'servicios', 'recibo']),
    ]),
    cat('familia', 'Familia', 'comp', '💛', [
      it('mama', 'Mamá', '💛', ['mamá', 'mama', 'vieja', 'cucha', 'madre', 'jefa']),
      AHIJADA_ITEM(),
      it('familia_otro', 'Otros familiares', '👨‍👩‍👧', ['sobrina', 'sobrinas', 'hermano', 'hermana', 'papá', 'papa', 'abuela', 'tia', 'tía', 'primo', 'prima']),
    ]),
    cat('seguridad', 'Seguridad social', 'comp', '🧓', [
      it('pension', 'Pensión', '🧓', ['pension', 'pensión', 'pila', 'aportes', 'seguridad social', 'planilla']),
    ]),
    cat('creditos', 'Créditos', 'comp', '🏦', [
      it('credito', 'Cuota de crédito', '🏦', ['credito', 'crédito', 'cuota', 'prestamo', 'préstamo', 'tarjeta de credito', 'abono']),
    ]),

    // ---------- Gastos (necesarios, con tope) ----------
    cat('transporte', 'Transporte', 'comp', '🚗', [
      GAS_ITEM(),
      it('pateos', 'Pateos', '🛵', ['pateo', 'pateos', 'mototaxi', 'moto']),
      it('carro', 'Peajes, parqueo y taller', '🅿️', ['peaje', 'parqueadero', 'parqueo', 'taller', 'mecanico', 'mecánico', 'llanta', 'aceite', 'soat', 'tecnomecanica', 'tecnomecánica', 'revision']),
    ]),
    cat('mercado', 'Mercado', 'comp', '🛒', [
      it('mercado', 'Mercado', '🛒', ['mercado', 'huevos', 'leche', 'olimpica', 'olímpica', 'exito', 'éxito', 'd1', 'ara', 'supermercado', 'pan', 'arroz', 'carne', 'pollo crudo', 'verduras', 'fruta', 'frutas', 'isimo', 'jumbo'], { cap: 70000, account: 'nu' }),
    ]),
    cat('imprevistos', 'Imprevistos', 'comp', '⚠️', [
      it('imprevisto', 'Imprevistos', '⚠️', ['imprevisto', 'imprevistos', 'urgencia', 'emergencia', 'arreglo', 'daño', 'se daño', 'se dañó', 'multa', 'comparendo'], { cap: 150000, account: 'nu' }),
    ]),
    cat('salud', 'Salud', 'comp', '💊', [
      it('salud', 'Droguería y médico', '💊', ['drogueria', 'droguería', 'farmacia', 'medicina', 'medicamento', 'medico', 'médico', 'cita', 'pastillas', 'odontologo', 'odontólogo', 'examen', 'laboratorio']),
    ]),
    cat('casa', 'Cosas de la casa', 'comp', '🧹', [
      it('casa', 'Aseo y cosas de la casa', '🧹', ['aseo', 'detergente', 'jabon', 'jabón', 'mueble', 'escoba', 'trapero', 'bombillo', 'ferreteria', 'ferretería', 'papel higienico', 'papel higiénico']),
    ]),
    cat('eventos', 'Eventos y regalos', 'comp', '🎁', [
      it('eventos', 'Eventos', '🎟️', ['evento', 'boleta', 'boletas', 'concierto', 'salsa', 'viva la salsa', 'entrada', 'festival', 'carnaval', 'halloween']),
      it('regalos', 'Regalos', '🎁', ['regalo', 'regalos', 'navidad', 'cumpleaños', 'cumple', 'detalle', 'aniversario', 'amor y amistad']),
    ]),
    cat('viajes', 'Viajes', 'comp', '✈️', [
      it('viajes', 'Viajes', '✈️', ['viaje', 'medellin', 'medellín', 'tiquete', 'tiquetes', 'hotel', 'airbnb', 'vuelo', 'hospedaje']),
    ]),

    // ---------- Disponible (gustos sin culpa) ----------
    cat('comida', 'Comida y antojos', 'disp', '🍔', [
      it('comida', 'Comida afuera', '🍔', ['almuerzo', 'almuerzé', 'almorce', 'almorcé', 'almorze', 'desayuno', 'desayune', 'desayuné', 'cena', 'cene', 'cené', 'comida', 'restaurante', 'corrientazo', 'hamburguesa', 'pizza', 'perro', 'perro caliente', 'empanada', 'arepa', 'salchipapa', 'asado', 'pollo', 'sushi', 'fritos', 'chuzo', 'shawarma', 'comi', 'comí', 'comer']),
      it('domicilios', 'Domicilios', '📦', ['domicilio', 'domicilios', 'rappi', 'ifood', 'pedido', 'pedi', 'pedí']),
      it('antojos', 'Antojos', '🍫', ['antojo', 'antojos', 'dulce', 'helado', 'cafe', 'café', 'snack', 'mecato', 'galletas', 'gaseosa', 'jugo', 'tienda', 'raspao', 'chicle', 'paleta']),
    ]),
    cat('salidas', 'Salidas y ocio', 'disp', '🍻', [
      it('salidas', 'Salidas', '🍻', ['frias', 'frías', 'fria', 'cerveza', 'cervezas', 'birra', 'rumba', 'bar', 'discoteca', 'salida', 'sali', 'salí', 'trago', 'tragos', 'polas', 'pola', 'guaro', 'ron', 'whisky', 'plan', 'parche', 'farra', 'estanco']),
      it('ocio', 'Ocio', '🎮', ['cine', 'pelicula', 'película', 'juego', 'videojuego', 'ocio', 'play', 'bolos', 'billar', 'karaoke']),
    ]),
    cat('compras', 'Compras y ropa', 'disp', '🛍️', [
      it('ropa', 'Ropa', '👕', ['ropa', 'camisa', 'camiseta', 'zapatos', 'tenis', 'pantalon', 'pantalón', 'shein', 'gorra', 'short', 'jean', 'medias', 'boxer', 'bermuda']),
      it('compras', 'Compras', '🛍️', ['amazon', 'compra', 'compré', 'temu', 'mercadolibre', 'mercado libre', 'aliexpress', 'gadget', 'audifonos', 'audífonos', 'cargador', 'accesorio']),
    ]),

    // ---------- Ingresos ----------
    cat('sueldo', 'Sueldo', 'ingreso', '💼', [it('sueldo', 'Sueldo', '💼', ['sueldo', 'salario', 'pago', 'deel', 'yaca', 'pagaron', 'nomina', 'nómina'])]),
    cat('reembolso', 'Reembolso', 'ingreso', '↩️', [it('reembolso', 'Reembolso', '↩️', ['reembolso', 'devolucion', 'devolución', 'reintegro', 'devolvieron'])]),
    cat('otros_ing', 'Otros ingresos', 'ingreso', '✨', [it('otros_ing', 'Otros ingresos', '✨', ['regalaron', 'gane', 'gané', 'venta', 'vendi', 'vendí', 'extra', 'freelance', 'trabajito'])]),
  ];
}

export function seedRecurring() {
  return [
    { id: 'r_pension', name: 'Pensión', amount: 280000, account: 'nu', category: 'seguridad', item: 'pension', day: null, active: false, note: 'En pausa por ahora' },
    { id: 'r_pateos', name: 'Pateos', amount: 104000, account: 'nequi', category: 'transporte', item: 'pateos', day: null, active: true, note: '~2 por semana × $12.000' },
    { id: 'r_internet', name: 'Internet (Movistar hogar)', amount: 155000, account: 'nu', category: 'hogar', item: 'internet', day: 20, active: true, note: 'Lo cubre el bono' },
    { id: 'r_celular', name: 'Celular', amount: 50000, account: 'nu', category: 'hogar', item: 'celular', day: 25, active: true, note: 'Ciclo de 30 días' },
    { id: 'r_gas', name: 'Gas', amount: 85000, account: 'nu', category: 'hogar', item: 'gas', day: 12, active: true },
    { id: 'r_mama', name: 'Mamá', amount: 600000, account: 'nu', category: 'familia', item: 'mama', day: null, active: true },
    { id: 'r_spotify', name: 'Spotify', amount: 25000, account: 'nu', category: 'suscripciones', item: 'spotify', day: 30, active: true },
    { id: 'r_icloud', name: 'iCloud', amount: 13000, account: 'nequi', category: 'suscripciones', item: 'icloud', day: null, active: true },
    { id: 'r_hbo', name: 'HBO', amount: 11000, account: 'nequi', category: 'suscripciones', item: 'hbo', day: 7, active: true },
    { id: 'r_claude', name: 'Claude', amount: 66000, account: 'nu', category: 'suscripciones', item: 'claude', day: 10, active: true },
    { id: 'r_gym', name: 'Gimnasio', amount: 80000, account: 'nu', category: 'cuidado', item: 'gym', day: null, active: true },
    { id: 'r_motiladas', name: 'Motiladas', amount: 50000, account: 'nu', category: 'cuidado', item: 'motiladas', day: null, active: true, note: '2 al mes × $25.000' },
    { id: 'r_unas', name: 'Uñas', amount: 35000, account: 'nu', category: 'cuidado', item: 'unas', day: null, active: true },
    ANDREA_DIC(),
  ];
}

export function seedState() {
  return {
    version: SEED_VERSION,
    createdAt: new Date().toISOString(),
    onboarded: false,
    settings: {
      name: 'Kevin',
      pin: null, // { salt, hash }
      lastBackup: null,
      disponible: 400000,
      disponibleAccount: 'nu', // dónde vive el Disponible
      nequiTarget: 250000, // colchón que Nequi debe tener siempre
      fallbackRate: 3067, // COP por USD, se actualiza con cada pago
      monthlyUSD: 1630,
      deelFeeUSD: 22.56, // comisión fija de Deel al pasar 1.630 USD (~1,4 %)
      lastSeenPeriod: null,
      nequiGMF: true, // ¿Nequi te cobra 4x1000?
      dismissed: {},
    },
    accounts: [
      { id: 'nu', name: 'NU', currency: 'COP', role: 'Principal: sueldo, pagos por llave, Disponible y bolsillos (exenta de 4x1000)', color: '#8668ff', initial: 0, order: 1 },
      { id: 'nequi', name: 'Nequi', currency: 'COP', role: 'Colchón para retirar efectivo, pateos, iCloud y HBO', color: '#00a1b3', initial: 0, order: 2 },
      { id: 'bancolombia', name: 'Bancolombia', currency: 'COP', role: 'Respaldo: casi no se toca (ya cobra 4x1000)', color: '#ed6300', initial: 0, order: 3 },
      { id: 'arq', name: 'ARQ', currency: 'USD', role: 'Ahorro en dólares', color: '#03aa49', initial: 0, order: 4 },
    ],
    categories: seedCategories(),
    recurring: seedRecurring(),
    // Bolsillos virtuales (viven dentro de una cuenta real)
    pockets: [
      { id: 'p_mudanza', name: 'Mudanza', emoji: '📦', account: 'nu', target: 0, deadline: '2027-01-15', main: true, note: 'Itagüí o Envigado · por ahora también es tu emergencia' },
      ...DIC_POCKETS().filter((x) => x.id === 'p_ahijada'),
      DICIEMBRE_POCKET(),
      HOLD_POCKET(),
    ],
    // Plantilla del reparto del día de pago (montos sugeridos)
    planTemplate: {
      arqUSD: 0,
      pockets: { p_mudanza: 1000000, p_hold: 500000 },
    },
    plans: {}, // por periodo
    transactions: [],
    debts: [],
    learned: {}, // palabra → "categoria/item" aprendido
    chat: [],
    chatPending: null, // borrador esperando un dato (monto, categoría…)
  };
}

// Migración de la versión 1 (categorías planas) a la 2 (grupos con detalle)
export const V1_MAP = {
  pension: ['seguridad', 'pension'], pateos: ['transporte', 'pateos'], internet: ['hogar', 'internet'], celular: ['hogar', 'celular'],
  gas: ['hogar', 'gas'], servicios: ['hogar', 'servicios'], mama: ['familia', 'mama'], subs: ['suscripciones', 'otra_sub'],
  gym: ['cuidado', 'gym'], cuidado: ['cuidado', 'motiladas'], credito: ['creditos', 'credito'], gasolina: ['transporte', 'gasolina'],
  lavada: ['transporte', 'lavada'], mercado: ['mercado', 'mercado'], imprevistos: ['imprevistos', 'imprevisto'], transporte: ['transporte', 'taxi'],
  salud: ['salud', 'salud'], hogar: ['casa', 'casa'], eventos: ['eventos', 'eventos'], regalos: ['eventos', 'regalos'], viajes: ['viajes', 'viajes'],
  comida: ['comida', 'comida'], domicilios: ['comida', 'domicilios'], salidas: ['salidas', 'salidas'], ropa: ['compras', 'ropa'],
  antojos: ['comida', 'antojos'], ocio: ['salidas', 'ocio'], compras: ['compras', 'compras'], sueldo: ['sueldo', 'sueldo'],
  reembolso: ['reembolso', 'reembolso'], otros_ing: ['otros_ing', 'otros_ing'],
};
