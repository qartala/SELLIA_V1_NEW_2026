import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const Database = require('better-sqlite3');
const path = require('path');

const DB_PATH = process.env.DB_PATH || '/app/data/sellia.db';
const db = new Database(DB_PATH);

const NEW_KB = `DESCRIPCIÓN DEL NEGOCIO:
Hakuna Matata es un centro de entretención y experiencia donde los niños pueden venir a divertirse y aprender sobre distintos animales. Una actividad distinta a los cumpleaños convencionales y paseos de curso. Van a poder conocer a nuestras vacas, cabritas, ovejas, llamas y mucho más. Camas elásticas, piscina con jacuzzi, cancha de fútbol y quincho con parrilla. Hakuna Matata es una nueva experiencia en cumpleaños. Horarios desde las 11:00 a las 17:00 horas. Horario extendido: valor hora adicional de $5.000 por persona por hora. Para agendas, escribirnos a hola@granjahakuna.cl o llenando el formulario de contacto. También puedes llamarnos a los números de teléfono disponibles. +56 9 6254 1566, +56 2 2880 2936, hola@granjahakuna.cl. Santa Esther Parcela 43, Colina. Condominio Los Parrales.

SERVICIOS Y PRECIOS:
Actividades e instalaciones incluidas en el valor:
* 2 camas elásticas
* Canchas de fútbol y vóley
* Piscina con jacuzzi
* Alimentación de animales (zanahorias y lechugas para las gallinas)
* Quincho con mesón y parrilla
* Camarines, baños y duchas
* Parlante para música
* Monitor experto incluido durante toda la jornada

Dirección en Waze: https://waze.com/ul/h66jep1mun

PRECIOS:
- FIN DE SEMANA: $500.000 para máximo 60 personas
- ENTRE SEMANA (promoción 20%): $400.000 para máximo 40 personas
- Persona adicional (niño o adulto): $12.000 por persona
- Menores de 2 años: sin costo
- Aseo: $25.000 adicionales
- Horario extendido (más de las 17:00): $5.000 por persona por hora adicional

INSTALACIONES Y CARACTERÍSTICAS:
- 2 camas elásticas (incluidas)
- Cancha de fútbol y cancha de vóley (incluidas)
- Piscina con jacuzzi integrado (incluida)
- Quincho con mesón y parrilla (incluido)
- Camarines, baños y duchas para todos los asistentes (incluidos)
- Parlante para poner música (incluido)
- Monitor experto durante toda la jornada (incluido)
- Animales de granja para interacción: vacas, cabritas, ovejas, llamas, gallinas
- Alimento para los animales incluido: zanahorias y lechugas

MÉTODOS DE PAGO:
Se debe pagar para realizar una reserva, esta es la cuenta:
CUENTA HAKUNA MATATA:
HASHTAG GROUP SPA
RUT: 77.842.752.4
BANCO SANTANDER
CUENTA CORRIENTE: 92774562

PREGUNTAS FRECUENTES:
P: ¿Cuál es el horario de atención?
R: Desde las 11:00 a las 17:00 horas. Si se necesita más tiempo, el horario extendido tiene un costo de $5.000 por persona por hora adicional.

P: ¿Cuánto cuesta un cumpleaños o paseo?
R: Fin de semana: $500.000 para máximo 60 personas. Entre semana (20% de descuento): $400.000 para máximo 40 personas. Personas adicionales: $12.000 por persona. Menores de 2 años no pagan. Aseo: $25.000.

P: ¿Cuántas personas caben como máximo?
R: Máximo 60 personas en fin de semana. Máximo 40 personas en día de semana.

P: ¿Qué incluye el servicio?
R: Todo incluido: 2 camas elásticas, canchas de fútbol y vóley, piscina con jacuzzi, alimentación de animales, quincho con mesón y parrilla, camarines con baños y duchas, parlante para música y monitor experto.

P: ¿Tienen baños y duchas?
R: Sí, contamos con camarines completos con baños y duchas para todos los asistentes.

P: ¿Puedo llevar comida propia?
R: Sí, puedes llevar comida y torta. Contamos con quincho y parrilla para tu uso libre. El aseo tiene un costo de $25.000.

P: ¿Pueden poner música?
R: Sí, contamos con parlante para música incluido en el valor.

P: ¿Los niños pueden alimentar los animales?
R: Sí, incluimos alimento para los animales: zanahorias y lechugas para las gallinas. Es una de las actividades favoritas de los niños.

P: ¿Qué animales tienen?
R: Tenemos vacas, cabritas, ovejas, llamas y gallinas. Los visitantes pueden interactuar y alimentarlos directamente.

P: ¿Tienen piscina?
R: Sí, piscina con jacuzzi integrado, incluida en el valor.

P: ¿La piscina está fría?
R: La piscina se usa principalmente en primavera y verano. Para más detalles sobre la temperatura en la fecha que quieres venir, te conectamos con el equipo.

P: ¿Tienen cancha de fútbol?
R: Sí, cancha de fútbol y cancha de vóley, ambas incluidas.

P: ¿Tienen camas elásticas?
R: Sí, contamos con 2 camas elásticas incluidas en el valor.

P: ¿Hay descuento entre semana?
R: Sí, 20% de descuento los días de semana: $400.000 para un máximo de 40 personas.

P: ¿Los menores de 2 años pagan?
R: No, los menores de 2 años no pagan.

P: ¿Cuánto vale una persona adicional?
R: $12.000 por persona adicional, ya sea niño o adulto.

P: ¿Se puede quedar hasta más tarde de las 17:00?
R: Sí, con horario extendido a $5.000 por persona por hora adicional.

P: ¿Hay monitor?
R: Sí, contamos con un monitor experto que acompaña durante toda la jornada, incluido en el valor.

P: ¿Cómo reservo?
R: Para reservar, escríbenos a hola@granjahakuna.cl o llámanos al +56 9 6254 1566 / +56 2 2880 2936.

P: ¿Dónde están ubicados?
R: Santa Esther Parcela 43, Colina, Condominio Los Parrales. Waze: https://waze.com/ul/h66jep1mun

P: ¿Cuánto tiempo demora desde Santiago?
R: Estamos en Colina, a aproximadamente 30-40 minutos de Santiago. Puedes llegar fácilmente en auto usando Waze: https://waze.com/ul/h66jep1mun

P: ¿Cuánto hay que pagar para reservar?
R: Para confirmar la reserva se debe realizar el pago por transferencia a la cuenta de Hakuna Matata (Banco Santander, Cuenta Corriente: 92774562, RUT: 77.842.752.4 – Hashtag Group SpA).

P: ¿Solo aceptan una reserva por día?
R: Sí, solo aceptamos una reserva por día, así toda la granja es exclusiva para tu grupo.

P: ¿El quincho tiene parrilla?
R: Sí, el quincho incluye mesón y parrilla para uso libre.

P: ¿Tiene techado el quincho?
R: Sí, el quincho tiene techo para protección del sol y la lluvia.

P: ¿Cuánto vale el aseo?
R: El aseo tiene un costo de $25.000 adicionales.

P: ¿Para qué sirve el monitor?
R: El monitor es un guía experto que acompaña a los niños durante toda la jornada, organiza las actividades y supervisa la interacción con los animales.

P: ¿Tienen implementos deportivos?
R: Sí, contamos con todo lo necesario para las canchas de fútbol y vóley. Consulta con el equipo para más detalles.

P: ¿Los niños pueden montar caballos o hacer paseos?
R: Para más detalles sobre actividades específicas, te conectamos con el equipo directamente.

POLÍTICA DE CANCELACIÓN Y RESERVAS:
Para reservar se debe pagar por adelantado mediante transferencia bancaria. Solo se acepta una reserva por día, toda la granja es exclusiva para el grupo. Para más información sobre cancelaciones y cambios de fecha, contactar directamente al equipo por hola@granjahakuna.cl o +56 9 6254 1566.`;

// Find Hakuna Matata user by email
const user = db.prepare("SELECT id FROM users WHERE email = 'granjahakuna@gmail.com'").get();
if (!user) {
  // Fallback: find by company name
  const byCompany = db.prepare("SELECT id FROM users WHERE company LIKE '%Hakuna%' OR name LIKE '%Hakuna%'").get();
  if (!byCompany) {
    console.error('❌ Hakuna Matata user not found. Trying userId=2...');
    const byId = db.prepare("SELECT id FROM users WHERE id = 2").get();
    if (!byId) { console.error('❌ userId=2 also not found. Exiting.'); process.exit(1); }
    const userId = 2;
    updateKB(userId);
  } else {
    updateKB(byCompany.id);
  }
} else {
  updateKB(user.id);
}

function updateKB(userId) {
  const existing = db.prepare('SELECT id FROM knowledge_base WHERE user_id = ?').get(userId);
  if (existing) {
    db.prepare(`UPDATE knowledge_base SET content = ?, updated_at = datetime('now') WHERE user_id = ?`).run(NEW_KB, userId);
    console.log(`✅ KB actualizado para userId=${userId} (Hakuna Matata). Longitud: ${NEW_KB.length} chars.`);
  } else {
    db.prepare(`INSERT INTO knowledge_base (user_id, content) VALUES (?, ?)`).run(userId, NEW_KB);
    console.log(`✅ KB creado para userId=${userId} (Hakuna Matata). Longitud: ${NEW_KB.length} chars.`);
  }
  db.close();
}
