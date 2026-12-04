import type { Catalogue } from "./keys";

/**
 * Spanish catalogue. These are drafts for human review (see review.ts): every key is marked unreviewed until a
 * reviewer's role is recorded. Neutral Spanish for readers in the United States. Same keys and placeholders as en.ts.
 */
export const es: Catalogue = {
  // Fixed text (plain-language.md)
  "empty.none": "No se encontraron registros, y esto no prueba que no haya problemas.",
  "ai.label": "Resumen de IA. Revise los registros de abajo.",
  "footer.disclaimer": "Estos son los registros de la ciudad. No son un veredicto, y esto no es asesoría legal.",
  "fresh.snapshot": "Copia guardada del {date}",

  // Status
  "status.open": "Abierto",
  "status.closed": "Cerrado",
  "status.other": "Otro estado",
  "count.open": { one: "{count} abierto", many: "{count} abiertos", other: "{count} abiertos" },
  "count.closed": { one: "{count} cerrado", many: "{count} cerrados", other: "{count} cerrados" },
  "count.other": { one: "{count} con otro estado", many: "{count} con otro estado", other: "{count} con otro estado" },

  // Severity
  "severity.high": "Alta",
  "severity.medium": "Media",
  "severity.low": "Baja",
  "severity.info": "Información",
  "severity.unknown": "Sin clasificar",
  "severity.cityLabel": "Etiqueta de la ciudad: {label}",
  "severity.cityLabels": "Etiquetas de la ciudad: {labels}",
  "severity.hidden": "Gravedad:",
  "breakdown.heading": "Por gravedad",

  // Records
  "record.cityWrote": "La ciudad escribió:",
  "record.standardWording": "El texto estándar de la ciudad para este tipo de registro:",
  "record.seeOfficial": "Ver el registro oficial",
  "record.officialSuffix": ", en el sitio web de la ciudad",
  // "Infracción" is the usual Spanish term for a violation record. A human reviewer confirms it (review.ts).
  "record.kind.violation": "Infracción",
  "record.kind.complaint": "Queja",
  "record.kind.inspection": "Inspección",
  "record.kind.service-request": "Solicitud de servicio",
  "record.kind.permit": "Permiso",
  "record.kindPlural.violation": "Infracciones",
  "record.kindPlural.complaint": "Quejas",
  "record.kindPlural.inspection": "Inspecciones",
  "record.kindPlural.service-request": "Solicitudes de servicio",
  "record.kindPlural.permit": "Permisos",
  "detail.reported": "Informado",
  "detail.closed": "Cerrado",
  "detail.severity": "Gravedad",
  "detail.kind": "Tipo de registro",
  "detail.category": "Categoría",
  "detail.result": "Resultado",
  "detail.grade": "Calificación",
  "detail.score": "Puntaje",
  "detail.dataset": "Conjunto de datos",
  "detail.loaded": "Cargado",
  "latest.heading": "Última inspección",
  "latest.resultLabel": "Resultado tal como lo publicó la ciudad:",
  "latest.grade": "Calificación: {grade}",
  "summary.mostRecent": "Registro más reciente:",
  "history.records": { one: "{count} registro", many: "{count} registros", other: "{count} registros" },

  // Freshness and notices
  "fresh.loaded": "Cargado {time}",
  "fresh.loadedStale": "Cargado {time}. Puede estar desactualizado.",
  "fresh.exact": "Cargado {dateTime}",
  "notice.stale.title": "Estos datos pueden estar desactualizados.",
  "notice.stale.body": "La ciudad los actualizó por última vez {sourceTime}. Nosotros los cargamos {loadedTime}.",
  "notice.snapshot.title": "El servicio de datos de la ciudad no respondió.",
  "notice.snapshot.body": "Esto muestra una copia guardada. Copia guardada del {date}.",
  "notice.offline.title": "No tiene conexión.",
  "notice.offline.body": "Esto muestra lo que se cargó antes. Puede que falten algunas partes.",
  "notice.incomplete.title": "No se pudieron leer algunas fuentes.",
  "notice.incomplete.body": "No se leyeron: {datasets}. Los totales de esta página no los incluyen.",

  // Search
  "search.loading.building": "Buscando direcciones.",
  "search.loading.business": "Buscando lugares.",
  "search.noMatch.building": "Ninguna dirección coincide con lo que escribió. Revise la ortografía, o escriba el número de la casa y la calle.",
  "search.noMatch.business": "Ningún negocio ni dirección coincide con lo que escribió.",
  "search.unavailable": "Las sugerencias no están disponibles en este momento. Aún puede revisar la dirección.",
  "search.count": { one: "{count} sugerencia", many: "{count} sugerencias", other: "{count} sugerencias" },
  "search.city": "Ciudad",

  // Filters
  "filters.status": "Estado",
  "filters.kind": "Tipo",
  "filters.severity": "Gravedad",
  "filters.all": "Todos ({count})",
  "filters.option": "{word} ({count})",
  "filters.showing": "Mostrando {shown} de {total} registros",
  "filters.none": "Ningún registro de este lugar coincide con estos filtros.",
  "filters.clear": "Borrar filtros",

  // Chart and outline
  "chart.scroll": "Informes por año. Desplácese hacia los lados para ver todos los años.",
  "chart.year": "Año",
  "chart.count": "Informes",
  "outline.none": "Dibujo del edificio sin registros abiertos marcados",
  "outline.one": "Dibujo del edificio con 1 registro abierto marcado",
  "outline.some": "Dibujo del edificio con {count} registros abiertos marcados",
  "outline.more": "Dibujo del edificio con {shown} de {count} registros abiertos marcados",

  // AI panel
  "ai.seeRecords": { one: "Ver {count} registro", many: "Ver {count} registros", other: "Ver {count} registros" },
  "ai.machineTranslated": "Traducción automática",
  "ai.loading": "Escribiendo un resumen a partir de los registros.",
  "ai.rejected.title": "No se muestra el resumen de IA",
  "ai.rejected.body":
    "Se escribió un resumen de IA, pero no pasó nuestras revisiones, así que no se muestra. Los registros de esta página vienen de la ciudad.",
  "ai.unavailable": "El resumen de IA no está disponible en este momento.",

  // Empty, error and loading
  "empty.searched": "Buscamos en estos registros de la ciudad:",
  "empty.datasetLoaded": "{dataset}, cargado {time}",
  "empty.incomplete.title": "No se pudieron leer algunos registros de la ciudad.",
  "empty.incomplete.body": "No diremos que no hay registros hasta que se hayan leído todas las fuentes.",
  "empty.datasetRead": "{dataset}: leído, cargado {time}",
  "empty.datasetFailed": "{dataset}: no se pudo leer",
  "empty.datasetReadNoTime": "{dataset}: leído",
  "empty.retry": "Intentar de nuevo",
  "error.title": "No se pudo cargar.",
  "error.body": "Intente de nuevo. Si sigue pasando, intente más tarde.",
  "error.retry": "Intentar de nuevo",
  "loading.message": "Cargando los registros.",

  // Map
  "map.label": "Mapa de los lugares de la lista de abajo",
  "map.unavailable": "No se pudo mostrar el mapa. La lista de abajo tiene todos los lugares.",
  "map.noPlaces": "No se encontraron lugares aquí. Pruebe con un área más grande u otra búsqueda.",
  "map.noPosition": "Algunos lugares no tienen posición en el mapa. Están en la lista.",
  "map.showOnMap": "Mostrar en el mapa",
  "map.seeReport": "Ver el informe",
  "map.selected": "Seleccionado",
  "map.distance": "{distance} mi",

  // Comparison
  "comparison.heading": "Comparación con edificios parecidos",
  "comparison.summary":
    "La ciudad tiene {place} registros de infracciones por apartamento para este edificio. En los edificios de {city} con {band} apartamentos, la cifra típica es {typical}.",
  "comparison.bandRange": "{min} a {max}",
  "comparison.bandOpen": "{min} o más",
  "comparison.thisBuilding": "Este edificio",
  "comparison.typical": "Edificio típico de este tamaño",
  "comparison.method": "Cómo se calcula esto",

  // Print
  "print.printed": "Impreso el {date}",
  "print.loaded": "Datos cargados {time}",
  "print.sources": "Fuentes",

  // Glossary
  "glossary.trigger": "Qué significa esto",
  "glossary.close": "Cerrar",

  // Theme, language and footer
  "theme.label": "Tema",
  "theme.device": "Dispositivo",
  "theme.light": "Claro",
  "theme.dark": "Oscuro",
  "language.es": "Español",
  "language.en": "English",
  "language.switchToEs": "Cambiar el idioma a español",
  "language.switchToEn": "Cambiar el idioma a inglés",
  "footer.cityDisclaimer": "La ciudad escribió: {disclaimer}",
  "footer.cityTerms": "Términos de uso de {city}",
  // Screens (kit-ui C40). Drafts for review, like every key here.
  "screen.skip": "Saltar al contenido principal",
  "screen.back": "Volver a la búsqueda",
  "screen.share": "Compartir este informe",
  "screen.methodLink": "Cómo funciona y de dónde vienen los datos",
  "screen.dataset.violation": "Registros de infracciones de {city}",
  "screen.dataset.complaint": "Registros de quejas de {city}",
  "screen.dataset.inspection": "Registros de inspecciones de {city}",
  "screen.dataset.service-request": "Registros de solicitudes de servicio de {city}",
  "screen.dataset.permit": "Registros de permisos de {city}",
  "screen.results.noMatch": "Ningún lugar coincide con lo que escribió.",
  "screen.results.partial": "No se pudo buscar por completo en estas fuentes: {datasets}. Puede faltar algún lugar en esta lista.",
  "screen.results.seeReport": "Ver el informe",
  "screen.report.shown": "Se muestra el informe.",
  "screen.report.seeSources": "Ver las fuentes",
  "screen.notFound.title": "Este enlace no lleva a un lugar que podamos mostrar.",
  "screen.notFound.body": "Puede estar incompleto o desactualizado. Puede buscar el lugar otra vez.",
  "screen.notFound.action": "Ir al inicio",
  "screen.sources.heading": "De dónde viene esto",
  "screen.sources.live": "Leído de la ciudad hace un momento",
  "screen.sources.snapshot": "Copia guardada del {date}",
  "screen.sources.none": "No se pudo leer",
  "screen.sources.loaded": "Cargado {time}",
  "screen.sources.cityPage": "Ver la página de la ciudad",
  "screen.focused.showing": {
    one: "Se muestra {count} registro en el que se basa esto.",
    many: "Se muestran los {count} registros en los que se basa esto.",
    other: "Se muestran los {count} registros en los que se basa esto.",
  },
  "screen.focused.showAll": "Mostrar todos los registros",
  "screen.method.loading.heading": "Cómo se cargan los datos",
  "screen.method.loading.live": "La aplicación lee cada registro del sitio web de datos públicos de la ciudad cuando usted abre una página.",
  "screen.method.loading.snapshot": "Si el sitio web de la ciudad no responde en 15 segundos, la aplicación lo intenta una vez más. Si sigue sin responder, la aplicación muestra una copia guardada y la fecha en que se guardó.",
  "screen.method.loading.incomplete": "Si no se puede leer una fuente, el informe se marca como incompleto. Un informe incompleto nunca dice que no se encontró nada.",
  "screen.method.loading.stale": "Cada fuente de abajo indica cuántos días pueden pasar antes de que sus datos se consideren desactualizados.",
  "screen.method.severity.heading": "Qué significa la gravedad",
  "screen.method.sources.heading": "Fuentes",
  "screen.method.comparison.heading": "Cómo funciona la comparación",
  "screen.method.terms.heading": "Términos de uso",
};
