import bcrypt from 'bcryptjs';
import db from './db.js';
import { getCurrentBcvRate } from './routes/bcv.js';

function getVenezuelaToday() {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Caracas',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).format(new Date());
}

async function seed() {
  const existingUsers = db.prepare('SELECT COUNT(*) as count FROM users').get();
  if (existingUsers.count > 0) {
    console.log('La base de datos ya tiene datos iniciales.');
    return;
  }

  console.log('Cargando datos iniciales para Ricky Styles...');
  const bcv = await getCurrentBcvRate(true);
  console.log(`Tasa BCV inicial: ${bcv.rate} Bs/$ (${bcv.source})`);

  const defaultPass = bcrypt.hashSync('ricky123', 10);

  const insertUser = db.prepare(`
    INSERT INTO users (name, username, password_hash, role, specialty, color, work_start, work_end)
    VALUES (?, ?, ?, ?, ?, ?, '09:00', '20:00')
  `);

  const adminRes = insertUser.run('Ricky Martínez', 'admin', defaultPass, 'admin', 'Dirección General', '#1D1D1F');
  const recepRes = insertUser.run('Valeria Gómez', 'recepcion', defaultPass, 'reception', 'Atención y Citas', '#34C759');
  const sty1Res = insertUser.run('Carlos Méndez', 'carlos', defaultPass, 'stylist', 'Cortes, Degradados y Barba', '#0071E3');
  const sty2Res = insertUser.run('Sofía Herrera', 'sofia', defaultPass, 'stylist', 'Colorimetría, Balayage y Secado', '#AF52DE');
  const sty3Res = insertUser.run('Andrés Rojas', 'andres', defaultPass, 'stylist', 'Estilismo y Tratamientos', '#FF9500');

  const insertService = db.prepare(`
    INSERT INTO services (name, category, price_usd, duration_min)
    VALUES (?, ?, ?, ?)
  `);

  const servicesData = [
    ['Corte Caballero', 'Cortes', 12, 30],
    ['Corte Dama', 'Cortes', 18, 45],
    ['Corte + Barba Premium', 'Barbería', 18, 45],
    ['Lavado y Secado', 'Peinado', 15, 45],
    ['Planchado / Ondas', 'Peinado', 15, 40],
    ['Tinte Completo', 'Color', 45, 90],
    ['Balayage / Mechas', 'Color', 85, 150],
    ['Hidratación Profunda', 'Tratamientos', 25, 45],
    ['Keratina Alisadora', 'Tratamientos', 70, 120]
  ];

  const serviceIds = servicesData.map((s) => Number(insertService.run(...s).lastInsertRowid));

  const insertClient = db.prepare(`
    INSERT INTO clients (name, phone, email, notes)
    VALUES (?, ?, ?, ?)
  `);

  const c1 = Number(insertClient.run('María Fernanda López', '0414-5551234', 'mafe@correo.com', 'Prefiere tinte tono 7.1 sin amoníaco.').lastInsertRowid);
  const c2 = Number(insertClient.run('José Gregorio Pérez', '0412-5559876', '', 'Corte degradado medio con navaja.').lastInsertRowid);
  const c3 = Number(insertClient.run('Camila Valentina Díaz', '0424-5554321', 'camila@correo.com', 'Cabello sensible, usar protector térmico.').lastInsertRowid);
  const c4 = Number(insertClient.run('Luis Alejandro Torres', '0416-5557788', '', 'Viene cada 15 días.').lastInsertRowid);

  const today = getVenezuelaToday();

  const insertAppt = db.prepare(`
    INSERT INTO appointments (client_id, stylist_id, created_by, date, start_time, end_time, status, total_usd, bcv_rate, total_ves, payment_method, paid, notes, stylist_notes)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertApptSvc = db.prepare(`
    INSERT INTO appointment_services (appointment_id, service_id, service_name, price_usd, duration_min)
    VALUES (?, ?, ?, ?, ?)
  `);

  // Sample completed & paid appointment today
  const a1 = Number(insertAppt.run(
    c2, Number(sty1Res.lastInsertRowid), Number(recepRes.lastInsertRowid),
    today, '09:30', '10:15', 'completed', 18, bcv.rate, Number((18 * bcv.rate).toFixed(2)),
    'Pago Móvil', 1, 'Llamó temprano', 'Degradado medio listo.'
  ).lastInsertRowid);
  insertApptSvc.run(a1, serviceIds[2], 'Corte + Barba Premium', 18, 45);

  // Sample in-progress appointment today
  const a2 = Number(insertAppt.run(
    c1, Number(sty2Res.lastInsertRowid), Number(recepRes.lastInsertRowid),
    today, '11:00', '12:30', 'in_progress', 45, bcv.rate, Number((45 * bcv.rate).toFixed(2)),
    '', 0, 'Confirmada por teléfono', 'Aplicando tono 7.1'
  ).lastInsertRowid);
  insertApptSvc.run(a2, serviceIds[5], 'Tinte Completo', 45, 90);

  // Sample upcoming confirmed appointment today
  const a3 = Number(insertAppt.run(
    c3, Number(sty2Res.lastInsertRowid), Number(adminRes.lastInsertRowid),
    today, '14:00', '14:45', 'confirmed', 15, bcv.rate, Number((15 * bcv.rate).toFixed(2)),
    '', 0, 'Cita agendada por llamada', ''
  ).lastInsertRowid);
  insertApptSvc.run(a3, serviceIds[3], 'Lavado y Secado', 15, 45);

  const a4 = Number(insertAppt.run(
    c4, Number(sty3Res.lastInsertRowid), Number(recepRes.lastInsertRowid),
    today, '16:00', '16:45', 'pending', 25, bcv.rate, Number((25 * bcv.rate).toFixed(2)),
    '', 0, 'Por confirmar llegada', ''
  ).lastInsertRowid);
  insertApptSvc.run(a4, serviceIds[7], 'Hidratación Profunda', 25, 45);

  console.log('Datos iniciales cargados correctamente.');
}

seed();
