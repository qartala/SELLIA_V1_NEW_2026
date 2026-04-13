import { createRequire } from 'module';
const require = createRequire(import.meta.url);

// Scenarios simulating real Hakuna Matata customers
const scenarios = [
  // Cumpleaños infantiles
  { name: "Valentina Rojas", msgs: ["Hola! quería consultar por cumpleaños infantil", "Mi hija cumple 6 años el próximo sábado, somos como 25 personas", "Cuánto cuesta?", "Qué incluye exactamente?", "Hay piscina?", "Los niños pueden alimentar los animales?", "Perfecto me interesa, cómo reservo?"] },
  { name: "Carlos Mendoza", msgs: ["Buenos días, tengo una consulta", "Quiero hacer el cumpleaños de mi hijo, son 40 personas entre niños y adultos", "Cuál es el valor?", "Tienen sala de juegos?", "Y los medios de pago cuáles son?"] },
  { name: "Patricia Lagos", msgs: ["Hola! vi su instagram y me encantó", "Quiero cotizar un cumpleaños para 30 niños", "Mi presupuesto es de 300 mil, entra?", "Qué actividades tienen?", "El horario cuál es?"] },
  { name: "Roberto Silva", msgs: ["Hola buenas tardes", "Tenemos un cumpleaños para 50 personas el mes que viene", "Cuánto sería el valor total?", "Se puede pagar con tarjeta?", "Tienen estacionamiento?"] },
  { name: "Andrea Morales", msgs: ["Consulta tengo", "Quiero celebrar el cumpleaños de mi hijo de 7 años", "Somos familia grande, como 60 personas", "Cuánto cuesta con sala de juegos?", "Puedo llevar comida externa?"] },
  
  // Eventos empresariales
  { name: "Felipe Torres", msgs: ["Hola, consulta para evento corporativo", "Somos empresa de 80 personas, queremos un team building", "Qué actividades ofrecen?", "Tienen servicio de catering?", "Cuál sería el costo aproximado?"] },
  { name: "Marcela Fuentes", msgs: ["Buenos días, cotización para evento de empresa", "Somos 100 personas, queremos hacer una jornada", "Qué incluye el quincho?", "Hay cocina equipada?", "Los precios son negociables para grupos grandes?"] },
  { name: "Diego Castillo", msgs: ["Quiero info para evento", "Empresa de tecnología, queremos actividades outdoor", "Tienen piscina?", "Qué capacidad tiene la granja?", "Disponibilidad en mayo?"] },
  
  // Reuniones familiares
  { name: "Gloria Pérez", msgs: ["Hola quería consultar", "Quiero hacer reunión familiar, somos 35 personas", "Cuánto vale el día completo?", "Podemos llevar comida?", "El quincho tiene parrilla?"] },
  { name: "Juan Vargas", msgs: ["Buenas, consulta para reunión familiar", "Somos 20 personas adultos con niños", "Qué actividades hay para los niños?", "Y para los adultos?", "Cuál es el precio?"] },
  { name: "Sandra Muñoz", msgs: ["Hola! vi la granja en instagram", "Quiero hacer asado familiar", "Tienen quincho?", "Cuánto cuesta?", "Hay que reservar con anticipación?"] },
  { name: "Miguel Herrera", msgs: ["Consulta por reunión familiar", "Somos 45 personas el fin de semana", "Hay piscina para adultos?", "Cuánto sería el total?", "Cómo hago la reserva?"] },
  
  // Consultas de precio
  { name: "Francisca Vega", msgs: ["Cuánto cuesta un día en la granja?", "Para 30 personas", "Y qué incluye ese precio?", "Hay descuento para semana?", "Puedo pagar 50% y el resto el día?"] },
  { name: "Alejandro Ríos", msgs: ["Hola precio por favor", "Para 25 personas", "Incluye almuerzo?", "Qué hay para comer?", "Los animales son domésticos?"] },
  { name: "Lorena Soto", msgs: ["Cuánto vale para 15 personas?", "Es para un cumpleaños", "Qué actividades incluye?", "Cuál es el horario?", "Se puede quedar hasta más tarde?"] },
  
  // Consultas específicas de instalaciones
  { name: "Bastian Núñez", msgs: ["Tienen piscina temperada?", "El agua está fría en invierno?", "Tienen jacuzzi?", "Cuánto cuesta solo la piscina?", "Tienen duchas?"] },
  { name: "Camila Jiménez", msgs: ["Hola! los animales de la granja cuáles son?", "Los niños pueden tocarlos?", "Tienen caballos?", "Y llamas?", "Pueden montar a caballo?"] },
  { name: "Eduardo Espinoza", msgs: ["Tienen cancha de fútbol?", "Y de volleyball?", "Para cuántas personas es la cancha?", "Tienen implementos?", "Cuánto vale solo para hacer un partido?"] },
  { name: "Natalia Contreras", msgs: ["Tienen sala de juegos?", "Qué hay en la sala de juegos?", "Cuánto cuesta aparte?", "Tienen mesa de ping pong?", "Edad mínima para los juegos?"] },
  
  // Disponibilidad y reservas
  { name: "Hernán Romero", msgs: ["Tienen disponibilidad para el próximo sábado?", "Somos 30 personas", "Si hay cupo cuánto cuesta?", "Cómo reservo?", "Cuánto hay que pagar para reservar?"] },
  { name: "Isabel Pizarro", msgs: ["Hola disponibilidad para abril?", "Segundo fin de semana de abril", "Somos 40 personas", "Qué necesito para reservar?", "Cuánto de anticipo?"] },
  { name: "Gonzalo Ramírez", msgs: ["Buenos días, quiero reservar para mayo", "Sábado 10 de mayo", "Somos 55 personas", "Cuánto sería?", "Puedo pagar en cuotas?"] },
  
  // Comparaciones y dudas
  { name: "Daniela Alvarado", msgs: ["Hola estoy comparando lugares para cumpleaños", "Qué los hace diferente a otros lugares?", "Tienen estacionamiento amplio?", "Hay sombra para los adultos?", "El monitor qué hace exactamente?"] },
  { name: "Cristián Muñoz", msgs: ["Consulta, el precio incluye el monitor?", "El monitor está toda la jornada?", "Pueden traer animador externo?", "Pueden poner música?", "Hay proyector o pantalla?"] },
  { name: "Paula Navarro", msgs: ["Vi que tienen piscina con jacuzzi, es grande?", "Cuántas personas entran?", "En qué meses se usa más?", "En abril hace frío para la piscina?", "Tienen calefacción?"] },
  
  // Precio y negociación
  { name: "Mauricio Ibáñez", msgs: ["Oye cuánto cuesta todo?", "Para 70 personas", "Pueden dar mejor precio?", "Y si traigo más clientes me dan descuento?", "Cuándo hay disponibilidad?"] },
  { name: "Verónica Campos", msgs: ["Hola, el precio que vi en Instagram sigue vigente?", "Cuánto para 20 personas?", "Y para 35 personas?", "Qué diferencia hay en el precio?", "Puedo pagar con transferencia?"] },
  { name: "Luis Tapia", msgs: ["Cuánto vale el arriendo completo?", "Para 80 personas un sábado", "Incluye todo o hay extras?", "Cuánto sería la sala de juegos adicional?", "Total todo incluido?"] },
  
  // Consultas de logística
  { name: "Constanza Rivas", msgs: ["Hola donde queda la granja?", "Cómo llego en auto?", "Hay estacionamiento?", "Es fácil llegar en bus?", "Cuánto demora desde Santiago?"] },
  { name: "Álvaro Mendez", msgs: ["A qué hora abren los fines de semana?", "Y qué hora cierra?", "Se puede quedar después de las 5?", "Cuánto vale más tiempo?", "Hay iluminación exterior?"] },
  
  // Más cumpleaños
  { name: "Bárbara Espinoza", msgs: ["Hola quiero hacer cumpleaños sorpresa", "Son 45 personas, cumpleaños de adulto", "Qué edad es el cumpleañero que no importa jaja", "Qué pueden hacer adultos?", "Tienen servicio de bar?"] },
  { name: "Rodrigo Contreras", msgs: ["Hola mi hijo cumple 8 años", "Le encantan los animales", "Pueden dar un tour especial de animales?", "Cuánto cuesta?", "Qué animales tienen?"] },
  { name: "Tamara Flores", msgs: ["Hola! vi que tienen llamas y caballos?", "Los niños pueden alimentarlos?", "Cuántos animales tienen?", "Y vacas tienen?", "Qué otros animales?"] },
  { name: "Sergio Ortega", msgs: ["Quiero cumpleaños para gemelos jaja", "Son 50 personas", "Pueden hacer dos tortas?", "Qué incluye?", "Cuánto cuesta?"] },
  { name: "Marcelo Reyes", msgs: ["Hola para este sábado tienen cupo?", "Somos 25 personas", "Es urgente necesito saber hoy", "Cuánto sería?", "Puedo pagar ahora mismo?"] },
  
  // Más eventos
  { name: "Ximena Castro", msgs: ["Hola hago eventos y quiero conocer la granja", "Cuánta capacidad tienen?", "Tienen wifi?", "Pueden hacer eventos nocturnos?", "Cuánto sería una visita previa?"] },
  { name: "Nicolás Herrera", msgs: ["Buenos días para una despedida de soltero", "Somos 20 hombres", "Qué actividades hay?", "Tienen piscina?", "Cuánto cuesta?"] },
  { name: "Claudia Torres", msgs: ["Para jardín infantil quería consultar", "Somos 60 niños con sus papás", "Qué edad pueden entrar a la piscina?", "Tienen botes salvavidas?", "Cuánto sería?"] },
  
  // Consultas de animales y naturaleza
  { name: "Javiera Soto", msgs: ["Hola tienen huerto?", "Los niños pueden plantar?", "Qué animales de campo tienen?", "Gallinas tienen?", "Pueden los niños recoger huevos?"] },
  { name: "Tomás Araya", msgs: ["Hola vi que tienen llamas!", "Son simpáticas?", "Muerden?", "Cuántas llamas tienen?", "Los niños pueden sacarles fotos?"] },
  { name: "Alejandra Vera", msgs: ["Tienen caballos grandes o chicos?", "Para niños de 4 años es seguro?", "Cuánto cuesta el paseo a caballo?", "Incluye en el precio?", "Qué medidas de seguridad tienen?"] },
  
  // Consultas rápidas
  { name: "Fernando López", msgs: ["Precio para 20 personas?"] },
  { name: "Cecilia Morales", msgs: ["Tienen disponibilidad este sábado?"] },
  { name: "Patricio Muñoz", msgs: ["Qué incluye el arriendo?"] },
  { name: "Soledad Pérez", msgs: ["Hola cuánto cuesta?"] },
  { name: "Ignacio Vega", msgs: ["Tienen piscina para adultos?"] },
  { name: "Macarena Silva", msgs: ["Cómo reservo un día?"] },
  { name: "Esteban Rojas", msgs: ["Horario de atención?"] },
  { name: "Pamela Díaz", msgs: ["Puedo llevar comida propia?"] },
  { name: "Renato Fuentes", msgs: ["Tienen WiFi?"] },
  { name: "Catalina Gómez", msgs: ["Tienen baños?"] },
  
  // Conversaciones más largas
  { name: "Oscar Ramírez", msgs: ["Hola buenos días", "Estaba buscando un lugar para el cumpleaños de mi hija", "Tiene 5 años y le encantan los animales", "Somos unas 30 personas", "Cuánto costaría?", "Y qué incluye exactamente?", "Tiene piscina?", "El agua está fría?", "Medios de pago?", "Perfecto, quiero reservar para el 19 de abril"] },
  { name: "Viviana Salinas", msgs: ["Hola!", "Vi su cuenta de instagram y me encantó", "Tengo una duda, para cuántas personas máximo es?", "Y cuál es el precio?", "Incluye comida?", "Tienen quincho?", "Tiene parrilla el quincho?", "Podemos poner música?", "Y si lloviera qué pasa?", "Hay techado?"] },
  { name: "Enrique Pizarro", msgs: ["Buenas tardes consulta", "Soy del colegio X y queremos hacer una excursión", "Somos 90 alumnos más 10 profesores", "Tienen capacidad para eso?", "Qué actividades pedagógicas ofrecen?", "Los animales son para educar?", "Cuánto costaría para 100 personas?", "Tienen facturas?", "Podemos pagar con cheque?"] },
  { name: "Rebeca Muñoz", msgs: ["Hola buenas", "Quiero hacer la primera comunión de mi hijo acá", "Somos 80 personas", "Hay quincho grande?", "Podemos poner mantelería y decoración?", "Cuánto vale?", "Y si contratan catering externo?", "Cómo se llega?", "Tienen waze?", "Puedo ir a ver el lugar primero?"] },
  { name: "Andrés Espinoza", msgs: ["Hola vi la granja por instagram", "Tienen animales exóticos?", "Qué tipo de animales tienen?", "Los niños pueden montar caballos?", "Cuánto cuesta aparte el paseo?", "Y cuánto el día completo para 25 personas?", "Tienen descuento entre semana?", "Martes tienen disponibilidad?", "Qué horario?"] },
  { name: "Mónica Herrera", msgs: ["Hola consulta urgente", "Necesito reservar para este fin de semana", "Somos 35 personas, cumpleaños de 10 años", "Tienen cupo?", "Cuánto?", "Puedo pagar ahora con tarjeta?", "Tienen link de pago?", "A qué hora debo llegar?", "Qué llevo?", "Hay que llevar toallas?"] },
];

const BASE_URL = 'http://localhost:3001';
const JWT_SECRET = 'Sellia2026_SuperSecretKey_$#@!xKp9mQ';

// Generate JWT for superadmin
function makeJwt(userId, role) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ userId, role, iat: Math.floor(Date.now()/1000), exp: Math.floor(Date.now()/1000) + 3600 })).toString('base64url');
  const crypto = require('crypto');
  const sig = crypto.createHmac('sha256', JWT_SECRET).update(header + '.' + payload).digest('base64url');
  return `${header}.${payload}.${sig}`;
}

const token = makeJwt(1, 'superadmin');

async function callWithRetry(url, options, retries = 3) {
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(url, options);
      if (res.status === 429) {
        // Rate limited — wait and retry
        await new Promise(r => setTimeout(r, 3000 * (attempt + 1)));
        continue;
      }
      return res;
    } catch (e) {
      if (attempt === retries - 1) throw e;
      await new Promise(r => setTimeout(r, 1500));
    }
  }
}

async function testChat(scenario, index) {
  const messages = [];
  let passed = 0;
  let lastResponse = '';
  
  for (const msg of scenario.msgs) {
    messages.push({ role: 'user', content: msg });
    
    try {
      const res = await callWithRetry(`${BASE_URL}/api/admin/ai-test-chat`, {
        method: 'POST',
        headers: { 
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ 
          userId: 2, 
          messages
        })
      });
      
      if (res && res.ok) {
        const data = await res.json();
        const reply = data.content || '';
        messages.push({ role: 'assistant', content: reply });
        lastResponse = reply.substring(0, 60);
        passed++;
        // Delay between messages in same conversation
        await new Promise(r => setTimeout(r, 600));
      } else {
        messages.push({ role: 'assistant', content: '[error]' });
      }
    } catch(e) {
      messages.push({ role: 'assistant', content: '[error]' });
    }
  }
  
  const status = passed === scenario.msgs.length ? '✅' : `⚠️ ${passed}/${scenario.msgs.length}`;
  console.log(`${status} Lead ${index+1}: ${scenario.name} (${scenario.msgs.length} msgs) — "${lastResponse}..."`);
  return passed;
}

async function run() {
  console.log(`\n🚀 Iniciando prueba con ${scenarios.length} leads simulados para Hakuna Matata\n`);
  const start = Date.now();
  let totalPassed = 0;
  
  // Run in batches of 2 concurrent (reduced from 5 to avoid OpenAI rate limiting)
  const BATCH = 2;
  for (let i = 0; i < scenarios.length; i += BATCH) {
    const batch = scenarios.slice(i, i + BATCH);
    const results = await Promise.all(batch.map((s, j) => testChat(s, i + j)));
    totalPassed += results.reduce((a, b) => a + b, 0);
    // Pause between batches
    await new Promise(r => setTimeout(r, 1500));
  }
  
  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  const totalMsgs = scenarios.reduce((acc, s) => acc + s.msgs.length, 0);
  console.log(`\n✅ Prueba completada en ${elapsed}s`);
  console.log(`📊 ${scenarios.length} leads | ${totalMsgs} mensajes enviados | ${totalPassed} respuestas OK`);
}
run().catch(console.error);
