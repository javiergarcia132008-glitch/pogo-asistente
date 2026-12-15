// Datos mínimos de prueba (valores reales de estadísticas y movimientos, recortados).
import { buildDex } from './battle';
import type { RawMove, RawPkm } from './model';

export const FM: RawMove[] = [
  { name: 'Counter', type: 'Fighting', power: 8, duration: 1000, energy_delta: 7 },
  { name: 'Smack Down', type: 'Rock', power: 12, duration: 1000, energy_delta: 8 },
  { name: 'Tackle', type: 'Normal', power: 5, duration: 500, energy_delta: 5 },
];
export const CM: RawMove[] = [
  { name: 'Dynamic Punch', type: 'Fighting', power: 90, duration: 2700, energy_delta: -50 },
  { name: 'Rock Wrecker', type: 'Rock', power: 110, duration: 3600, energy_delta: -50 },
  { name: 'Body Slam', type: 'Normal', power: 50, duration: 1900, energy_delta: -33 },
];
export const PKM: RawPkm[] = [
  { id: 68, name: 'Machamp', form: 'Normal', types: ['Fighting'], stats: { baseAttack: 234, baseDefense: 159, baseStamina: 207 }, fm: ['Counter'], cm: ['Dynamic Punch', 'Body Slam'], shadow: true, released: true },
  { id: 464, name: 'Rhyperior', form: 'Normal', types: ['Ground', 'Rock'], stats: { baseAttack: 241, baseDefense: 190, baseStamina: 251 }, fm: ['Smack Down'], cm: ['Rock Wrecker'], shadow: true, released: true },
  { id: 143, name: 'Snorlax', form: 'Normal', types: ['Normal'], stats: { baseAttack: 190, baseDefense: 169, baseStamina: 330 }, fm: ['Tackle'], cm: ['Body Slam'], released: true },
  { id: 143, name: 'Snorlax', form: 'WILDAREA_2024', types: ['Normal'], stats: { baseAttack: 190, baseDefense: 169, baseStamina: 330 }, fm: ['Tackle'], cm: ['Body Slam'], released: true },
  { id: 150, name: 'Mewtwo', form: 'Normal', types: ['Psychic'], stats: { baseAttack: 300, baseDefense: 182, baseStamina: 214 }, fm: ['Counter'], cm: ['Dynamic Punch'], released: true, class: 'POKEMON_CLASS_LEGENDARY' },
  { id: 1, name: 'Bulbasaur', form: 'Normal', types: ['Grass', 'Poison'], stats: { baseAttack: 118, baseDefense: 111, baseStamina: 128 }, fm: ['Tackle'], cm: ['Body Slam'], released: false },
];
export const dex = () => buildDex(PKM, FM, CM);
