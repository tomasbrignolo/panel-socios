import type { FichaSocio } from '../domain/types'

/** Fichas de ejemplo para la versión de prueba. Las reales viven en la base (socios.ficha). */
export const FICHAS_DE_EJEMPLO: Record<string, FichaSocio> = {
  "tomas": {
    "rol": "Comunicación, publicidad y atención digital",
    "resumen": "Es la voz del club hacia afuera: lo que se publica, lo que se paga en pauta y todo el camino de la gente hasta la puerta: consultas, reservas, tickets y listas. También administra este panel.",
    "seOcupa": [
      {
        "titulo": "Comunicación",
        "detalle": "Las piezas de cada fecha (flyers, reels, historias), el calendario de publicaciones, Instagram, la web y la cobertura de cada noche."
      },
      {
        "titulo": "Publicidad",
        "detalle": "La pauta en Meta: qué se promociona, con cuánta plata y con qué resultado por fecha."
      },
      {
        "titulo": "Atención al cliente digital",
        "detalle": "Los mensajes que llegan por Instagram y WhatsApp: consultas de precios, horarios y todo lo que pregunta la gente."
      },
      {
        "titulo": "Reservas",
        "detalle": "Las reservas de mesas y grupos: las toma, las confirma y las deja anotadas para la noche."
      },
      {
        "titulo": "Ticketera",
        "detalle": "Arma cada evento en la ticketera: tickets, precios, links y el envío de tickets a quien compró."
      },
      {
        "titulo": "Listas",
        "detalle": "La app de listas: las listas de cada noche, los anotados y lo que se necesita en la puerta."
      },
      {
        "titulo": "Panel de socios",
        "detalle": "Administra el panel, decide qué mejoras se suman y cierra el acta de cada reunión."
      }
    ],
    "cruces": [
      "Con Toffo: necesita el line, los horarios y los press kits a tiempo para poder publicar.",
      "Con Fabri: necesita lo acordado con cada sponsor para comunicarlo, y le avisa cuánta gente se espera por tickets, listas y reservas para que arme el personal y la barra. Si una consulta es por un cumpleaños o un evento privado, se la pasa a él.",
      "Con Tincho: el presupuesto de pauta de cada fecha."
    ]
  },
  "fabri": {
    "rol": "Proveedores, sponsors y empleados",
    "resumen": "Hace que cada noche funcione puertas adentro: que haya gente trabajando, barra abastecida y marcas acompañando.",
    "seOcupa": [
      {
        "titulo": "Proveedores",
        "detalle": "Pedidos de bebida y de cocina, entregas, envases, precios y condiciones con cada proveedor."
      },
      {
        "titulo": "Sponsors",
        "detalle": "Los acuerdos con las marcas: qué aporta cada una, qué se le da a cambio y en qué estado está cada acuerdo."
      },
      {
        "titulo": "Empleados",
        "detalle": "El personal de cada noche, los horarios, el registro de quién trabajó y cualquier tema con el equipo."
      },
      {
        "titulo": "Eventos privados y cumpleaños",
        "detalle": "Los cumpleaños y los eventos privados: lo que se acuerda con quien festeja y lo que hace falta para esa noche."
      }
    ],
    "cruces": [
      "Con Tincho: le pasa los pedidos y lo que hay que pagarle a cada proveedor y a cada empleado; Tincho define cuándo y con qué se paga.",
      "Con Berni: el armado de técnica cuando una noche lo necesita.",
      "Con Tomás: le pasa lo que hay que comunicar de cada sponsor y recibe de él cuánta gente se espera cada noche y las consultas por cumpleaños y eventos privados."
    ]
  },
  "tincho": {
    "rol": "Contabilidad, finanzas y cuentas bancarias",
    "resumen": "Lleva la plata del club de punta a punta: qué entra, qué sale, qué se debe y con qué se paga. También es quien habla por el club con el dueño del local.",
    "seOcupa": [
      {
        "titulo": "Contabilidad",
        "detalle": "El cierre de cada finde, las planillas, el tablero financiero y el panel de acreedores. Es el contacto con el estudio contable y sigue los vencimientos de impuestos."
      },
      {
        "titulo": "Finanzas",
        "detalle": "La caja y los arqueos, la lista de pagos de cada semana y la prioridad: qué se paga primero y con qué plata. Mira los números de la barra en Fudo."
      },
      {
        "titulo": "Cuentas bancarias",
        "detalle": "Las cuentas del club en los bancos y en Mercado Pago: saldos, transferencias y cheques."
      },
      {
        "titulo": "Dueño del local",
        "detalle": "Las charlas con el dueño del local: el alquiler, el contrato y cualquier cosa que haya que acordar."
      },
      {
        "titulo": "Permisos de cada evento",
        "detalle": "Gestiona el QR municipal de las fechas que lo necesitan."
      }
    ],
    "cruces": [
      "Con Fabri: recibe los pedidos y lo que se le debe a proveedores y empleados, y arma el orden de pago.",
      "Con todos: hay que avisarle de cada gasto nuevo para que entre en la lista de pagos."
    ]
  },
  "berni": {
    "rol": "Mantenimiento y puesta en escena",
    "resumen": "Se ocupa de que el local esté en condiciones y de que cada noche se vea y suene como tiene que ser.",
    "seOcupa": [
      {
        "titulo": "Mantenimiento",
        "detalle": "Los arreglos del local, la obra, las llaves, el seguro y todo lo que tiene que funcionar antes de abrir."
      },
      {
        "titulo": "Puesta en escena",
        "detalle": "El armado de cada noche: sonido, luces, cabina, escenario y ambientación, y el trato con quien provee la técnica."
      }
    ],
    "cruces": [
      "Con Toffo: lo que cada artista necesita en cabina y en escenario.",
      "Con Fabri: los horarios de armado y la gente que hace falta para montar y desmontar.",
      "Con Tincho: el costo de cada arreglo o alquiler de técnica, para que entre en los pagos."
    ]
  },
  "agustin": {
    "rol": "Calendario & Artística",
    "resumen": "Arma el calendario del club: qué pasa cada noche y quién toca.",
    "seOcupa": [
      {
        "titulo": "Agenda de fechas",
        "detalle": "El calendario de cada mes, el formato de cada noche y el line completo con sus horarios."
      },
      {
        "titulo": "Artistas",
        "detalle": "El trato con DJs y bandas: confirmaciones, lo que cada uno necesita y sus press kits."
      },
      {
        "titulo": "Coproducciones",
        "detalle": "Las fechas que se hacen con otras productoras: el contacto con cada una y lo que se acuerda."
      },
      {
        "titulo": "Cabina",
        "detalle": "El criterio técnico de la cabina y de lo que suena."
      }
    ],
    "cruces": [
      "Con Tomás: le entrega line, horarios y press kits con tiempo para que se pueda comunicar.",
      "Con Berni: le avisa qué necesita cada artista para el armado.",
      "Con Tincho: los cachets y cuándo se le paga a cada artista."
    ]
  }
}
