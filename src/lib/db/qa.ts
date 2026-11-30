/// <reference types="node" />
// QA de integración contra la base local: simula a dos personas usando la app y borra todo al final.
// Ejecutar: npm run qa   (necesita DATABASE_URL en .env; no necesita la API ni el celular)
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import pg from 'pg';
import { CHALLENGES_PER_DAY, storyFrom } from '../games.ts';
import { todayLima } from '../streak.ts';
import * as db from './pg.ts';

const admin = new pg.Client({ connectionString: process.env.DATABASE_URL });
const tag = randomUUID().slice(0, 8);
let a: db.User | undefined;
let b: db.User | undefined;
let failed = false;

async function step(name: string, fn: () => Promise<void>) {
  try {
    await fn();
    console.log(`✔ ${name}`);
  } catch (e) {
    failed = true;
    console.error(`✖ ${name}\n  ${(e as Error).message}`);
  }
}
const mission = async (userId: string, type: db.Mission['type']) =>
  (await db.getMissions(userId)).find((m) => m.type === type)!;
const points = async (userId: string) => (await db.getCouple(userId))!.love_points;

try {
  await admin.connect();

  await step('crea dos usuarios y los vincula', async () => {
    a = await db.login(`qa-a-${tag}@ayni.test`, 'QA Ana');
    b = await db.login(`qa-b-${tag}@ayni.test`, 'QA Beto');
    const { invite_code } = await db.createCouple(a.id);
    const c = await db.joinCouple(b.id, invite_code!);
    assert.equal(c.partner_id, a.id);
    assert.equal(c.love_points, 0);
    await db.setStartDate(a.id, '2024-02-14');
  });
  if (!a || !b) throw new Error('Sin pareja de prueba: no se puede seguir');
  const A = a.id;
  const B = b.id;

  await step('genera las 3 misiones del día, todas pendientes', async () => {
    const ms = await db.getMissions(A);
    assert.deepEqual(ms.map((m) => [m.type, m.completed, m.points]),
      [['latido', false, 10], ['recuerdo', false, 30], ['pregunta', false, 50]]);
  });

  await step('misión "latido" se completa al mandar un corazón (+10, una sola vez)', async () => {
    await db.sendHeart(A);
    assert.equal((await mission(B, 'latido')).completed, true); // la ve la pareja también
    await db.sendHeart(B);
    assert.equal(await points(A), 10);
  });

  await step('misión "recuerdo" se completa al subir un recuerdo (+30)', async () => {
    await db.addMemory(B, { day: '2025-01-05', title: 'Primera playa' });
    assert.equal((await mission(A, 'recuerdo')).completed, true);
    assert.equal(await points(A), 40);
  });

  await step('misión "pregunta" se completa al responder la pregunta del día (+50)', async () => {
    const r = await db.saveAnswer(A, 'Respuesta de Ana');
    assert.equal(r.status, 'pendiente_suya');
    assert.equal((await mission(B, 'pregunta')).completed, true);
    assert.equal(await points(A), 90);
  });

  await step(`ruleta: permite ${CHALLENGES_PER_DAY} retos y rechaza el siguiente`, async () => {
    for (let i = 1; i <= CHALLENGES_PER_DAY; i++) {
      const r = await db.completeChallenge(i % 2 ? A : B); // cuentan los de los dos
      assert.equal(r.challenges_today, i);
    }
    await assert.rejects(db.completeChallenge(A), /Vuelvan mañana/);
    const c = (await db.getCouple(B))!;
    assert.equal(c.challenges_today, CHALLENGES_PER_DAY);
    assert.equal(c.love_points, 90 + 20 * CHALLENGES_PER_DAY);
  });

  await step('ruleta: al día siguiente el conteo vuelve a 0', async () => {
    await admin.query(`update couples set challenges_day = challenges_day - 1 where id = (select couple_id from users where id = $1)`, [A]);
    assert.equal((await db.getCouple(A))!.challenges_today, 0);
    assert.equal((await db.completeChallenge(A)).challenges_today, 1);
  });

  await step('historial: ordenado del más reciente, con bloqueo mutuo', async () => {
    assert.equal((await db.getAnswerHistory(A)).length, 0); // B aún no responde: no aparece
    await db.saveAnswer(B, 'Respuesta de Beto');
    // Un día anterior insertado a mano para comprobar el orden.
    const { couple_id } = (await admin.query('select couple_id from users where id = $1', [A])).rows[0];
    for (const [u, t] of [[A, 'Ana ayer'], [B, 'Beto ayer']])
      await admin.query(`insert into answers (couple_id, day, user_id, question_id, text) values ($1, $2::date - 1, $3, 0, $4)`,
        [couple_id, todayLima(), u, t]);
    const h = await db.getAnswerHistory(A);
    assert.equal(h.length, 2);
    assert.ok(h[0].day > h[1].day, 'orden descendente');
    assert.deepEqual([h[0].mine, h[0].theirs], ['Respuesta de Ana', 'Respuesta de Beto']);
    assert.deepEqual([h[1].mine, h[1].theirs], ['Ana ayer', 'Beto ayer']);
  });

  await step('reacción "Me gustó": se da, la ve la pareja y se quita', async () => {
    const [today] = await db.getAnswerHistory(A);
    assert.deepEqual(await db.toggleReaction(A, today.theirs_id), { liked: true });
    assert.equal((await db.getAnswerHistory(A))[0].liked, true);
    assert.equal((await db.getAnswerHistory(B))[0].liked_mine, true);
    assert.deepEqual(await db.toggleReaction(A, today.theirs_id), { liked: false });
    assert.equal((await db.getAnswerHistory(B))[0].liked_mine, false);
    const mine = (await db.getAnswerHistory(B))[0].theirs_id; // la respuesta de A
    await assert.rejects(db.toggleReaction(A, mine), /no encontrada/); // no puedes darte like a ti
  });

  await step('Nuestra Historia: hitos de conocerse y primer recuerdo', async () => {
    const [c, mems, hist] = await Promise.all([db.getCouple(A), db.getMemories(A), db.getAnswerHistory(A)]);
    const t = storyFrom(todayLima(), c!.start_date, mems, hist.map((h) => h.day));
    assert.ok(t.length >= 2);
    assert.deepEqual(t.slice(0, 2).map((m) => [m.day, m.title]), [
      ['2024-02-14', 'Se conocieron'],
      ['2025-01-05', 'Guardaron su primer recuerdo: «Primera playa»'],
    ]);
    assert.match(t.at(-1)!.title, /días juntos, 2 respuestas y 1 recuerdos$/);
  });
} catch (e) {
  failed = true;
  console.error('✖', (e as Error).message);
} finally {
  // Borrar la pareja arrastra (cascade) respuestas, reacciones, recuerdos, misiones y rachas; luego los usuarios.
  const ids = [a?.id, b?.id].filter(Boolean);
  if (ids.length) {
    await admin.query('delete from couples where user_a = any($1) or user_b = any($1)', [ids]);
    await admin.query('delete from users where id = any($1)', [ids]);
    const left = (await admin.query("select count(*)::int as n from users where email like 'qa-%@ayni.test'")).rows[0].n;
    console.log(left ? `⚠ quedaron ${left} usuarios de prueba` : '✔ datos de prueba borrados');
    if (left) failed = true;
  }
  await admin.end();
  console.log(failed ? '\nQA: FALLÓ' : '\nQA: TODO OK');
  process.exit(failed ? 1 : 0);
}
