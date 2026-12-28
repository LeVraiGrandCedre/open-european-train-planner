// Horloge des notifications : un Durable Object se réveille chaque minute tant qu'un voyage est en cours.
// Le cron du Worker et chaque ouverture du carnet la relancent si elle s'est arrêtée.
import { DurableObject } from 'cloudflare:workers';
import { cron } from './notify.js';
import { getJson, setKv, kk } from './store.js';

export class PlannerClock extends DurableObject {
  async fetch() {
    const next = await this.ctx.storage.getAlarm();
    if (next == null || next < Date.now() - 120000) await this.ctx.storage.setAlarm(Date.now() + 1000);
    return new Response('ok');
  }
  async alarm() {
    // Reprogrammée d'abord : une erreur ne peut pas arrêter l'horloge.
    await this.ctx.storage.setAlarm(Math.floor(Date.now() / 60000) * 60000 + 60000);
    try {
      await cron(this.env);
      await setKv(this.env, 'clock', String(Date.now()));
      const { results } = await this.env.DB.prepare('SELECT id FROM tp_trips').all();
      let end = 0;
      for (const id of ['main', ...results.map((r) => r.id)]) for (const i of (await getJson(this.env, kk(id, 'trip')))?.items || []) end = Math.max(end, +new Date(i.stop || i.start || `${i.day}T23:59Z`) || 0);
      if (Date.now() > end + 864e5) await this.ctx.storage.deleteAlarm();
    } catch (e) { console.error('horloge', e.stack || e.message); }
  }
}
export const wind = (env) => env.CLOCK && env.CLOCK.get(env.CLOCK.idFromName('clock')).fetch('https://clock/');
