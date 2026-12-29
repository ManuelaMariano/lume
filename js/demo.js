// lume. — demonstração opcional com dados fictícios, marcados com demo: true.
// As imagens de assets/demo/ foram geradas por código para este projeto (sem material de terceiros).
import { newMemory, saveMemory } from './database.js';
import { importPhoto } from './photos.js';
import { state } from './store.js';

const DEMO = [
  { file: 'show.jpg', title: 'Noite de show', date: '2026-09-14', time: '21:30', city: 'São Paulo', location: 'Arena (exemplo)', category: 'cat-0', description: 'Demonstração: a primeira música começou e a pista inteira cantou junto. Luz roxa, voz rouca e a sensação de que aquela noite não ia acabar nunca.', quote: 'A gente vai lembrar disso pra sempre.', people: ['Amiga A', 'Amiga B'], musicUrl: 'https://example.com/musica', stickers: ['star', 'sparkles'] },
  { file: 'por-do-sol.jpg', title: 'Fim de tarde', date: '2026-08-08', city: 'Ubatuba', category: 'cat-2', description: 'Demonstração: o sol caiu atrás do morro e o céu ficou cor de lavanda.', stickers: ['star'], theme: 'pink-gloss' },
  { file: 'margaridas.jpg', title: 'Piquenique no parque', date: '2026-07-17', city: 'Bauru', category: 'cat-3', description: 'Demonstração: toalha xadrez, flores no gramado e conversa até escurecer.', stickers: ['star', 'heart'], theme: 'lavender' },
  { file: 'roda-gigante.jpg', title: 'Dia de parque', date: '2026-06-21', city: 'São Paulo', category: 'cat-9', description: 'Demonstração: uma volta na roda-gigante bem na hora em que as luzes acenderam.', stickers: ['star'], theme: 'midnight' },
];

export async function loadDemo() {
  if (state.memories.some((m) => m.demo)) return;
  for (const d of DEMO) {
    const res = await fetch(new URL(`../assets/demo/${d.file}`, import.meta.url));
    if (!res.ok) throw new Error('Não foi possível carregar a demonstração.');
    const blob = await res.blob();
    const photo = await importPhoto(new File([blob], d.file, { type: 'image/jpeg' }), { demo: true });
    const m = { ...newMemory(), ...d, demo: true, photoIds: [photo.id], coverPhotoId: photo.id };
    delete m.file;
    await saveMemory(m, [photo]);
  }
}
